import { CheckCircle2, Mail, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api, extractApiError, formatINR, isoOffset } from '../../services/api';

interface QuoteData {
  nights: number;
  roomsCount?: number;
  nightlyRate: number;
  roomSubtotal: number;
  taxes: number;
  totalAmount: number;
  otaEquivalent: number;
  directSavings: number;
  estimatedPoints: number;
  pointsCost: number;
  pointsMultiplier: number;
  platinumOverride: boolean;
  policy?: { name: string; description: string };
}

interface ConfirmationResult {
  reservation: {
    confirmationNumber: string;
    propertyName: string;
    propertyCity: string;
    roomTypeName: string;
    ratePlanName: string;
    checkIn: string;
    checkOut: string;
    nights: number;
    roomsCount?: number;
    totalAmount: number;
    pendingPointsEarned: number;
    isRedemptionBooking: boolean;
    pointsRedeemed: number;
    platinumOverrideUsed: boolean;
    assignedRoomNumber: string;
  };
  emailPreview: {
    sentVia: string;
    messageId: string;
    to: string;
    subject: string;
    summary: string;
  };
}

export function BookingFlowPage() {
  const [params] = useSearchParams();
  const { user, refreshUser, toast } = useAuth();

  const propertyId = params.get('propertyId') || 'prop_chennai';
  const roomTypeId = params.get('roomTypeId') || 'rt_chennai_dlx';
  const ratePlanId = params.get('ratePlanId') || 'rp_bar';
  const checkIn = params.get('checkIn') || isoOffset(2);
  const checkOut = params.get('checkOut') || isoOffset(4);
  const guestsCount = Number(params.get('guests') || 2);
  const roomsCount = Math.min(5, Math.max(1, Number(params.get('rooms') || 1)));

  const [usePoints, setUsePoints] = useState(false);
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(true);
  const [guestName, setGuestName] = useState(user?.name || '');
  const [guestEmail, setGuestEmail] = useState(user?.email || '');
  const [guestPhone, setGuestPhone] = useState(user?.phone || '');
  const [specialRequests, setSpecialRequests] = useState(user?.preferences?.specialRequests || '');
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'upi' | 'netbanking' | 'points'>('card');
  const [cardLast4, setCardLast4] = useState('4242');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmed, setConfirmed] = useState<ConfirmationResult | null>(null);

  useEffect(() => {
    setLoadingQuote(true);
    setError('');
    api
      .post('/bookings/quote', {
        propertyId,
        roomTypeId,
        ratePlanId,
        checkIn,
        checkOut,
        roomsCount,
        usePointsRedemption: usePoints,
      })
      .then((res) => setQuote(res.data))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoadingQuote(false));
  }, [propertyId, roomTypeId, ratePlanId, checkIn, checkOut, roomsCount, usePoints]);

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const { data } = await api.post('/bookings', {
        propertyId,
        roomTypeId,
        ratePlanId,
        checkIn,
        checkOut,
        guestsCount,
        roomsCount,
        guestName,
        guestEmail,
        guestPhone,
        specialRequests,
        paymentMethod: usePoints ? 'points' : paymentMethod,
        cardLast4,
        usePointsRedemption: usePoints,
      });
      setConfirmed(data);
      await refreshUser();
      toast(`Booking ${data.reservation.confirmationNumber} confirmed!`, 'success');
    } catch (err) {
      const msg = extractApiError(err);
      setError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmed) {
    const r = confirmed.reservation;
    return (
      <div className="max-w-2xl mx-auto px-6 py-12">
        <div className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-8 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-7 h-7 text-[#747B55] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-mono text-[#747B55]">Confirmation #{r.confirmationNumber}</div>
              <h1 className="font-serif-display text-3xl font-semibold text-[#3A2B24] mt-0.5">
                Your Stay Is Confirmed
              </h1>
              <p className="text-sm text-[#6E6156] mt-1">
                {r.propertyName}, {r.propertyCity} · Room {r.assignedRoomNumber}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-5 border-y border-[#E6DECE] text-sm">
            <div>
              <div className="text-xs text-[#6E6156]">Check-in</div>
              <div className="font-mono font-medium tabular-nums">{r.checkIn}</div>
            </div>
            <div>
              <div className="text-xs text-[#6E6156]">Check-out</div>
              <div className="font-mono font-medium tabular-nums">{r.checkOut}</div>
            </div>
            <div>
              <div className="text-xs text-[#6E6156]">Room & Rate</div>
              <div className="font-medium text-xs">
                {r.roomTypeName} · {r.roomsCount || 1} {(r.roomsCount || 1) === 1 ? 'room' : 'rooms'}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6E6156]">Total Charged</div>
              <div className="font-mono font-semibold tabular-nums">
                {r.isRedemptionBooking ? `${r.pointsRedeemed.toLocaleString()} pts` : formatINR(r.totalAmount)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#6E6156]">Loyalty Points</div>
              <div className="text-xs font-medium text-[#8F6D2B]">
                {r.isRedemptionBooking
                  ? 'Award stays earn 0 pts'
                  : `${r.pendingPointsEarned.toLocaleString()} pending (post-checkout)`}
              </div>
            </div>
            {r.platinumOverrideUsed && (
              <div>
                <div className="text-xs text-[#6E6156]">Benefit Applied</div>
                <div className="text-xs font-medium text-[#747B55]">Platinum 72h guarantee</div>
              </div>
            )}
          </div>

          <div className="rounded-lg bg-[#FAF8F3] border border-[#E6DECE] p-4 flex items-start gap-3 text-xs text-[#4C3E35]">
            <Mail className="w-4 h-4 text-[#8F6D2B] shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold text-[#3A2B24]">
                Confirmation Email ({confirmed.emailPreview.sentVia === 'smtp' ? 'Delivered via SMTP' : 'Preview Recorded'})
              </div>
              <p className="mt-0.5">{confirmed.emailPreview.summary}</p>
              <p className="mt-0.5 font-mono text-[11px] text-[#6E6156]">Message ID: {confirmed.emailPreview.messageId}</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/bookings"
              className="px-5 py-2.5 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31]"
            >
              View My Bookings
            </Link>
            <Link
              to="/hotels"
              className="px-5 py-2.5 rounded-lg border border-[#E6DECE] bg-[#FFFFFF] text-[#3A2B24] text-sm font-medium hover:bg-[#FAF8F3]"
            >
              Browse More Hotels
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1100px] mx-auto px-6 py-10">
      <h1 className="font-serif-display text-4xl font-semibold text-[#3A2B24] mb-2">
        Complete Your Reservation
      </h1>
      <p className="text-sm text-[#6E6156] mb-8">
        Atomic inventory reservation · Instant confirmation number · Transparent rate policies.
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleConfirm} className="lg:col-span-7 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#3A2B24]">Guest Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#6E6156] mb-1">Full name</label>
              <input
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6E6156] mb-1">Email for confirmation</label>
              <input
                type="email"
                required
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6E6156] mb-1">Phone number</label>
            <input
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6E6156] mb-1">Special requests</label>
            <textarea
              rows={2}
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              className="w-full p-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm"
              placeholder="Floor preference, accessibility setup, arrival time..."
            />
          </div>

          {user?.member && quote && (
            <div className="pt-4 border-t border-[#E6DECE]">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={usePoints}
                  disabled={user.member.pointsBalance < quote.pointsCost}
                  onChange={(e) => setUsePoints(e.target.checked)}
                  className="mt-1 accent-[#8F6D2B]"
                />
                <span className="text-xs text-[#3A2B24]">
                  <strong>Redeem with InnReservaa Points</strong> ({quote.pointsCost.toLocaleString()} pts required · Balance: {user.member.pointsBalance.toLocaleString()} pts). Award stays do not earn new points.
                </span>
              </label>
            </div>
          )}

          {!usePoints && (
            <div className="pt-4 border-t border-[#E6DECE] space-y-3">
              <h2 className="text-base font-semibold text-[#3A2B24]">Payment Simulation</h2>
              <div className="flex flex-wrap gap-2">
                {(['card', 'upi', 'netbanking'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                      paymentMethod === m
                        ? 'bg-[#3A2B24] text-white border-[#3A2B24]'
                        : 'bg-[#FAF8F3] text-[#3A2B24] border-[#E6DECE]'
                    }`}
                  >
                    {m === 'card' ? 'Credit / Debit Card' : m === 'upi' ? 'UPI' : 'Net Banking'}
                  </button>
                ))}
              </div>
              {paymentMethod === 'card' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#6E6156] mb-1">Simulated card last 4 digits</label>
                    <input
                      maxLength={4}
                      value={cardLast4}
                      onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, ''))}
                      className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] font-mono text-sm"
                    />
                  </div>
                </div>
              )}
              <p className="text-[11px] text-[#6E6156]">
                Demonstration payment gateway only — no real card is charged.
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || loadingQuote || !quote}
            className="w-full h-11 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Confirming Reservation...'
              : usePoints && quote
              ? `Confirm Award Stay (${quote.pointsCost.toLocaleString()} pts)`
              : quote
              ? `Confirm & Pay ${formatINR(quote.totalAmount)}`
              : 'Confirm Reservation'}
          </button>
        </form>

        {/* Booking Summary */}
        <div className="lg:col-span-5 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6 space-y-4">
          <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">Stay Summary</h2>
          <div className="text-xs text-[#6E6156] tabular-nums">
            {checkIn} → {checkOut} · {guestsCount} {guestsCount === 1 ? 'guest' : 'guests'} · {roomsCount} {roomsCount === 1 ? 'room' : 'rooms'}
          </div>
          {loadingQuote || !quote ? (
            <div className="h-32 bg-[#FAF8F3] rounded-lg animate-pulse" />
          ) : (
            <>
              <div className="space-y-2 text-sm pt-3 border-t border-[#E6DECE]">
                <div className="flex justify-between">
                  <span className="text-[#6E6156]">
                    {quote.nights} {quote.nights === 1 ? 'night' : 'nights'} × {roomsCount} {roomsCount === 1 ? 'room' : 'rooms'} × {formatINR(quote.nightlyRate)}
                  </span>
                  <span className="font-mono tabular-nums">{formatINR(quote.roomSubtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#6E6156]">Taxes & fees (18% GST)</span>
                  <span className="font-mono tabular-nums">{formatINR(quote.taxes)}</span>
                </div>
                <div className="flex justify-between font-semibold text-[#3A2B24] pt-3 border-t border-[#E6DECE]">
                  <span>Total due</span>
                  <span className="font-mono text-lg tabular-nums">
                    {usePoints ? `${quote.pointsCost.toLocaleString()} pts` : formatINR(quote.totalAmount)}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E6DECE] space-y-1.5 text-xs">
                <div className="flex justify-between text-[#747B55] font-medium">
                  <span>Direct booking savings vs OTA</span>
                  <span className="font-mono tabular-nums">{formatINR(quote.directSavings)}</span>
                </div>
                <div className="flex justify-between text-[#8F6D2B]">
                  <span>Points earned after checkout</span>
                  <span className="font-mono tabular-nums">
                    {usePoints ? '0 pts (award stay)' : `${quote.estimatedPoints.toLocaleString()} pts`}
                  </span>
                </div>
              </div>

              {quote.platinumOverride && (
                <div className="p-3 rounded-lg bg-[#EEF0E6] text-xs text-[#545B3C] flex gap-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Platinum 72h guarantee will override stop-sell upon confirmation.</span>
                </div>
              )}

              {quote.policy && (
                <div className="pt-3 border-t border-[#E6DECE] text-xs text-[#6E6156] leading-relaxed">
                  <strong className="text-[#3A2B24]">{quote.policy.name}:</strong> {quote.policy.description}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
