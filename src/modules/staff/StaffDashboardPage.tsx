import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  api,
  extractApiError,
  formatINR,
  ROLE_LABELS,
  type UserPreferences,
  type UserRole,
} from '../../services/api';

interface StaffReservation {
  id: string;
  confirmationNumber: string;
  guestName: string;
  guestEmail: string;
  propertyName: string;
  roomTypeName: string;
  assignedRoomNumber: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  status: string;
  totalAmount: number;
  specialRequests: string;
  memberTier: string | null;
  membershipNumber: string | null;
  preferences: UserPreferences | null;
}

interface GuestBookingHistoryItem {
  id: string;
  confirmationNumber: string;
  propertyName: string;
  roomTypeName: string;
  checkIn: string;
  checkOut: string;
  status: string;
  totalAmount: number;
}

interface GuestDirectoryItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  memberTier: string | null;
  membershipNumber: string | null;
  pointsBalance: number;
  preferences: UserPreferences | null;
  bookingHistory: GuestBookingHistoryItem[];
}

interface ComplaintItem {
  id: string;
  confirmationNumber: string;
  propertyName: string;
  guestName: string;
  category: string;
  severity: string;
  description: string;
  status: string;
  compensationPoints: number;
  compensationVoucher: string;
  resolutionNotes: string;
}

