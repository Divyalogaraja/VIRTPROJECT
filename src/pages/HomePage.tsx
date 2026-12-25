import {
  ArrowRight,
  Award,
  Calculator,
  Clock,
  Compass,
  HeadphonesIcon,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Wallet,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LocationAutocomplete } from '../components/LocationAutocomplete';
import { SafeImage } from '../components/SafeImage';
import { useAuth } from '../context/AuthContext';
import { api, extractApiError, formatINR, isoOffset } from '../services/api';

interface PropertySummary {
  id: string;
  name: string;
  city: string;
  district?: string;
  state: string;
  style: string;
  guestRating: number;
  reviewCount: number;
  description: string;
  images: string[];
  startingRate: number;
  memberStartingRate: number | null;
  isDemo?: boolean;
}

interface DestinationItem {
  label: string;
  sublabel: string;
  type: 'city' | 'district' | 'state' | 'property';
  query: string;
  propertyCount: number;
}

interface RecommendationItem {
  propertyId: string;
  propertyName: string;
  city: string;
  style: string;
  startingRate: number;
  guestRating: number;
  image: string;
  matchScore: number;
  reasons: string[];
  accessibilityMatched: string[];
}

const DEMO_TESTIMONIALS = [
  {
    name: 'Meera Nair',
    role: 'Gold Member · Kochi',
    quote:
      'Booking directly through InnReservaa saved us third-party fees and gave us late check-out and reward points automatically after our stay.',
    rating: 5,
  },
  {
    name: 'Karthik Subramanian',
    role: 'Platinum Member · Chennai',
    quote:
      'Searching across cities from Vellore to Ooty is effortless, and the transparent cancellation rules make business travel far less stressful.',
    rating: 5,
  },
  {
    name: 'Aditi Kulkarni',
    role: 'Silver Member · Mumbai',
    quote:
      'The calm room selection, clear GST pricing breakdown, and instant confirmation number felt like a flagship hospitality concierge.',
    rating: 5,
  },
];

