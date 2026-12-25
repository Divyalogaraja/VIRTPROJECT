import { ArrowLeft, Calendar, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SafeImage } from '../../components/SafeImage';
import { useAuth } from '../../context/AuthContext';
import { api, extractApiError, formatINR, isoOffset } from '../../services/api';

interface RatePlanOption {
  id: string;
  code: string;
  name: string;
  type: string;
  memberOnly: boolean;
  modifiable: boolean;
  includesBreakfast: boolean;
  description: string;
  lockedForGuest: boolean;
  nightlyRate: number | null;
  staySubtotal: number | null;
  cancellationPolicy?: { name: string; description: string };
}

interface CalendarDay {
  date: string;
  availableCount: number;
  rate: number;
  stopSell: boolean;
  minLos: number;
}

interface RoomTypeView {
  id: string;
  name: string;
  category: string;
  description: string;
  sizeSqFt: number;
  maxGuests: number;
  bedConfig: string;
  amenities: string[];
  accessibilityFeatures: string[];
  images: string[];
  isStandardRoom: boolean;
  nights: number;
  minAvailable: number;
  anyStopSell: boolean;
  maxMinLos: number;
  platinumGuaranteeAvailable: boolean;
  bookable: boolean;
  ratePlans: RatePlanOption[];
  calendar: CalendarDay[];
}