export function StaffDashboardPage() {
  const { toast } = useAuth();
  const [tab, setTab] = useState<'arrivals' | 'departures' | 'lookup' | 'guests' | 'care'>('arrivals');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState('');
  const [totalGuests, setTotalGuests] = useState(0);
  const [inHouse, setInHouse] = useState(0);
  const [arrivals, setArrivals] = useState<StaffReservation[]>([]);
  const [departures, setDepartures] = useState<StaffReservation[]>([]);
  const [lookup, setLookup] = useState<StaffReservation[]>([]);
  const [guests, setGuests] = useState<GuestDirectoryItem[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [selectedReservation, setSelectedReservation] = useState<StaffReservation | null>(null);
  const [selectedGuestProfile, setSelectedGuestProfile] = useState<GuestDirectoryItem | null>(null);
  const [resolveTarget, setResolveTarget] = useState<ComplaintItem | null>(null);
  const [resNotes, setResNotes] = useState('');
  const [compPts, setCompPts] = useState(1000);
  const [issueVoucher, setIssueVoucher] = useState(true);

  const load = (q = query) => {
    setLoading(true);
    api
      .get('/staff/overview', { params: { q: q || undefined } })
      .then((res) => {
        setToday(res.data.today);
        setTotalGuests(res.data.totalGuests ?? 0);
        setInHouse(res.data.inHouseCount);
        setArrivals(res.data.arrivals || []);
        setDepartures(res.data.departures || []);
        setLookup(res.data.reservations || []);
        setGuests(res.data.guests || []);
        setComplaints(res.data.complaints || []);
      })
      .catch((err) => toast(extractApiError(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCheckIn = async (r: StaffReservation) => {
    try {
      const { data } = await api.post(`/staff/reservations/${r.id}/checkin`, {
        roomNumber: r.assignedRoomNumber,
      });
      toast(data.message, 'success');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const handleCheckOut = async (r: StaffReservation) => {
    try {
      const { data } = await api.post(`/staff/reservations/${r.id}/checkout`);
      toast(data.message, 'success');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const submitResolution = async () => {
    if (!resolveTarget) return;
    try {
      const { data } = await api.patch(`/staff/complaints/${resolveTarget.id}/resolve`, {
        status: 'resolved',
        resolutionNotes: resNotes || 'Resolved by Front Office team.',
        compensationPoints: compPts,
        issueVoucher,
      });
      toast(data.message, 'success');
      setResolveTarget(null);
      setResNotes('');
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const activeRows = tab === 'arrivals' ? arrivals : tab === 'departures' ? departures : lookup;

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-10 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-[#E6DECE]">
        <div>
          <div className="text-xs font-mono text-[#6E6156]">
            Front Office & Guest Care · {today}
          </div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#3A2B24] mt-0.5">
            Staff Operations Desk
          </h1>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
          <div className="bg-[#FFFFFF] border border-[#E6DECE] rounded-lg px-4 py-2.5">
            <div className="text-[11px] text-[#6E6156]">Total Guests</div>
            <div className="font-mono text-xl font-semibold text-[#3A2B24]">{totalGuests}</div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#E6DECE] rounded-lg px-4 py-2.5">
            <div className="text-[11px] text-[#6E6156]">Arrivals</div>
            <div className="font-mono text-xl font-semibold text-[#3A2B24]">{arrivals.length}</div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#E6DECE] rounded-lg px-4 py-2.5">
            <div className="text-[11px] text-[#6E6156]">Departures</div>
            <div className="font-mono text-xl font-semibold text-[#3A2B24]">
              {departures.length}
            </div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#E6DECE] rounded-lg px-4 py-2.5">
            <div className="text-[11px] text-[#6E6156]">In-House</div>
            <div className="font-mono text-xl font-semibold text-[#747B55]">{inHouse}</div>
          </div>
          <div className="bg-[#FFFFFF] border border-[#E6DECE] rounded-lg px-4 py-2.5 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-[#6E6156]">Open Cases</div>
            <div className="font-mono text-xl font-semibold text-[#8F6D2B]">
              {complaints.filter((c) => c.status !== 'resolved').length}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#FFFFFF] border border-[#E6DECE] self-start">
          {[
            ['arrivals', `Today's Arrivals (${arrivals.length})`],
            ['departures', `Departures (${departures.length})`],
            ['lookup', 'Reservation Lookup'],
            ['guests', `Guest Details (${guests.length})`],
            ['care', `Guest Care (${complaints.length})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as typeof tab)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === key
                  ? 'bg-[#3A2B24] text-white'
                  : 'text-[#6E6156] hover:text-[#3A2B24]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(tab === 'lookup' || tab === 'guests') && (
          <div className="flex gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6E6156] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && load(query)}
                placeholder={
                  tab === 'guests'
                    ? 'Name, email, or phone...'
                    : 'Confirmation, name, or email...'
                }
                className="h-9 pl-9 pr-3 rounded-lg border border-[#E6DECE] bg-[#FFFFFF] text-xs w-64"
              />
            </div>
            <button
              type="button"
              onClick={() => load(query)}
              className="px-3.5 h-9 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer"
            >
              Search
            </button>
          </div>
        )}
      </div>

      {/* Reservations Table */}
      {(tab === 'arrivals' || tab === 'departures' || tab === 'lookup') && (
        <div className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-[#6E6156]">Loading reservations...</div>
          ) : activeRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6E6156]">
              No records match this view.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#FAF8F3] text-xs text-[#6E6156]">
                  <tr>
                    <th className="text-left px-5 py-3 font-medium">Guest & Tier</th>
                    <th className="text-left px-4 py-3 font-medium">Reservation</th>
                    <th className="text-left px-4 py-3 font-medium">Dates / Room</th>
                    <th className="text-left px-4 py-3 font-medium">Status</th>
                    <th className="text-right px-5 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DECE]">
                  {activeRows.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FAF8F3]/60">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#3A2B24] text-xs">{r.guestName}</div>
                        <div className="text-[11px] text-[#6E6156]">
                          {r.memberTier
                            ? `${r.memberTier.toUpperCase()} · ${r.membershipNumber}`
                            : 'Non-member guest'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-mono text-[#3A2B24]">{r.confirmationNumber}</div>
                        <div className="text-[#6E6156]">{r.propertyName}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-mono text-[#6E6156] tabular-nums">
                        <div>
                          {r.checkIn} → {r.checkOut}
                        </div>
                        <div className="font-sans">
                          {r.roomTypeName} · Room {r.assignedRoomNumber}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs capitalize font-medium text-[#747B55]">
                        {r.status.replace('_', ' ')}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => setSelectedReservation(r)}
                          className="px-2.5 py-1 rounded border border-[#E6DECE] text-xs text-[#3A2B24] hover:bg-[#FAF8F3] cursor-pointer"
                        >
                          Details
                        </button>
                        {r.status === 'confirmed' && (
                          <button
                            type="button"
                            onClick={() => handleCheckIn(r)}
                            className="px-3 py-1 rounded bg-[#3A2B24] text-white text-xs font-medium hover:bg-[#4E3B31] cursor-pointer"
                          >
                            Check In
                          </button>
                        )}
                        {r.status === 'checked_in' && (
                          <button
                            type="button"
                            onClick={() => handleCheckOut(r)}
                            className="px-3 py-1 rounded bg-[#747B55] text-white text-xs font-medium hover:bg-[#545B3C] cursor-pointer"
                          >
                            Check Out
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Guest Details & Booking History Directory */}
      {tab === 'guests' && (
        <div className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-[#6E6156]">Loading guest profiles...</div>
          ) : guests.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6E6156]">
              No guests match your search.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#FAF8F3] text-xs text-[#6E6156]">
                  <tr>
                    <th className="text-left px-5 py-3 font-medium">Guest Profile</th>
                    <th className="text-left px-4 py-3 font-medium">Role / Tier</th>
                    <th className="text-left px-4 py-3 font-medium">Points Balance</th>
                    <th className="text-left px-4 py-3 font-medium">Bookings</th>
                    <th className="text-right px-5 py-3 font-medium">History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6DECE]">
                  {guests.map((g) => (
                    <tr key={g.id} className="hover:bg-[#FAF8F3]/60">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#3A2B24] text-xs">{g.name}</div>
                        <div className="text-[11px] text-[#6E6156]">
                          {g.email}
                          {g.phone ? ` · ${g.phone}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs">
                        <div className="font-medium text-[#3A2B24]">
                          {g.memberTier
                            ? `${g.memberTier.toUpperCase()} Member`
                            : ROLE_LABELS[g.role] || g.role}
                        </div>
                        {g.membershipNumber && (
                          <div className="text-[11px] font-mono text-[#6E6156]">
                            {g.membershipNumber}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-mono text-[#8F6D2B] tabular-nums">
                        {g.pointsBalance.toLocaleString()} pts
                      </td>
                      <td className="px-4 py-3.5 text-xs font-mono text-[#3A2B24] tabular-nums">
                        {g.bookingHistory.length}{' '}
                        <span className="font-sans text-[#6E6156]">
                          {g.bookingHistory.length === 1 ? 'stay' : 'stays'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedGuestProfile(g)}
                          className="px-3 py-1 rounded border border-[#E6DECE] text-xs font-medium text-[#3A2B24] hover:bg-[#FAF8F3] cursor-pointer"
                        >
                          View Profile & History
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Guest Care Complaints & Recovery */}
      {tab === 'care' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {complaints.map((c) => (
            <div
              key={c.id}
              className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-[#6E6156]">
                  <span className="font-mono">
                    {c.confirmationNumber} · {c.severity.toUpperCase()}
                  </span>
                  <span
                    className={`font-medium capitalize ${
                      c.status === 'resolved' ? 'text-[#747B55]' : 'text-[#8F6D2B]'
                    }`}
                  >
                    {c.status.replace('_', ' ')}
                  </span>
                </div>
                <h3 className="mt-1 font-semibold text-sm text-[#3A2B24]">
                  {c.category} — {c.guestName}
                </h3>
                <p className="text-xs text-[#6E6156] mt-0.5">{c.propertyName}</p>
                <p className="mt-2.5 text-xs text-[#4C3E35] leading-relaxed">{c.description}</p>
                {c.resolutionNotes && (
                  <p className="mt-2 text-xs text-[#545B3C] bg-[#EEF0E6] p-2.5 rounded-lg">
                    Resolution: {c.resolutionNotes}
                    {c.compensationPoints > 0 ? ` · +${c.compensationPoints} pts` : ''}
                    {c.compensationVoucher ? ` · Voucher ${c.compensationVoucher}` : ''}
                  </p>
                )}
              </div>
              {c.status !== 'resolved' && (
                <button
                  type="button"
                  onClick={() => {
                    setResolveTarget(c);
                    setResNotes(c.resolutionNotes);
                  }}
                  className="self-start px-3.5 py-1.5 rounded-lg bg-[#3A2B24] text-white text-xs font-medium hover:bg-[#4E3B31] cursor-pointer"
                >
                  Resolve & Compensate
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Reservation Guest Details Modal */}
      {selectedReservation && (
        <div className="fixed inset-0 z-50 bg-[#241A15]/60 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-lg w-full p-6 space-y-4">
            <div>
              <div className="text-xs text-[#8F6D2B] font-medium">
                {selectedReservation.memberTier
                  ? `${selectedReservation.memberTier.toUpperCase()} MEMBER`
                  : 'STANDARD GUEST'}
              </div>
              <h3 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
                {selectedReservation.guestName}
              </h3>
              <p className="text-xs text-[#6E6156]">
                {selectedReservation.guestEmail} · {selectedReservation.confirmationNumber} ·{' '}
                {formatINR(selectedReservation.totalAmount)}
              </p>
            </div>
            <div className="p-4 rounded-lg bg-[#FAF8F3] border border-[#E6DECE] text-xs space-y-2">
              <div className="font-semibold text-[#3A2B24]">Saved Guest Preferences</div>
              <div>
                Floor: {selectedReservation.preferences?.roomFloor || 'Any'} · Bed:{' '}
                {selectedReservation.preferences?.bedType || 'Any'} · Pillow:{' '}
                {selectedReservation.preferences?.pillowType || 'Soft'}
              </div>
              {selectedReservation.preferences?.accessibilityNeeds?.rollInShower && (
                <div className="text-[#8F6D2B] font-medium">
                  Accessibility: Roll-in shower suite requested
                </div>
              )}
              {selectedReservation.preferences?.accessibilityNeeds?.wheelchairAccessible && (
                <div className="text-[#8F6D2B] font-medium">
                  Accessibility: Wheelchair-accessible route required
                </div>
              )}
              <div>
                Special requests:{' '}
                {selectedReservation.specialRequests ||
                  selectedReservation.preferences?.specialRequests ||
                  'None'}
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedReservation(null)}
                className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Guest Profile & Booking History Modal */}
      {selectedGuestProfile && (
        <div className="fixed inset-0 z-50 bg-[#241A15]/60 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-2xl w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-[#8F6D2B] font-medium">
                  {selectedGuestProfile.memberTier
                    ? `${selectedGuestProfile.memberTier.toUpperCase()} · ${selectedGuestProfile.membershipNumber}`
                    : ROLE_LABELS[selectedGuestProfile.role] || selectedGuestProfile.role}
                </div>
                <h3 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
                  {selectedGuestProfile.name}
                </h3>
                <p className="text-xs text-[#6E6156]">
                  {selectedGuestProfile.email}
                  {selectedGuestProfile.phone ? ` · ${selectedGuestProfile.phone}` : ''}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[11px] text-[#6E6156]">Points Balance</div>
                <div className="font-mono text-lg font-semibold text-[#8F6D2B] tabular-nums">
                  {selectedGuestProfile.pointsBalance.toLocaleString()} pts
                </div>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#FAF8F3] border border-[#E6DECE] text-xs space-y-1.5">
              <div className="font-semibold text-[#3A2B24]">Preferences & Accessibility</div>
              <div>
                Floor: {selectedGuestProfile.preferences?.roomFloor || 'Any'} · Bed:{' '}
                {selectedGuestProfile.preferences?.bedType || 'Any'} · Pillow:{' '}
                {selectedGuestProfile.preferences?.pillowType || 'Soft'}
              </div>
              {selectedGuestProfile.preferences?.accessibilityNeeds?.rollInShower && (
                <div className="text-[#8F6D2B] font-medium">Roll-in shower suite requested</div>
              )}
              {selectedGuestProfile.preferences?.accessibilityNeeds?.wheelchairAccessible && (
                <div className="text-[#8F6D2B] font-medium">
                  Wheelchair-accessible route required
                </div>
              )}
              <div className="text-[#6E6156]">
                Notes: {selectedGuestProfile.preferences?.specialRequests || 'None recorded'}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#3A2B24] mb-2">
                Booking History ({selectedGuestProfile.bookingHistory.length})
              </h4>
              {selectedGuestProfile.bookingHistory.length === 0 ? (
                <p className="text-xs text-[#6E6156] p-4 rounded-lg border border-[#E6DECE] bg-[#FAF8F3]">
                  No reservations recorded for this account yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E6DECE] border border-[#E6DECE] rounded-lg overflow-hidden">
                  {selectedGuestProfile.bookingHistory.map((h) => (
                    <div
                      key={h.id}
                      className="p-3.5 bg-[#FFFFFF] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#3A2B24]">
                          {h.propertyName} — {h.roomTypeName}
                        </div>
                        <div className="text-[#6E6156] font-mono tabular-nums mt-0.5">
                          {h.confirmationNumber} · {h.checkIn} → {h.checkOut}
                        </div>
                      </div>
                      <div className="sm:text-right shrink-0">
                        <div className="font-mono font-semibold text-[#3A2B24] tabular-nums">
                          {formatINR(h.totalAmount)}
                        </div>
                        <div
                          className={`capitalize font-medium ${
                            h.status === 'cancelled' ? 'text-[#991B1B]' : 'text-[#747B55]'
                          }`}
                        >
                          {h.status.replace('_', ' ')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedGuestProfile(null)}
                className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resolve Service Recovery Modal */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 bg-[#241A15]/60 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
              Service Recovery Resolution
            </h3>
            <textarea
              rows={3}
              value={resNotes}
              onChange={(e) => setResNotes(e.target.value)}
              placeholder="Document resolution actions..."
              className="w-full p-3 rounded-lg border border-[#E6DECE] text-sm"
            />
            <div>
              <label className="block text-xs text-[#6E6156] mb-1">
                Approved compensation points
              </label>
              <input
                type="number"
                min={0}
                step={250}
                value={compPts}
                onChange={(e) => setCompPts(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] text-sm font-mono"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={issueVoucher}
                onChange={(e) => setIssueVoucher(e.target.checked)}
                className="accent-[#3A2B24]"
              />
              Issue goodwill recovery voucher code
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResolveTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#E6DECE] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitResolution}
                className="px-4 py-2 rounded-lg bg-[#747B55] text-white text-xs font-medium cursor-pointer"
              >
                Mark Resolved
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
