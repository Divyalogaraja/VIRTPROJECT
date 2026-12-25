import { MapPin, Star } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LocationAutocomplete } from '../../components/LocationAutocomplete';
import { SafeImage } from '../../components/SafeImage';
import { useAuth } from '../../context/AuthContext';
import { api, formatINR, isoOffset } from '../../services/api';

interface RoomTypeSummary {
  id: string;
  name: string;
  category: string;
  maxGuests: number;
  baseRate: number;
}

interface PropertyItem {
  id: string;
  name: string;
  city: string;
  district: string;
  state: string;
  country: string;
  pincode: string;
  address: string;
  propertyType: string;
  style: string;
  starRating: number;
  guestRating: number;
  reviewCount: number;
  description: string;
  amenities: string[];
  accessibilityFeatures: string[];
  images: string[];
  startingRate: number;
  memberStartingRate: number | null;
  roomTypesCount: number;
  roomCategories: string[];
  roomTypesSummary: RoomTypeSummary[];
  defaultRoomTypeId: string;
  defaultRatePlanId: string;
  availableRoomTypesCount: number;
  totalAvailableRooms: number;
  isAvailableForDates: boolean;
  platinumOverrideAvailable: boolean;
  availabilityNote: string;
  isDemo?: boolean;
  dataSource?: string;
}

interface AlternativeLocation {
  label: string;
  sublabel: string;
  type: string;
  query: string;
  propertyCount: number;
}

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  resort: 'Resort',
  business: 'Business Hotel',
  heritage: 'Heritage',
  boutique: 'Boutique',
  hill_lodge: 'Hill Lodge',
  city_hotel: 'City Hotel',
};