export function HomePage() {
  const { user, isMember, toast } = useAuth();
  const navigate = useNavigate();

  const [destination, setDestination] = useState('');
  const [checkIn, setCheckIn] = useState(isoOffset(2));
  const [checkOut, setCheckOut] = useState(isoOffset(4));
  const [guests, setGuests] = useState(2);
  const [rooms, setRooms] = useState(1);

  const [properties, setProperties] = useState<PropertySummary[]>([]);
  const [destinations, setDestinations] = useState<DestinationItem[]>([]);
  const [loadingProps, setLoadingProps] = useState(true);

  // Direct booking savings calculator
  const [calcRate, setCalcRate] = useState(9000);
  const [calcNights, setCalcNights] = useState(3);
  const otaTotal = Math.round(calcRate * calcNights * 1.12);
  const memberDirectTotal = Math.round(calcRate * calcNights * 0.88);
  const estimatedSavings = otaTotal - memberDirectTotal;
  const estimatedPoints = Math.round(
    (memberDirectTotal / 100) * 10 * (user?.member?.pointsMultiplier || 1)
  );

  // Personalized recommendations & accessibility matcher
  const [recMode, setRecMode] = useState<'rule_based' | 'gemini'>('rule_based');
  const [recAmbience, setRecAmbience] = useState<'any' | 'coastal' | 'urban' | 'heritage' | 'mountain'>('coastal');
  const [recBudget, setRecBudget] = useState(11000);
  const [recWheelchair, setRecWheelchair] = useState(false);
  const [recRollIn, setRecRollIn] = useState(true);
  const [recLoading, setRecLoading] = useState(false);
  const [recNote, setRecNote] = useState('');
  const [recEngine, setRecEngine] = useState<'rule_based' | 'gemini' | null>(null);
  const [recError, setRecError] = useState('');
  const [recs, setRecs] = useState<RecommendationItem[]>([]);

  useEffect(() => {
    setLoadingProps(true);
    Promise.all([
      api.get('/hotels/properties'),
      api.get('/hotels/locations', { params: { q: '' } }),
    ])
      .then(([propsRes, locRes]) => {
        setProperties(propsRes.data.properties || []);
        const cityOnly = (locRes.data.suggestions || []).filter(
          (s: DestinationItem) => s.type === 'city'
        );
        setDestinations(cityOnly.slice(0, 8));
      })
      .catch(() => {})
      .finally(() => setLoadingProps(false));
  }, [isMember]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (destination.trim()) params.set('q', destination.trim());
    params.set('checkIn', checkIn);
    params.set('checkOut', checkOut);
    params.set('guests', String(guests));
    params.set('rooms', String(rooms));
    navigate(`/hotels?${params.toString()}`);
  };

  const fetchRecommendations = async (modeOverride?: 'rule_based' | 'gemini') => {
    const mode = modeOverride || recMode;
    setRecLoading(true);
    setRecError('');
    try {
      const { data } = await api.post('/ai/recommendations', {
        mode,
        budgetMax: recBudget,
        preferences: {
          preferredAmbience: recAmbience,
          accessibilityNeeds: {
            wheelchairAccessible: recWheelchair,
            rollInShower: recRollIn,
            visualAlerts: false,
            hearingLoop: false,
            lowBedHeight: false,
            elevatorProximity: true,
          },
        },
      });
      setRecs(data.items || []);
      setRecNote(data.note || '');
      setRecEngine(data.engine);
    } catch (err) {
      const msg = extractApiError(err, 'Recommendation engine unavailable.');
      setRecError(msg);
      toast(msg, 'error');
    } finally {
      setRecLoading(false);
    }
  };

  const heroImage = '/src/assets/images/hero_innreservaa_grand_1797857881071.jpg';

  return (
    <div>
      {/* 1. Hero Section */}
      <section className="relative bg-[#241A15]">
        <div className="relative min-h-[560px] lg:min-h-[620px] flex flex-col justify-end">
          <div className="absolute inset-0 overflow-hidden">
            <SafeImage
              src={heroImage}
              alt="InnReservaa luxury coastal resort courtyard at twilight"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#241A15]/90 via-[#3A2B24]/50 to-[#241A15]/25" />
          </div>

          <div className="relative z-10 max-w-[1280px] w-full mx-auto px-6 pt-24 pb-12">
            <p className="text-xs sm:text-sm font-medium uppercase tracking-[0.16em] text-[#C6A15B] mb-3">
              InnReservaa · Direct Booking & Loyalty Platform
            </p>
            <h1 className="font-serif-display text-[clamp(2.6rem,5vw,4.5rem)] font-semibold text-white leading-[1.04] max-w-3xl">
              Discover Your Perfect Stay
            </h1>
            <p className="mt-4 text-base text-white/85 max-w-xl leading-relaxed">
              Book directly across India for member-exclusive pricing, transparent cancellation policies, real room availability, and rewarding points on every stay.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/hotels"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C6A15B] text-[#241A15] text-sm font-semibold hover:bg-[#D5B26E] transition-colors"
              >
                Explore Hotels <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/loyalty"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white/10 border border-white/25 text-white text-sm font-medium hover:bg-white/20 transition-colors"
              >
                Loyalty Rewards
              </Link>
            </div>

            {/* Integrated Search Bar */}
            <form
              onSubmit={handleSearch}
              className="mt-8 bg-white rounded-xl p-4 shadow-xl border border-[#E6DECE]/60 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
            >
              <div className="lg:col-span-4">
                <label htmlFor="home-dest" className="block text-xs font-medium text-[#6E6156] mb-1.5">
                  Destination (any city, district, state, or pincode)
                </label>
                <LocationAutocomplete
                  id="home-dest"
                  value={destination}
                  onChange={setDestination}
                  onSelect={(s) => setDestination(s.query)}
                  placeholder="Enter any destination in India..."
                  inputClassName="h-11"
                />
              </div>
              <div className="lg:col-span-2">
                <label htmlFor="home-in" className="block text-xs font-medium text-[#6E6156] mb-1.5">
                  Check-in
                </label>
                <input
                  id="home-in"
                  type="date"
                  value={checkIn}
                  min={isoOffset(0)}
                  onChange={(e) => setCheckIn(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24] tabular-nums focus:bg-white"
                />
              </div>
              <div className="lg:col-span-2">
                <label htmlFor="home-out" className="block text-xs font-medium text-[#6E6156] mb-1.5">
                  Check-out
                </label>
                <input
                  id="home-out"
                  type="date"
                  value={checkOut}
                  min={checkIn}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24] tabular-nums focus:bg-white"
                />
              </div>
              <div className="lg:col-span-2 grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="home-guests" className="block text-xs font-medium text-[#6E6156] mb-1.5">
                    Guests
                  </label>
                  <select
                    id="home-guests"
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    className="w-full h-11 px-2 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24] focus:bg-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="home-rooms" className="block text-xs font-medium text-[#6E6156] mb-1.5">
                    Rooms
                  </label>
                  <select
                    id="home-rooms"
                    value={rooms}
                    onChange={(e) => setRooms(Number(e.target.value))}
                    className="w-full h-11 px-2 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24] focus:bg-white"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="lg:col-span-2">
                <button
                  type="submit"
                  className="w-full h-11 px-5 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Search Hotels
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* 2. Featured Hotels Showcase */}
      <section className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8F6D2B] mb-1">
              Curated Portfolio
            </p>
            <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#3A2B24]">
              Featured Hotels
            </h2>
            <p className="mt-1.5 text-sm text-[#6E6156]">
              {properties.length > 0
                ? `${properties.length} properties across India available for direct reservation. Seeded entries are labeled as demo listings.`
                : 'Search any city, town, district, or state across India for live availability.'}
            </p>
          </div>
          <Link
            to="/hotels"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8F6D2B] hover:text-[#3A2B24] transition-colors whitespace-nowrap shrink-0"
          >
            View all {properties.length > 0 ? properties.length : ''} hotels <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loadingProps ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-80 rounded-xl bg-white border border-[#E6DECE] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {properties.slice(0, 4).map((p, idx) => (
              <Link
                key={p.id}
                to={`/hotels/${p.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${rooms}`}
                className={`group rounded-xl overflow-hidden bg-white border border-[#E6DECE] hover:shadow-md transition-all flex flex-col ${
                  idx === 0 ? 'md:col-span-2' : 'md:col-span-1'
                }`}
              >
                <div className={`relative overflow-hidden ${idx === 0 ? 'h-64 md:h-72' : 'h-60'}`}>
                  <SafeImage
                    src={p.images[0]}
                    alt={p.name}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                  />
                  {p.isDemo && (
                    <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded bg-[#3A2B24]/85 text-[#E3C88B] text-[11px] font-medium">
                      Demo listing
                    </span>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="text-xs text-[#6E6156] capitalize">
                      {p.city}, {p.state} · {p.style} · {p.guestRating.toFixed(1)} ({p.reviewCount})
                    </div>
                    <h3 className="mt-1 font-serif-display text-2xl font-semibold text-[#3A2B24] group-hover:text-[#8F6D2B] transition-colors">
                      {p.name}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#6E6156] line-clamp-2 leading-relaxed">
                      {p.description}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[#E6DECE] flex items-end justify-between gap-3">
                    <div>
                      <span className="text-xs text-[#6E6156]">From </span>
                      <span className="font-mono text-lg font-semibold text-[#3A2B24] tabular-nums">
                        {formatINR(p.memberStartingRate ?? p.startingRate)}
                      </span>
                      <span className="text-xs text-[#6E6156]"> / night</span>
                    </div>
                    <span className="text-xs font-medium text-[#747B55] whitespace-nowrap">
                      {p.memberStartingRate ? 'Member rate applied' : 'Direct rate'}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 3. Popular Destinations (dynamically populated from database) */}
      {destinations.length > 0 && (
        <section className="bg-[#F1EBDD]/70 border-y border-[#E6DECE] py-14">
          <div className="max-w-[1280px] mx-auto px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#747B55] mb-1">
                  Across India
                </p>
                <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#3A2B24]">
                  Popular Destinations
                </h2>
              </div>
              <Link to="/hotels" className="text-sm font-medium text-[#8F6D2B] hover:underline">
                Search any city or district
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {destinations.map((dest) => (
                <Link
                  key={dest.label}
                  to={`/hotels?q=${encodeURIComponent(dest.query)}&checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}&rooms=${rooms}`}
                  className="bg-white rounded-xl border border-[#E6DECE] p-4 hover:border-[#C6A15B] hover:shadow-sm transition-all flex items-start justify-between gap-3 group"
                >
                  <div className="min-w-0">
                    <div className="font-serif-display text-xl font-semibold text-[#3A2B24] group-hover:text-[#8F6D2B] truncate">
                      {dest.label}
                    </div>
                    <div className="text-xs text-[#6E6156] truncate mt-0.5">{dest.sublabel}</div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#747B55] shrink-0 mt-1">
                    <MapPin className="w-3 h-3" /> {dest.propertyCount}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. Why Choose InnReservaa */}
      <section className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8F6D2B] mb-1">
            Direct Hospitality Promise
          </p>
          <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#3A2B24]">
            Why Choose InnReservaa
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: Wallet,
              title: 'Best Direct Rates',
              desc: 'Members save 12% instantly over Best Available Rate with zero online travel agency markups.',
            },
            {
              icon: Clock,
              title: 'Flexible Policies',
              desc: 'Clear cancellation windows, date modifications, and transparent GST invoices before you pay.',
            },
            {
              icon: Award,
              title: 'Tiered Loyalty Points',
              desc: 'Earn Silver, Gold, or Platinum multipliers on every stay and redeem points for nights and dining.',
            },
            {
              icon: HeadphonesIcon,
              title: 'Attentive Guest Care',
              desc: 'Saved room preferences, accessibility support, and direct front-office resolution on every trip.',
            },
          ].map((item) => (
            <div key={item.title} className="bg-white rounded-xl border border-[#E6DECE] p-6">
              <div className="w-10 h-10 rounded-lg bg-[#F1EBDD] flex items-center justify-center text-[#8F6D2B] mb-4">
                <item.icon className="w-5 h-5" />
              </div>
              <h3 className="font-serif-display text-xl font-semibold text-[#3A2B24]">{item.title}</h3>
              <p className="mt-2 text-sm text-[#6E6156] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Loyalty Rewards Promotional Section & Savings Calculator */}
      <section className="bg-white border-y border-[#E6DECE] py-16">
        <div className="max-w-[1280px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-2 text-sm font-medium text-[#747B55] mb-2">
              <Calculator className="w-4 h-4" /> Direct Booking Savings Calculator
            </div>
            <h2 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
              Keep Third-Party Fees in Your Pocket
            </h2>
            <p className="mt-2 text-sm text-[#6E6156] leading-relaxed">
              Signed-in InnReservaa members save 12% over Best Available Rate and skip typical 12% online travel agency markups.
            </p>

            <div className="mt-6 space-y-5">
              <div>
                <div className="flex justify-between text-xs font-medium text-[#3A2B24] mb-1.5">
                  <span>Estimated room rate / night</span>
                  <span className="font-mono tabular-nums">{formatINR(calcRate)}</span>
                </div>
                <input
                  type="range"
                  min={3500}
                  max={25000}
                  step={500}
                  value={calcRate}
                  onChange={(e) => setCalcRate(Number(e.target.value))}
                  className="w-full accent-[#3A2B24]"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-medium text-[#3A2B24] mb-1.5">
                  <span>Length of stay</span>
                  <span className="font-mono tabular-nums">{calcNights} {calcNights === 1 ? 'night' : 'nights'}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={calcNights}
                  onChange={(e) => setCalcNights(Number(e.target.value))}
                  className="w-full accent-[#3A2B24]"
                />
              </div>

              <div className="pt-4 border-t border-[#E6DECE] space-y-2.5 text-sm">
                <div className="flex justify-between text-[#6E6156]">
                  <span>Typical OTA listing total</span>
                  <span className="font-mono tabular-nums line-through">{formatINR(otaTotal)}</span>
                </div>
                <div className="flex justify-between text-[#3A2B24] font-medium">
                  <span>InnReservaa Member Direct</span>
                  <span className="font-mono tabular-nums">{formatINR(memberDirectTotal)}</span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-[#E6DECE]">
                  <span className="font-semibold text-[#747B55]">Estimated savings + points</span>
                  <span className="text-right">
                    <span className="block font-mono font-semibold text-lg text-[#747B55] tabular-nums">
                      {formatINR(estimatedSavings)}
                    </span>
                    <span className="text-xs text-[#6E6156] tabular-nums">
                      +{estimatedPoints.toLocaleString()} loyalty pts
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
                  InnReservaa Club Tiers
                </h2>
                <p className="text-sm text-[#6E6156] mt-1">
                  Automatic calendar-year upgrades based on qualifying nights completed.
                </p>
              </div>
              <Link
                to="/loyalty"
                className="text-sm font-medium text-[#8F6D2B] hover:text-[#3A2B24] whitespace-nowrap shrink-0"
              >
                Explore Rewards
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  tier: 'Silver',
                  req: '0–9 nights / year',
                  mult: '1.0x points',
                  bg: 'bg-[#FAF8F3] border-[#E6DECE] text-[#3A2B24]',
                  perk: 'Member-only direct rates, free Wi-Fi, express digital check-in.',
                },
                {
                  tier: 'Gold',
                  req: '10–24 nights / year',
                  mult: '1.25x points',
                  bg: 'bg-[#F1EBDD] border-[#DFCFA9] text-[#3A2B24]',
                  perk: '2:00 PM late check-out, dining savings, welcome amenity.',
                },
                {
                  tier: 'Platinum',
                  req: '25+ nights / year',
                  mult: '1.5x points',
                  bg: 'bg-[#3A2B24] border-[#3A2B24] text-white',
                  perk: '72h guaranteed standard room overriding stop-sell, breakfast for two.',
                },
              ].map((card) => (
                <div key={card.tier} className={`rounded-xl border p-5 flex flex-col justify-between ${card.bg}`}>
                  <div>
                    <div className={`text-xs font-medium ${card.tier === 'Platinum' ? 'text-[#C6A15B]' : 'text-[#6E6156]'}`}>
                      {card.req}
                    </div>
                    <div className="mt-1 font-serif-display text-2xl font-semibold">{card.tier}</div>
                    <div className={`mt-2 text-xs font-mono font-medium ${card.tier === 'Platinum' ? 'text-[#CDD2B9]' : 'text-[#8F6D2B]'}`}>
                      {card.mult}
                    </div>
                    <p className={`mt-3 text-xs leading-relaxed ${card.tier === 'Platinum' ? 'text-white/80' : 'text-[#6E6156]'}`}>
                      {card.perk}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-2 text-xs text-[#6E6156]">
              <ShieldCheck className="w-4 h-4 text-[#747B55] shrink-0" />
              <span>
                Points post after checkout, become redeemable in 24 hours, and remain active for 24 months after your last qualifying activity.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Personalized Recommendations & Accessibility Match */}
      <section className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-[#8F6D2B] mb-1">
              <Compass className="w-4 h-4" /> Personalized Match & Accessibility Filter
            </div>
            <h2 className="font-serif-display text-3xl font-semibold text-[#3A2B24]">
              Find the Right Sanctuary for Your Stay
            </h2>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white border border-[#E6DECE] self-start">
            <button
              type="button"
              onClick={() => setRecMode('rule_based')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                recMode === 'rule_based' ? 'bg-[#3A2B24] text-white' : 'text-[#6E6156] hover:text-[#3A2B24]'
              }`}
            >
              Rule-Based Match
            </button>
            <button
              type="button"
              onClick={() => setRecMode('gemini')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                recMode === 'gemini' ? 'bg-[#C6A15B] text-[#241A15]' : 'text-[#6E6156] hover:text-[#3A2B24]'
              }`}
            >
              AI Concierge
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E6DECE] p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div>
              <label className="block text-xs font-medium text-[#6E6156] mb-1.5">Preferred ambience</label>
              <select
                value={recAmbience}
                onChange={(e) => setRecAmbience(e.target.value as typeof recAmbience)}
                className="w-full h-10 px-3 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm"
              >
                <option value="any">Any setting</option>
                <option value="coastal">Coastal resort</option>
                <option value="urban">City business flagship</option>
                <option value="heritage">Heritage courtyard</option>
                <option value="mountain">Highland retreat</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#6E6156] mb-1.5">
                Nightly budget target ({formatINR(recBudget)})
              </label>
              <input
                type="range"
                min={3500}
                max={20000}
                step={500}
                value={recBudget}
                onChange={(e) => setRecBudget(Number(e.target.value))}
                className="w-full accent-[#C6A15B]"
              />
            </div>
            <div className="flex flex-col gap-2 text-xs text-[#3A2B24]">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recWheelchair}
                  onChange={(e) => setRecWheelchair(e.target.checked)}
                  className="accent-[#3A2B24]"
                />
                Wheelchair-accessible routes
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recRollIn}
                  onChange={(e) => setRecRollIn(e.target.checked)}
                  className="accent-[#3A2B24]"
                />
                Roll-in shower suite
              </label>
            </div>
            <button
              type="button"
              disabled={recLoading}
              onClick={() => fetchRecommendations()}
              className="h-10 px-5 rounded-lg bg-[#3A2B24] text-white text-sm font-medium hover:bg-[#4E3B31] disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
              {recLoading ? 'Matching...' : 'Find Matches'}
            </button>
          </div>

          {recError && (
            <div className="mt-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>{recError}</span>
              <button
                type="button"
                onClick={() => {
                  setRecMode('rule_based');
                  fetchRecommendations('rule_based');
                }}
                className="underline font-medium whitespace-nowrap cursor-pointer"
              >
                Use transparent Rule-Based Match
              </button>
            </div>
          )}

          {recNote && (
            <div className="mt-5 pt-5 border-t border-[#E6DECE] text-xs text-[#6E6156]">
              <span className="font-medium text-[#3A2B24]">
                {recEngine === 'gemini' ? 'AI Concierge:' : 'Rule-Based Matcher:'}
              </span>{' '}
              {recNote}
            </div>
          )}

          {recs.length > 0 && (
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {recs.map((item) => (
                <Link
                  key={item.propertyId}
                  to={`/hotels/${item.propertyId}`}
                  className="group rounded-lg overflow-hidden border border-[#E6DECE] bg-[#FAF8F3] hover:bg-white hover:shadow-sm transition-all flex flex-col"
                >
                  <div className="h-36 overflow-hidden">
                    <SafeImage
                      src={item.image}
                      alt={item.propertyName}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-[#6E6156]">
                        <span>{item.city}</span>
                        <span className="font-mono font-medium text-[#747B55] tabular-nums">
                          {item.matchScore}% match
                        </span>
                      </div>
                      <h3 className="mt-0.5 font-semibold text-sm text-[#3A2B24] leading-snug">
                        {item.propertyName}
                      </h3>
                      <p className="mt-1.5 text-xs text-[#6E6156] leading-relaxed">
                        {item.reasons[0]}
                      </p>
                      {item.accessibilityMatched.length > 0 && (
                        <p className="mt-1 text-xs text-[#8F6D2B]">
                          Accessibility: {item.accessibilityMatched.join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="pt-2 border-t border-[#E6DECE] text-xs font-mono font-medium text-[#3A2B24] tabular-nums">
                      From {formatINR(item.startingRate)} / night
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 7. Customer Testimonials (Clearly labeled as demo reviews) */}
      <section className="bg-[#F1EBDD]/60 border-t border-[#E6DECE] py-16">
        <div className="max-w-[1280px] mx-auto px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-9">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8F6D2B] mb-1">
                Guest Perspectives
              </p>
              <h2 className="font-serif-display text-3xl sm:text-4xl font-semibold text-[#3A2B24]">
                What Our Guests Say
              </h2>
            </div>
            <span className="text-xs text-[#6E6156]">Illustrative demo testimonials</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {DEMO_TESTIMONIALS.map((t) => (
              <blockquote
                key={t.name}
                className="bg-white rounded-xl border border-[#E6DECE] p-6 flex flex-col justify-between gap-5"
              >
                <div>
                  <div className="flex items-center gap-0.5 mb-3">
                    {Array.from({ length: t.rating }).map((_, idx) => (
                      <Star key={idx} className="w-4 h-4 fill-[#C6A15B] text-[#C6A15B]" />
                    ))}
                  </div>
                  <p className="text-sm text-[#4C3E35] leading-relaxed">“{t.quote}”</p>
                </div>
                <footer className="pt-3 border-t border-[#E6DECE]">
                  <div className="font-semibold text-sm text-[#3A2B24]">{t.name}</div>
                  <div className="text-xs text-[#6E6156]">{t.role}</div>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
