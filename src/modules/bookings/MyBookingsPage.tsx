import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api, extractApiError, formatINR } from '../../services/api';

interface ReservationItem {
  id: string;
  confirmationNumber: string;
  propertyName: string;
  propertyCity: string;
  roomTypeName: string;
  ratePlanName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  roomsCount?: number;
  status: string;
  totalAmount: number;
  isRedemptionBooking: boolean;
  pointsRedeemed: number;
  pendingPointsEarned: number;
  assignedRoomNumber: string;
  cancellationPenalty: number;
  refundAmount: number;
  policyEval: {
    canCancel: boolean;
    canModify: boolean;
    penalty: number;
    refund: number;
    policySummary: string;
  };
}

type BookingFilter = 'all' | 'upcoming' | 'completed' | 'cancelled';

function getPaymentStatus(r: ReservationItem): { label: string; className: string } {
  if (r.isRedemptionBooking) {
    return { label: 'Points Redeemed', className: 'bg-[#F1EBDD] text-[#8F6D2B]' };
  }
  if (r.status === 'cancelled') {
    if (r.refundAmount > 0 && r.cancellationPenalty > 0) {
      return { label: 'Partial Refund', className: 'bg-[#FEF3C7] text-[#92400E]' };
    }
    if (r.refundAmount > 0) {
      return { label: 'Refunded', className: 'bg-[#EEF0E6] text-[#545B3C]' };
    }
    return { label: 'No Refund', className: 'bg-[#FEF2F2] text-[#991B1B]' };
  }
  return { label: 'Paid', className: 'bg-[#EEF0E6] text-[#545B3C]' };
}

function getBookingStatusStyle(status: string): string {
  if (status === 'cancelled' || status === 'no_show') return 'text-[#991B1B]';
  if (status === 'checked_out') return 'text-[#6E6156]';
  return 'text-[#747B55]';
}