export function HotelsPage() {
  const { isMember } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [qInput, setQInput] = useState(searchParams.get('q') || '');
  const [activeQ, setActiveQ] = useState(searchParams.get('q') || '');
  const [style, setStyle] = useState(searchParams.get('style') || 'all');
  const [propertyType, setPropertyType] = useState(searchParams.get('propertyType') || 'all');
  const [roomCategory, setRoomCategory] = useState(searchParams.get('roomCategory') || 'all');
  const [sortBy, setSortBy] = useState(searchParams.get('sort') || 'popular');
  const [maxPrice, setMaxPrice] = useState(Number(searchParams.get('maxPrice') || 25000));
  const [minRating, setMinRating] = useState(Number(searchParams.get('minRating') || 0));
  const [amenity, setAmenity] = useState(searchParams.get('amenity') || '');
  const [accessibility, setAccessibility] = useState('');
  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || isoOffset(2));
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || isoOffset(4));
  const [guests, setGuests] = useState(Number(searchParams.get('guests') || 2));
  const [rooms, setRooms] = useState(Number(searchParams.get('rooms') || 1));

  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [unavailable, setUnavailable] = useState<PropertyItem[]>([]);
  const [alternatives, setAlternatives] = useState<AlternativeLocation[]>([]);
  const [hasDemoListings, setHasDemoListings] = useState(false);
  const [nights, setNights] = useState(2);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const syncUrlParams = (overrideQ?: string) => {
    const queryValue = overrideQ !== undefined ? overrideQ : activeQ;
    const params = new URLSearchParams();
    if (queryValue.trim()) params.set('q', queryValue.trim());
    params.set('checkIn', checkIn);
    params.set('checkOut', checkOut);
    params.set('guests', String(guests));
    params.set('rooms', String(rooms));
    if (style !== 'all') params.set('style', style);
    if (propertyType !== 'all') params.set('propertyType', propertyType);
    if (roomCategory !== 'all') params.set('roomCategory', roomCategory);
    if (sortBy !== 'popular') params.set('sort', sortBy);
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    setLoading(true);
    setError('');
    api
      .get('/hotels/properties', {
        params: {
          q: activeQ || undefined,
          style: style !== 'all' ? style : undefined,
          propertyType: propertyType !== 'all' ? propertyType : undefined,
          roomCategory: roomCategory !== 'all' ? roomCategory : undefined,
          sort: sortBy,
          maxPrice,
          minRating: minRating || undefined,
          amenity: amenity || undefined,
          accessibility: accessibility || undefined,
          guests,
          rooms,
          checkIn,
          checkOut,
          onlyAvailable: 'true',
        },
      })
      .then((res) => {
        setProperties(res.data.properties || []);
        setUnavailable(res.data.unavailableProperties || []);
        setAlternatives(res.data.alternativeDestinations || []);
        setNights(res.data.nights || 1);
        setHasDemoListings(Boolean(res.data.hasDemoListings));
      })
      .catch((err) => {
        setError(err?.response?.data?.error || 'Could not load hotels for selected criteria.');
        setProperties([]);
        setUnavailable([]);
      })
      .finally(() => setLoading(false));
  }, [activeQ, style, propertyType, roomCategory, sortBy, maxPrice, minRating, amenity, accessibility, guests, rooms, checkIn, checkOut, isMember]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setActiveQ(qInput.trim());
    syncUrlParams(qInput.trim());
  };

  const resetAll = () => {
    setQInput('');
    setActiveQ('');
    setStyle('all');
    setPropertyType('all');
    setRoomCategory('all');
    setSortBy('popular');
    setMaxPrice(25000);
    setMinRating(0);
    setAmenity('');
    setAccessibility('');
    setGuests(2);
    setRooms(1);
    setSearchParams({}, { replace: true });
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6DECE]">
        <div>
          <h1 className="font-serif-display text-4xl font-semibold text-[#3A2B24]">
            {activeQ ? `Stays in “${activeQ}”` : 'InnReservaa Across India'}
          </h1>
          <p className="mt-1.5 text-sm text-[#6E6156]">
            {isMember
              ? 'Availability checked against database inventory with your 12% signed-in member discount.'
              : 'Search any city, town, district, state, union territory, or pincode across India.'}
          </p>
          {hasDemoListings && (
            <p className="mt-1 text-xs text-[#8F6D2B]">
              Seeded properties are labeled <strong>Demo listing</strong> for testing. Property Admins can register verified hotels in any Indian location.
            </p>
          )}
        </div>
        {!isMember && (
          <Link
            to="/login"
            className="text-sm font-medium text-[#8F6D2B] hover:text-[#3A2B24] hover:underline whitespace-nowrap shrink-0"
          >
            Sign in for Member Rates
          </Link>
        )}
      </div>

      {/* All-Location Search Toolbar */}
      <form
        onSubmit={handleSubmit}
        className="mt-6 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end shadow-sm"
      >
        <div className="lg:col-span-3">
          <label htmlFor="hotels-dest" className="block text-xs font-medium text-[#6E6156] mb-1">
            City, district, state, or hotel
          </label>
          <LocationAutocomplete
            id="hotels-dest"
            value={qInput}
            onChange={(v) => {
              setQInput(v);
              if (v === '') setActiveQ('');
            }}
            onSelect={(s) => {
              setQInput(s.query);
              setActiveQ(s.query);
              syncUrlParams(s.query);
            }}
            inputClassName="h-10"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-[#6E6156] mb-1">Check-in</label>
          <input
            type="date"
            value={checkIn}
            min={isoOffset(0)}
            onChange={(e) => {
              setCheckIn(e.target.value);
              if (e.target.value >= checkOut) {
                const next = new Date(`${e.target.value}T12:00:00Z`);
                next.setUTCDate(next.getUTCDate() + 1);
                setCheckOut(next.toISOString().slice(0, 10));
              }
            }}
            className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24] tabular-nums focus:bg-[#FFFFFF]"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-[#6E6156] mb-1">Check-out</label>
          <input
            type="date"
            value={checkOut}
            min={checkIn}
            onChange={(e) => setCheckOut(e.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24] tabular-nums focus:bg-[#FFFFFF]"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-xs font-medium text-[#6E6156] mb-1">Guests</label>
          <select
            value={guests}
            onChange={(e) => setGuests(Number(e.target.value))}
            className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24]"
          >
            {[1, 2, 3, 4, 5, 6, 8].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'Guest' : 'Guests'}
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-1">
          <label className="block text-xs font-medium text-[#6E6156] mb-1">Rooms</label>
          <select
            value={rooms}
            onChange={(e) => setRooms(Number(e.target.value))}
            className="w-full h-10 px-2.5 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24]"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'Rm' : 'Rms'}
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-2">
          <button
            type="submit"
            className="w-full h-10 px-5 rounded-lg bg-[#3A2B24] text-[#FFFFFF] text-sm font-medium hover:bg-[#4E3B31] transition-colors whitespace-nowrap cursor-pointer"
          >
            Search Stays
          </button>
        </div>
      </form>

      {/* Faceted Filters & Sort Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4 text-xs text-[#6E6156]">
        <div className="flex flex-wrap items-center gap-3.5">
          <label className="flex items-center gap-1.5">
            <span>Sort:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="border border-[#E6DECE] bg-[#FFFFFF] rounded-md px-2 py-1 text-[#3A2B24]"
            >
              <option value="popular">Popularity</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating_desc">Highest Rated</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span>Category:</span>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
              className="border border-[#E6DECE] bg-[#FFFFFF] rounded-md px-2 py-1 text-[#3A2B24]"
            >
              <option value="all">All categories</option>
              <option value="resort">Resort</option>
              <option value="business">Business Hotel</option>
              <option value="heritage">Heritage</option>
              <option value="boutique">Boutique</option>
              <option value="hill_lodge">Hill Lodge</option>
              <option value="city_hotel">City Hotel</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span>Room type:</span>
            <select
              value={roomCategory}
              onChange={(e) => setRoomCategory(e.target.value)}
              className="border border-[#E6DECE] bg-[#FFFFFF] rounded-md px-2 py-1 text-[#3A2B24]"
            >
              <option value="all">All rooms</option>
              <option value="standard">Standard</option>
              <option value="deluxe">Deluxe</option>
              <option value="suite">Suite</option>
              <option value="villa">Villa</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span>Amenity:</span>
            <select
              value={amenity}
              onChange={(e) => setAmenity(e.target.value)}
              className="border border-[#E6DECE] bg-[#FFFFFF] rounded-md px-2 py-1 text-[#3A2B24]"
            >
              <option value="">Any</option>
              <option value="pool">Pool</option>
              <option value="spa">Spa</option>
              <option value="dining">Dining</option>
              <option value="ev">EV Charging</option>
              <option value="fitness">Fitness Studio</option>
              <option value="transfer">Airport Transfer</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span>Ambience:</span>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="border border-[#E6DECE] bg-[#FFFFFF] rounded-md px-2 py-1 text-[#3A2B24]"
            >
              <option value="all">All</option>
              <option value="coastal">Coastal</option>
              <option value="urban">Urban</option>
              <option value="heritage">Heritage</option>
              <option value="mountain">Mountain</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span>Accessibility:</span>
            <select
              value={accessibility}
              onChange={(e) => setAccessibility(e.target.value)}
              className="border border-[#E6DECE] bg-[#FFFFFF] rounded-md px-2 py-1 text-[#3A2B24]"
            >
              <option value="">Any</option>
              <option value="wheelchair">Wheelchair routes</option>
              <option value="roll-in">Roll-in shower</option>
              <option value="hearing">Hearing loop</option>
              <option value="visual">Visual alerts</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span>Budget:</span>
            <input
              type="range"
              min={3500}
              max={25000}
              step={500}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-24 accent-[#747B55]"
            />
            <span className="font-mono text-[#3A2B24] tabular-nums">{formatINR(maxPrice)}</span>
          </label>
          <label className="flex items-center gap-1.5">
            <span>Rating:</span>
            <select
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              className="border border-[#E6DECE] bg-[#FFFFFF] rounded-md px-2 py-1 text-[#3A2B24]"
            >
              <option value={0}>Any</option>
              <option value={4.5}>4.5+</option>
              <option value={4.7}>4.7+</option>
              <option value={4.8}>4.8+</option>
              <option value={4.9}>4.9+</option>
            </select>
          </label>
        </div>
        <div className="tabular-nums whitespace-nowrap font-medium text-[#747B55]">
          {properties.length} available · {nights} {nights === 1 ? 'night' : 'nights'} · {rooms} {rooms === 1 ? 'room' : 'rooms'}
        </div>
      </div>

      {error && (
        <div className="mt-6 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[440px] rounded-xl bg-[#FFFFFF] border border-[#E6DECE] animate-pulse" />
          ))}
        </div>
      ) : properties.length === 0 && unavailable.length === 0 ? (
        <div className="mt-10 bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-12 text-center">
          <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
            No hotels found{activeQ ? ` in “${activeQ}”` : ''}
          </h2>
          <p className="mt-2 text-sm text-[#6E6156] max-w-lg mx-auto">
            There are currently no matching properties in our database for this location or filter combination. Property Admins can register verified hotels in any Indian city, town, district, or state from the Admin dashboard.
          </p>
          {alternatives.length > 0 && (
            <div className="mt-6">
              <div className="text-xs font-medium text-[#6E6156] mb-3">
                Explore destinations with active database inventory:
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {alternatives.map((alt) => (
                  <button
                    key={`${alt.type}-${alt.label}`}
                    type="button"
                    onClick={() => {
                      setQInput(alt.query);
                      setActiveQ(alt.query);
                      syncUrlParams(alt.query);
                    }}
                    className="px-3.5 py-1.5 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] hover:bg-[#3A2B24] hover:text-[#FFFFFF] text-xs font-medium text-[#3A2B24] transition-colors cursor-pointer"
                  >
                    {alt.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={resetAll}
            className="mt-6 px-5 py-2.5 rounded-lg bg-[#3A2B24] text-[#FFFFFF] text-sm font-medium hover:bg-[#4E3B31] cursor-pointer"
          >
            Show All Destinations
          </button>
        </div>
      ) : (
        <>
          {properties.length > 0 && (
            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {properties.map((p) => {
                const detailUrl = `/hotels/${p.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${rooms}`;
                const bookUrl = `/book?propertyId=${p.id}&roomTypeId=${p.defaultRoomTypeId}&ratePlanId=${p.defaultRatePlanId}&checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${rooms}`;
                return (
                  <article
                    key={p.id}
                    className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] overflow-hidden flex flex-col hover:shadow-lg transition-shadow"
                  >
                    <div className="relative h-52 overflow-hidden">
                      <SafeImage src={p.images[0]} alt={p.name} className="w-full h-full object-cover" />
                      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#241A15]/65 to-transparent pointer-events-none" />
                      {p.isDemo && (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-[#3A2B24]/85 text-[#E3C88B] text-[11px] font-medium tracking-wide">
                          Demo listing
                        </span>
                      )}
                      {p.dataSource === 'property_admin' && (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded bg-[#747B55]/90 text-[#FFFFFF] text-[11px] font-medium tracking-wide">
                          Verified property
                        </span>
                      )}
                      <span className="absolute bottom-2.5 right-3 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFFFF]/95 text-[#3A2B24] text-xs font-semibold tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-[#C6A15B] text-[#C6A15B]" />
                        {p.guestRating.toFixed(1)}
                        <span className="font-normal text-[#6E6156]">({p.reviewCount})</span>
                      </span>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-[#6E6156]">
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="w-3.5 h-3.5 text-[#8F6D2B] shrink-0" />
                            <span className="truncate">
                              {p.city}
                              {p.district && p.district !== p.city ? `, ${p.district}` : ''}
                              {`, ${p.state}`}
                            </span>
                          </span>
                          <span className="whitespace-nowrap shrink-0 text-[#8F6D2B] font-medium">
                            {PROPERTY_TYPE_LABELS[p.propertyType] || p.style}
                          </span>
                        </div>
                        <h2 className="mt-1 font-serif-display text-2xl font-semibold text-[#3A2B24] leading-tight">
                          {p.name}
                        </h2>
                        <p className="mt-0.5 text-[11px] text-[#6E6156] truncate">{p.address}</p>
                        <div
                          className={`mt-2 text-xs font-medium ${
                            p.platinumOverrideAvailable ? 'text-[#8F6D2B]' : 'text-[#747B55]'
                          }`}
                        >
                          {p.availabilityNote}
                        </div>
                        <p className="mt-2 text-xs text-[#4C3E35] line-clamp-2 leading-relaxed">
                          {p.description}
                        </p>
                        {p.roomTypesSummary?.length > 0 && (
                          <div className="mt-2.5 text-[11px] text-[#6E6156]">
                            <span className="font-semibold text-[#3A2B24]">Rooms: </span>
                            {p.roomTypesSummary.map((r) => r.name.replace('InnReservaa ', '')).join(' · ')}
                          </div>
                        )}
                        <div className="mt-1.5 text-[11px] text-[#6E6156]">
                          <span className="font-semibold text-[#3A2B24]">Amenities: </span>
                          {p.amenities.slice(0, 4).join(' · ')}
                        </div>
                      </div>

                      <div className="pt-3.5 border-t border-[#E6DECE] space-y-3">
                        <div className="flex items-end justify-between gap-2">
                          <div>
                            <div className="text-[11px] text-[#6E6156]">
                              {p.memberStartingRate ? 'Member rate from' : 'Starting rate'}
                            </div>
                            <div className="font-mono text-lg font-semibold text-[#3A2B24] tabular-nums">
                              {formatINR(p.memberStartingRate ?? p.startingRate)}
                              <span className="font-sans text-xs font-normal text-[#6E6156]"> / night</span>
                            </div>
                          </div>
                          {p.memberStartingRate && (
                            <span className="text-[11px] font-medium text-[#747B55] whitespace-nowrap">
                              12% member savings
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <Link
                            to={detailUrl}
                            className="px-3 py-2 rounded-lg border border-[#3A2B24] bg-transparent text-[#3A2B24] text-xs font-medium text-center hover:bg-[#F1EBDD] transition-colors whitespace-nowrap"
                          >
                            View Details
                          </Link>
                          <Link
                            to={bookUrl}
                            className="px-3 py-2 rounded-lg bg-[#3A2B24] text-[#FFFFFF] text-xs font-medium text-center hover:bg-[#4E3B31] transition-colors whitespace-nowrap"
                          >
                            Book Now
                          </Link>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Sold-out or restricted matches clearly separated */}
          {unavailable.length > 0 && (
            <div className="mt-10 pt-8 border-t border-[#E6DECE]">
              <h2 className="font-serif-display text-2xl font-semibold text-[#3A2B24]">
                Unavailable for {checkIn} to {checkOut}
              </h2>
              <p className="mt-1 text-xs text-[#6E6156]">
                These matching properties have insufficient room inventory, capacity limits, or active booking restrictions for {guests} {guests === 1 ? 'guest' : 'guests'} and {rooms} {rooms === 1 ? 'room' : 'rooms'}.
              </p>
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {unavailable.map((p) => (
                  <div
                    key={p.id}
                    className="bg-[#FFFFFF] rounded-xl border border-[#E6DECE] p-5 opacity-95 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs text-[#6E6156]">
                        {p.city}, {p.state}
                      </div>
                      <div className="mt-0.5 font-serif-display text-xl font-semibold text-[#3A2B24]">
                        {p.name}
                      </div>
                      <div className="mt-1 text-xs font-medium text-[#8F6D2B]">
                        {p.availabilityNote}
                      </div>
                    </div>
                    <Link
                      to={`/hotels/${p.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${rooms}`}
                      className="text-xs font-medium text-[#747B55] hover:underline self-start"
                    >
                      Check alternate dates / Join Waitlist
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