export function HotelDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, toast } = useAuth();

  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || isoOffset(2));
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || isoOffset(4));
  const [guests, setGuests] = useState(Number(searchParams.get('guests') || 2));
  const [roomsCount, setRoomsCount] = useState(Number(searchParams.get('rooms') || 1));

  const [property, setProperty] = useState<{
    id: string;
    name: string;
    city: string;
    district?: string;
    state: string;
    pincode?: string;
    address: string;
    description: string;
    amenities: string[];
    accessibilityFeatures: string[];
    images: string[];
    guestRating: number;
    reviewCount: number;
    isDemo?: boolean;
    dataSource?: string;
  } | null>(null);
  const [rooms, setRooms] = useState<RoomTypeView[]>([]);
  const [isMember, setIsMember] = useState(false);
  const [isPlatinum, setIsPlatinum] = useState(false);
  const [loading, setLoading] = useState(true);
  const [calendarRoomId, setCalendarRoomId] = useState<string | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const load = () => {
    setLoading(true);
    api
      .get(`/hotels/properties/${id}`, { params: { checkIn, checkOut, rooms: roomsCount } })
      .then((res) => {
        setProperty(res.data.property);
        setRooms(res.data.roomTypes || []);
        setIsMember(Boolean(res.data.isMember));
        setIsPlatinum(Boolean(res.data.isPlatinum));
      })
      .catch((err) => toast(extractApiError(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, checkIn, checkOut, roomsCount, isAuthenticated]);

  const joinWaitlist = async (roomTypeId: string) => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    try {
      const { data } = await api.post('/bookings/waitlist', {
        propertyId: id,
        roomTypeId,
        checkIn,
        checkOut,
        guestsCount: guests,
      });
      toast(data.message || 'Joined waitlist.', 'success');
    } catch (err) {
      toast(extractApiError(err), 'error');
    }
  };

  if (loading && !property) {
    return (
      <div className="max-w-[1280px] mx-auto px-6 py-12">
        <div className="h-96 rounded-xl bg-[#FFFFFF] border border-[#E6DECE] animate-pulse" />
      </div>
    );
  }

  if (!property) {
    return (
      <div className="max-w-xl mx-auto px-6 py-20 text-center">
        <h1 className="font-serif-display text-3xl font-semibold">Property not found</h1>
        <Link to="/hotels" className="mt-4 inline-block text-sm text-[#8F6D2B] underline">
          Back to hotels
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8">
      <Link
        to="/hotels"
        className="inline-flex items-center gap-1.5 text-sm text-[#6E6156] hover:text-[#3A2B24] mb-5"
      >
        <ArrowLeft className="w-4 h-4" /> Back to collection
      </Link>

      {/* Gallery Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 rounded-xl overflow-hidden mb-8">
        <div className="lg:col-span-8 h-80 lg:h-[400px]">
          <SafeImage
            src={property.images[activeImageIndex] || property.images[0]}
            alt={property.name}
            className="w-full h-full object-cover transition-opacity duration-300"
          />
        </div>
        <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 lg:grid-rows-2 gap-3 h-32 lg:h-[400px]">
          {[1, 2].map((idx) => {
            const imgSrc = property.images[idx] || property.images[0];
            const isSelected = activeImageIndex === idx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveImageIndex(activeImageIndex === idx ? 0 : idx)}
                className={`relative w-full h-full overflow-hidden text-left cursor-pointer ${
                  isSelected ? 'ring-2 ring-[#C6A15B] ring-inset' : ''
                }`}
                aria-label={`View photo ${idx + 1} of ${property.name}`}
              >
                <SafeImage
                  src={imgSrc}
                  alt={`${property.name} view ${idx + 1}`}
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Header & Date Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pb-8 border-b border-[#E6DECE] items-start">
        <div className="lg:col-span-8">
          <div className="text-xs text-[#6E6156]">
            {property.city}
            {property.district && property.district !== property.city ? `, ${property.district}` : ''}, {property.state}
            {property.pincode ? ` ${property.pincode}` : ''} · {property.guestRating.toFixed(1)} rating ({property.reviewCount} reviews)
            {property.isDemo && <span className="ml-2 text-[#8F6D2B] font-medium">· Demo listing</span>}
          </div>
          <h1 className="mt-1 font-serif-display text-4xl font-semibold text-[#3A2B24]">
            {property.name}
          </h1>
          <p className="mt-1 text-xs text-[#6E6156]">{property.address}</p>
          <p className="mt-4 text-sm text-[#4C3E35] leading-relaxed max-w-2xl">
            {property.description}
          </p>
          <div className="mt-4 text-xs text-[#6E6156]">
            <span className="font-medium text-[#3A2B24]">Amenities:</span> {property.amenities.join(' · ')}
          </div>
          <div className="mt-2 text-xs text-[#8F6D2B]">
            <span className="font-medium text-[#3A2B24]">Accessibility:</span> {property.accessibilityFeatures.join(' · ')}
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#3A2B24]">Check Availability & Rates</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#6E6156] mb-1">Check-in</label>
              <input
                type="date"
                value={checkIn}
                min={isoOffset(0)}
                onChange={(e) => setCheckIn(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-[#6E6156] mb-1">Check-out</label>
              <input
                type="date"
                value={checkOut}
                min={checkIn}
                onChange={(e) => setCheckOut(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#6E6156] mb-1">Guests</label>
              <select
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs"
              >
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? 'Guest' : 'Guests'}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#6E6156] mb-1">Rooms</label>
              <select
                value={roomsCount}
                onChange={(e) => setRoomsCount(Number(e.target.value))}
                className="w-full h-10 px-2.5 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-xs"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? 'Room' : 'Rooms'}</option>
                ))}
              </select>
            </div>
          </div>
          {isPlatinum && (
            <div className="pt-2 border-t border-[#E6DECE] flex items-start gap-2 text-xs text-[#747B55]">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Platinum 72h guarantee active: overrides stop-sell on Classic King standard rooms.</span>
            </div>
          )}
        </div>
      </div>

      {/* Room Types & Rate Plans */}
      <div className="mt-8 space-y-6">
        {rooms.map((rt) => (
          <div key={rt.id} className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-4 h-64 lg:h-auto">
                <SafeImage src={rt.images[0]} alt={rt.name} className="w-full h-full object-cover" />
              </div>
              <div className="lg:col-span-8 p-6 flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#6E6156]">
                      {rt.sizeSqFt} sq ft · Up to {rt.maxGuests} guests · {rt.bedConfig}
                    </div>
                    <h2 className="mt-0.5 font-serif-display text-2xl font-semibold text-[#3A2B24]">
                      {rt.name}
                    </h2>
                    <p className="mt-1 text-sm text-[#6E6156] leading-relaxed">{rt.description}</p>
                    <p className="mt-2 text-xs text-[#6E6156]">{rt.amenities.join(' · ')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCalendarRoomId(calendarRoomId === rt.id ? null : rt.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8F6D2B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    {calendarRoomId === rt.id ? 'Hide Calendar' : 'Availability Calendar'}
                  </button>
                </div>

                {/* Status / Restriction messages */}
                {rt.platinumGuaranteeAvailable && (
                  <div className="p-3 rounded-lg bg-[#EEF0E6] text-xs text-[#545B3C]">
                    Stop-sell is active on these dates, but your <strong>Platinum 72-hour guaranteed room</strong> benefit unlocks booking on this standard room.
                  </div>
                )}
                {!rt.bookable && (
                  <div className="p-3 rounded-lg bg-[#FEF3C7] text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>
                      {rt.anyStopSell
                        ? 'Stop-sell restriction active for selected dates.'
                        : rt.nights < rt.maxMinLos
                        ? `Minimum length of stay is ${rt.maxMinLos} nights for selected dates.`
                        : 'No rooms available for selected dates.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => joinWaitlist(rt.id)}
                      className="font-semibold underline whitespace-nowrap cursor-pointer"
                    >
                      Join Smart Waitlist
                    </button>
                  </div>
                )}

                {/* Availability Calendar strip */}
                {calendarRoomId === rt.id && (
                  <div className="pt-3 border-t border-[#E6DECE]">
                    <div className="text-xs font-medium text-[#3A2B24] mb-2">
                      21-Day Inventory & Restriction Calendar
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
                      {rt.calendar.map((day) => (
                        <div
                          key={day.date}
                          className={`rounded-lg border p-2 text-center text-xs ${
                            day.stopSell
                              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                              : day.availableCount === 0
                              ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
                              : 'bg-[#FAF8F3] border-[#E6DECE] text-[#3A2B24]'
                          }`}
                        >
                          <div className="font-mono text-[11px]">{day.date.slice(5)}</div>
                          <div className="font-mono font-medium tabular-nums">{formatINR(day.rate)}</div>
                          <div className="text-[10px]">
                            {day.stopSell
                              ? 'Stop-sell'
                              : day.availableCount === 0
                              ? 'Sold out'
                              : `${day.availableCount} left`}
                          </div>
                          {day.minLos > 1 && <div className="text-[10px]">Min {day.minLos}n</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Rate Plans Table */}
                <div className="divide-y divide-[#E6DECE] border-t border-[#E6DECE]">
                  {rt.ratePlans.map((rp) => (
                    <div key={rp.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#3A2B24]">{rp.name}</span>
                          {rp.memberOnly && !isMember && <Lock className="w-3.5 h-3.5 text-[#8F6D2B]" />}
                        </div>
                        <p className="text-xs text-[#6E6156] mt-0.5">
                          {rp.cancellationPolicy?.name || rp.description}
                          {rp.includesBreakfast ? ' · Daily breakfast included' : ''}
                          {!rp.modifiable ? ' · Non-modifiable' : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        {rp.lockedForGuest ? (
                          <Link
                            to="/login"
                            className="px-3.5 py-2 rounded-lg border border-[#C6A15B] text-[#8F6D2B] text-xs font-medium hover:bg-[#F1EBDD] whitespace-nowrap"
                          >
                            Sign in to unlock
                          </Link>
                        ) : (
                          <>
                            <div className="text-right">
                              <div className="font-mono text-base font-semibold text-[#3A2B24] tabular-nums">
                                {formatINR(rp.nightlyRate || 0)}
                                <span className="font-sans text-xs font-normal text-[#6E6156]"> / night</span>
                              </div>
                              <div className="text-[11px] text-[#6E6156] tabular-nums">
                                {rt.nights} {rt.nights === 1 ? 'night' : 'nights'}{roomsCount > 1 ? ` × ${roomsCount} rms` : ''}: {formatINR(rp.staySubtotal || 0)}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!rt.bookable}
                              onClick={() =>
                                navigate(
                                  `/book?propertyId=${property.id}&roomTypeId=${rt.id}&ratePlanId=${rp.id}&checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${roomsCount}`
                                )
                              }
                              className="px-4 py-2 rounded-lg bg-[#3A2B24] text-white text-xs font-medium hover:bg-[#4E3B31] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                            >
                              Book Now
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