export function MyBookingsPage() {
  const { toast } = useAuth();
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<BookingFilter>('all');
  const [activeView, setActiveView] = useState<ReservationItem | null>(null);
  const [activeCancel, setActiveCancel] = useState<ReservationItem | null>(null);
  const [activeModify, setActiveModify] = useState<ReservationItem | null>(null);
  const [modIn, setModIn] = useState('');
  const [modOut, setModOut] = useState('');
  const [complaintTarget, setComplaintTarget] = useState<ReservationItem | null>(null);
  const [cmpCategory, setCmpCategory] = useState('Room Cleanliness');
  const [cmpDesc, setCmpDesc] = useState('');

  const load = () => {
    setLoading(true);
    api
      .get('/bookings/my')
      .then((res) => setItems(res.data.reservations || []))
      .catch((err) => toast(extractApiError(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => {
    return {
      all: items.length,
      upcoming: items.filter((r) => r.status === 'confirmed' || r.status === 'checked_in').length,
      completed: items.filter((r) => r.status === 'checked_out').length,
      cancelled: items.filter((r) => r.status === 'cancelled' || r.status === 'no_show').length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (filter === 'upcoming') {
      return items.filter((r) => r.status === 'confirmed' || r.status === 'checked_in');
    }
    if (filter === 'completed') {
      return items.filter((r) => r.status === 'checked_out');
    }
    if (filter === 'cancelled') {
      return items.filter((r) => r.status === 'cancelled' || r.status === 'no_show');
    }
    return items;
  }, [items, filter]);

  const confirmCancel = async () => {
    if (!activeCancel) return;
    try {
      const { data } = await api.post(`/bookings/${activeCancel.id}/cancel`);
      toast(
        `${data.message}${data.waitlistNotified ? ` Waitlist alerted: ${data.waitlistNotified}.` : ''}`,
        'success'
      );
      setActiveCancel(null);
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const confirmModify = async () => {
    if (!activeModify) return;
    try {
      await api.patch(`/bookings/${activeModify.id}/modify`, { checkIn: modIn, checkOut: modOut });
      toast('Reservation dates modified.', 'success');
      setActiveModify(null);
      load();
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const submitComplaint = async () => {
    if (!complaintTarget || !cmpDesc.trim()) return;
    try {
      await api.post('/staff/complaints', {
        reservationId: complaintTarget.id,
        category: cmpCategory,
        severity: 'medium',
        description: cmpDesc.trim(),
      });
      toast('Feedback logged with Guest Care. Our desk will follow up shortly.', 'success');
      setComplaintTarget(null);
      setCmpDesc('');
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  const tabs: Array<{ key: BookingFilter; label: string }> = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'upcoming', label: `Upcoming (${counts.upcoming})` },
    { key: 'completed', label: `Completed (${counts.completed})` },
    { key: 'cancelled', label: `Cancelled (${counts.cancelled})` },
  ];

  return (
    <div className="max-w-[1100px] mx-auto px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6DECE]">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#3A2B24]">My Bookings</h1>
          <p className="mt-1 text-sm text-[#6E6156]">
            View confirmations, payment status, modify flexible stays, or contact Guest Care.
          </p>
        </div>
        <Link
          to="/hotels"
          className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] self-start"
        >
          Book New Stay
        </Link>
      </div>

      {/* Status Filter Tabs */}
      <div className="mt-6 flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#FFFFFF] border border-[#E6DECE] w-fit">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setFilter(t.key)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              filter === t.key
                ? 'bg-[#3A2B24] text-white'
                : 'text-[#6E6156] hover:text-[#3A2B24]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="mt-6 space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="h-36 rounded-xl bg-[#FFFFFF] border border-[#E6DECE] animate-pulse" />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="mt-8 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-12 text-center">
          <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
            {items.length === 0 ? 'No reservations yet' : `No ${filter} reservations`}
          </h2>
          <p className="mt-2 text-sm text-[#6E6156]">
            {items.length === 0
              ? 'Explore our properties to book your first direct stay.'
              : 'Try switching tabs to view your other bookings.'}
          </p>
          {items.length === 0 ? (
            <Link
              to="/hotels"
              className="mt-5 inline-block px-5 py-2.5 rounded-lg bg-[#3A2B24] text-white text-sm font-medium"
            >
              Explore Hotels
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-5 inline-block px-5 py-2.5 rounded-lg border border-[#E6DECE] text-[#3A2B24] text-sm font-medium hover:bg-[#FAF8F3] cursor-pointer"
            >
              Show All Bookings
            </button>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filteredItems.map((r) => {
            const payment = getPaymentStatus(r);
            return (
              <div key={r.id} className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-6">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6156]">
                      <span className="font-mono text-[#3A2B24] font-medium">
                        {r.confirmationNumber}
                      </span>
                      <span>·</span>
                      <span className={`capitalize font-medium ${getBookingStatusStyle(r.status)}`}>
                        {r.status.replace('_', ' ')}
                      </span>
                      <span>·</span>
                      <span>{r.ratePlanName}</span>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${payment.className}`}>
                        {payment.label}
                      </span>
                    </div>
                    <h2 className="mt-1.5 font-serif-display text-2xl font-semibold text-[#3A2B24]">
                      {r.propertyName}
                    </h2>
                    <div className="mt-1 text-sm text-[#6E6156]">
                      {r.roomTypeName}
                      {(r.roomsCount || 1) > 1 ? ` (${r.roomsCount} rooms)` : ''} · Room{' '}
                      {r.assignedRoomNumber} ·{' '}
                      <span className="font-mono tabular-nums">
                        {r.checkIn} → {r.checkOut}
                      </span>{' '}
                      ({r.nights} {r.nights === 1 ? 'night' : 'nights'})
                    </div>
                    <p className="mt-2 text-xs text-[#6E6156]">{r.policyEval.policySummary}</p>
                  </div>

                  <div className="md:text-right shrink-0">
                    <div className="font-mono text-xl font-semibold text-[#3A2B24] tabular-nums">
                      {r.isRedemptionBooking
                        ? `${r.pointsRedeemed.toLocaleString()} pts`
                        : formatINR(r.totalAmount)}
                    </div>
                    <div className="text-xs text-[#8F6D2B] mt-0.5 tabular-nums">
                      {r.isRedemptionBooking
                        ? 'Award redemption'
                        : r.pendingPointsEarned > 0
                        ? `${r.pendingPointsEarned.toLocaleString()} pts ${
                            r.status === 'checked_out' ? 'posted' : 'pending'
                          }`
                        : 'No points'}
                    </div>
                    {r.status === 'cancelled' && (
                      <div className="text-xs text-[#991B1B] mt-1 tabular-nums">
                        Penalty {formatINR(r.cancellationPenalty)} · Refund {formatINR(r.refundAmount)}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-[#E6DECE] flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveView(r)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#3A2B24] text-white text-xs font-medium hover:bg-[#4E3B31] cursor-pointer"
                  >
                    View Booking
                  </button>
                  {r.policyEval.canModify && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModify(r);
                        setModIn(r.checkIn);
                        setModOut(r.checkOut);
                      }}
                      className="px-3.5 py-1.5 rounded-lg border border-[#E6DECE] text-xs font-medium text-[#3A2B24] hover:bg-[#FAF8F3] cursor-pointer"
                    >
                      Modify Dates
                    </button>
                  )}
                  {r.policyEval.canCancel && (
                    <button
                      type="button"
                      onClick={() => setActiveCancel(r)}
                      className="px-3.5 py-1.5 rounded-lg border border-[#FECACA] text-xs font-medium text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      Cancel Reservation
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setComplaintTarget(r)}
                    className="px-3.5 py-1.5 rounded-lg border border-[#E6DECE] text-xs font-medium text-[#6E6156] hover:text-[#3A2B24] cursor-pointer"
                  >
                    Report Stay Issue
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* View Booking Details Modal */}
      {activeView && (
        <div className="fixed inset-0 z-50 bg-[#241A15]/60 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-[#8F6D2B] font-medium">
                  Booking ID: {activeView.confirmationNumber}
                </div>
                <h3 className="font-serif-display text-2xl font-semibold text-[#3A2B24] mt-0.5">
                  {activeView.propertyName}
                </h3>
                <p className="text-xs text-[#6E6156]">{activeView.propertyCity}</p>
              </div>
              <span
                className={`px-2.5 py-1 rounded text-xs font-medium shrink-0 ${
                  getPaymentStatus(activeView).className
                }`}
              >
                {getPaymentStatus(activeView).label}
              </span>
            </div>

            <div className="p-4 rounded-lg bg-[#FAF8F3] border border-[#E6DECE] grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[#6E6156]">Stay Status</div>
                <div className={`font-semibold capitalize mt-0.5 ${getBookingStatusStyle(activeView.status)}`}>
                  {activeView.status.replace('_', ' ')}
                </div>
              </div>
              <div>
                <div className="text-[#6E6156]">Room & Allocation</div>
                <div className="font-semibold text-[#3A2B24] mt-0.5">
                  {activeView.roomTypeName} · #{activeView.assignedRoomNumber}
                </div>
              </div>
              <div>
                <div className="text-[#6E6156]">Check-in / Check-out</div>
                <div className="font-mono font-medium text-[#3A2B24] mt-0.5 tabular-nums">
                  {activeView.checkIn} → {activeView.checkOut}
                </div>
              </div>
              <div>
                <div className="text-[#6E6156]">Duration & Rooms</div>
                <div className="font-medium text-[#3A2B24] mt-0.5 tabular-nums">
                  {activeView.nights} {activeView.nights === 1 ? 'night' : 'nights'} ·{' '}
                  {activeView.roomsCount || 1}{' '}
                  {(activeView.roomsCount || 1) === 1 ? 'room' : 'rooms'}
                </div>
              </div>
              <div>
                <div className="text-[#6E6156]">Rate Plan</div>
                <div className="font-medium text-[#3A2B24] mt-0.5">{activeView.ratePlanName}</div>
              </div>
              <div>
                <div className="text-[#6E6156]">Total Amount</div>
                <div className="font-mono font-semibold text-[#3A2B24] mt-0.5 tabular-nums">
                  {activeView.isRedemptionBooking
                    ? `${activeView.pointsRedeemed.toLocaleString()} pts`
                    : formatINR(activeView.totalAmount)}
                </div>
              </div>
            </div>

            {activeView.status === 'cancelled' && (
              <div className="p-3 rounded-lg bg-[#FEF2F2] text-xs text-[#991B1B] flex justify-between tabular-nums">
                <span>Cancellation Penalty: {formatINR(activeView.cancellationPenalty)}</span>
                <span>Refund: {formatINR(activeView.refundAmount)}</span>
              </div>
            )}

            <p className="text-xs text-[#6E6156] leading-relaxed">
              <strong className="text-[#3A2B24]">Policy:</strong>{' '}
              {activeView.policyEval.policySummary}
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveView(null)}
                className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {activeCancel && (
        <div className="fixed inset-0 z-50 bg-[#241A15]/60 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
              Cancel {activeCancel.confirmationNumber}?
            </h3>
            <p className="text-sm text-[#6E6156]">{activeCancel.policyEval.policySummary}</p>
            <div className="p-3 rounded-lg bg-[#FAF8F3] text-xs space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Cancellation penalty</span>
                <span className="font-mono font-medium">
                  {formatINR(activeCancel.policyEval.penalty)}
                </span>
              </div>
              <div className="flex justify-between text-[#747B55] font-medium">
                <span>Estimated refund</span>
                <span className="font-mono">{formatINR(activeCancel.policyEval.refund)}</span>
              </div>
            </div>
            <p className="text-xs text-[#6E6156]">
              Any pending points on this reservation will be reversed automatically.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveCancel(null)}
                className="px-4 py-2 rounded-lg border border-[#E6DECE] text-xs font-medium cursor-pointer"
              >
                Keep Stay
              </button>
              <button
                type="button"
                onClick={confirmCancel}
                className="px-4 py-2 rounded-lg bg-[#991B1B] text-white text-xs font-medium cursor-pointer"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modify Modal */}
      {activeModify && (
        <div className="fixed inset-0 z-50 bg-[#241A15]/60 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
              Modify {activeModify.confirmationNumber}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#6E6156] mb-1">New check-in</label>
                <input
                  type="date"
                  value={modIn}
                  onChange={(e) => setModIn(e.target.value)}
                  className="w-full h-10 px-2 rounded-lg border border-[#E6DECE] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#6E6156] mb-1">New check-out</label>
                <input
                  type="date"
                  value={modOut}
                  onChange={(e) => setModOut(e.target.value)}
                  className="w-full h-10 px-2 rounded-lg border border-[#E6DECE] text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveModify(null)}
                className="px-4 py-2 rounded-lg border border-[#E6DECE] text-xs font-medium cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={confirmModify}
                className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer"
              >
                Save Dates
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Guest Care Complaint Modal */}
      {complaintTarget && (
        <div className="fixed inset-0 z-50 bg-[#241A15]/60 flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
              Report Stay Issue
            </h3>
            <select
              value={cmpCategory}
              onChange={(e) => setCmpCategory(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] text-sm"
            >
              <option>Room Cleanliness</option>
              <option>Housekeeping Delay</option>
              <option>Maintenance / AC</option>
              <option>Billing Discrepancy</option>
              <option>Service Experience</option>
            </select>
            <textarea
              rows={3}
              value={cmpDesc}
              onChange={(e) => setCmpDesc(e.target.value)}
              placeholder="Tell us what happened so our Front Office team can make it right..."
              className="w-full p-3 rounded-lg border border-[#E6DECE] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setComplaintTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#E6DECE] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitComplaint}
                className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-xs font-medium cursor-pointer"
              >
                Submit to Guest Care
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
