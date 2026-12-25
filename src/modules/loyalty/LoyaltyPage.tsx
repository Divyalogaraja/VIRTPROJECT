import { Gift } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandLogo } from '../../components/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { api, extractApiError } from '../../services/api';

interface LoyaltyDashboardData {
  member: {
    membershipNumber: string;
    tier: 'silver' | 'gold' | 'platinum';
    pointsBalance: number;
    pendingPoints: number;
    lifetimePoints: number;
    qualifyingNightsYtd: number;
    calendarYear: number;
  };
  currentTier: {
    name: string;
    pointsMultiplier: number;
    perks: string[];
    guaranteedRoom72h: boolean;
  };
  nextTier: { name: string; minQualifyingNights: number } | null;
  nightsToNextTier: number;
  transactions: Array<{
    id: string;
    type: string;
    points: number;
    balanceAfter: number;
    status: string;
    description: string;
    createdAt: string;
  }>;
  redemptions: Array<{
    id: string;
    rewardName: string;
    pointsCost: number;
    voucherCode: string;
    status: string;
  }>;
  rewards: Array<{
    id: string;
    name: string;
    category: string;
    pointsCost: number;
    stock: number;
    description: string;
    minTier: string;
  }>;
  promotions: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    validUntil: string;
  }>;
  expirationWarning: string | null;
}

export function LoyaltyPage() {
  const { refreshUser, toast } = useAuth();
  const [data, setData] = useState<LoyaltyDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    api
      .get('/loyalty/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => toast(extractApiError(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRedeem = async (rewardId: string) => {
    setRedeemingId(rewardId);
    try {
      const res = await api.post('/loyalty/redeem', { rewardId });
      toast(`Voucher issued: ${res.data.redemption.voucherCode}`, 'success');
      await refreshUser();
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    } finally {
      setRedeemingId(null);
    }
  };

  if (loading || !data) {
    return (
      <div className="max-w-[1280px] mx-auto px-6 py-10 space-y-6">
        <div className="h-48 rounded-xl bg-[#FFFFFF] border border-[#E6DECE] animate-pulse" />
        <div className="h-64 rounded-xl bg-[#FFFFFF] border border-[#E6DECE] animate-pulse" />
      </div>
    );
  }

  const { member, currentTier, nextTier, nightsToNextTier } = data;
  const progressPct = nextTier
    ? Math.min(100, Math.round((member.qualifyingNightsYtd / nextTier.minQualifyingNights) * 100))
    : 100;

  const cardBg =
    member.tier === 'platinum'
      ? 'bg-gradient-to-br from-[#241A15] via-[#3A2B24] to-[#433120] text-white'
      : member.tier === 'gold'
      ? 'bg-gradient-to-br from-[#7A5919] via-[#8F6D2B] to-[#C6A15B] text-white'
      : 'bg-gradient-to-br from-[#4C3E35] via-[#475569] to-[#64748B] text-white';

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-10 space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Virtual Digital Membership Card */}
        <div className={`lg:col-span-5 rounded-xl p-7 flex flex-col justify-between shadow-lg ${cardBg}`}>
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs tracking-wide opacity-75">InnReservaa Club</div>
              <div className="font-serif-display text-3xl font-semibold mt-0.5">{currentTier.name}</div>
            </div>
            <BrandLogo variant="dark" size="md" />
          </div>
          <div className="my-6">
            <div className="text-xs opacity-75">Redeemable Balance</div>
            <div className="font-mono text-4xl font-semibold tabular-nums mt-1">
              {member.pointsBalance.toLocaleString()}
              <span className="text-sm font-sans font-normal opacity-75 ml-1.5">pts</span>
            </div>
            <div className="mt-1 text-xs opacity-80 tabular-nums">
              Pending (24h post-checkout hold): {member.pendingPoints.toLocaleString()} pts
            </div>
          </div>
          <div className="flex items-end justify-between text-xs pt-4 border-t border-white/15">
            <div>
              <div className="opacity-70">Member ID</div>
              <div className="font-mono tracking-wider mt-0.5">{member.membershipNumber}</div>
            </div>
            <div className="text-right">
              <div className="opacity-70">Multiplier</div>
              <div className="font-mono font-semibold mt-0.5">{currentTier.pointsMultiplier}x</div>
            </div>
          </div>
        </div>

        {/* Qualifying Nights Progress & Perks */}
        <div className="lg:col-span-7 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between">
              <h1 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
                {member.calendarYear} Status Progress
              </h1>
              <span className="font-mono text-sm font-semibold text-[#3A2B24] tabular-nums">
                {member.qualifyingNightsYtd} nights
              </span>
            </div>
            <p className="mt-1 text-sm text-[#6E6156]">
              {nextTier
                ? `${nightsToNextTier} more qualifying nights in ${member.calendarYear} to reach ${nextTier.name}.`
                : 'Highest tier achieved — enjoy guaranteed 72h standard-room availability.'}
            </p>
            <div className="mt-4 h-2.5 rounded-full bg-[#F1EBDD] overflow-hidden">
              <div
                className="h-full bg-[#8F6D2B] rounded-full transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E6DECE]">
            <div className="text-xs font-semibold text-[#3A2B24] mb-2">Active {currentTier.name} Benefits</div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#6E6156]">
              {currentTier.perks.map((perk) => (
                <li key={perk}>· {perk}</li>
              ))}
            </ul>
          </div>

          {data.expirationWarning && (
            <div className="p-3 rounded-lg bg-[#FEF3C7] text-xs text-[#92400E]">{data.expirationWarning}</div>
          )}
        </div>
      </div>

      {/* Rewards Catalog */}
      <section>
        <div className="flex items-center gap-2 mb-4">
          <Gift className="w-5 h-5 text-[#8F6D2B]" />
          <h2 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
            Redeem Rewards
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.rewards.map((rw) => (
            <div key={rw.id} className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="text-xs text-[#6E6156] capitalize">
                  {rw.category.replace('_', ' ')} · Min {rw.minTier} · {rw.stock} available
                </div>
                <h3 className="mt-1 font-semibold text-base text-[#3A2B24]">{rw.name}</h3>
                <p className="mt-1.5 text-xs text-[#6E6156] leading-relaxed">{rw.description}</p>
              </div>
              <div className="pt-3 border-t border-[#E6DECE] flex items-center justify-between">
                <span className="font-mono font-semibold text-[#8F6D2B] tabular-nums">
                  {rw.pointsCost.toLocaleString()} pts
                </span>
                <button
                  type="button"
                  disabled={redeemingId === rw.id || member.pointsBalance < rw.pointsCost || rw.stock <= 0}
                  onClick={() => handleRedeem(rw.id)}
                  className="px-4 py-1.5 rounded-lg bg-[#3A2B24] text-white text-xs font-medium hover:bg-[#4E3B31] disabled:opacity-40 cursor-pointer"
                >
                  {redeemingId === rw.id ? 'Issuing...' : 'Redeem'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Active Vouchers & Promotions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E6DECE]">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">Points Ledger</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#FAF8F3] text-xs text-[#6E6156]">
                <tr>
                  <th className="text-left px-6 py-3 font-medium">Activity</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-right px-6 py-3 font-medium">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DECE]">
                {data.transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#FAF8F3]/60">
                    <td className="px-6 py-3.5 text-xs text-[#3A2B24]">
                      <div>{tx.description}</div>
                      <div className="text-[11px] font-mono text-[#6E6156]">{tx.createdAt.slice(0, 10)}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs capitalize text-[#6E6156]">{tx.status}</td>
                    <td
                      className={`px-6 py-3.5 text-right font-mono font-medium tabular-nums ${
                        tx.points >= 0 ? 'text-[#747B55]' : 'text-[#991B1B]'
                      }`}
                    >
                      {tx.points >= 0 ? '+' : ''}
                      {tx.points.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
            <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-3">
              Active Promotions
            </h2>
            <div className="divide-y divide-[#E6DECE]">
              {data.promotions.map((p) => (
                <div key={p.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#3A2B24]">{p.title}</span>
                    <span className="font-mono text-xs text-[#8F6D2B]">{p.code}</span>
                  </div>
                  <p className="text-xs text-[#6E6156] mt-1">{p.description}</p>
                  <p className="text-[11px] text-[#6E6156] mt-1">Valid until {p.validUntil}</p>
                </div>
              ))}
            </div>
          </div>

          {data.redemptions.length > 0 && (
            <div className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
              <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mb-3">
                Issued Vouchers
              </h2>
              <div className="space-y-2.5">
                {data.redemptions.map((rd) => (
                  <div key={rd.id} className="p-3 rounded-lg bg-[#FAF8F3] border border-[#E6DECE] flex items-center justify-between">
                    <div className="text-xs">
                      <div className="font-semibold text-[#3A2B24]">{rd.rewardName}</div>
                      <div className="font-mono text-[#8F6D2B]">{rd.voucherCode}</div>
                    </div>
                    <span className="text-xs text-[#747B55] capitalize">{rd.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
