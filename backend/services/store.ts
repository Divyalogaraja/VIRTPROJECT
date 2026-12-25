import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import type {
  AuditLogRecord,
  CancellationPolicyRecord,
  ComplaintRecord,
  InventoryDayRecord,
  LoyaltyRulesConfig,
  ManualAdjustmentRequest,
  MemberRecord,
  PaymentRecord,
  PointsTransactionRecord,
  PricingSuggestionRecord,
  PromotionRecord,
  PropertyRecord,
  RatePlanRecord,
  RedemptionRecord,
  ReservationRecord,
  RewardItemRecord,
  RoomRecord,
  RoomTypeRecord,
  TierCode,
  TierRecord,
  UserPreferences,
  UserRecord,
  WaitlistRecord,
} from './types.ts';

// Exact generated image paths (referenced strictly as public URL strings, never imported in server TS)
const IMG = {
  hero: '/src/assets/images/hero_innreservaa_grand_1797857881071.jpg',
  urban: '/src/assets/images/hotel_urban_tower_1797857882925.jpg',
  heritage: '/src/assets/images/hotel_heritage_palace_1797857883849.jpg',
  alpine: '/src/assets/images/hotel_alpine_retreat_1797857880706.jpg',
  suite: '/src/assets/images/room_royal_suite_1797857884861.jpg',
  deluxe: '/src/assets/images/room_deluxe_king_1797857884601.jpg',
};

export function isoDate(offsetDays = 0): string {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function enumerateDates(checkIn: string, checkOut: string): string[] {
  const result: string[] = [];
  const start = new Date(`${checkIn}T12:00:00Z`);
  const end = new Date(`${checkOut}T12:00:00Z`);
  const cursor = new Date(start);
  while (cursor < end && result.length < 60) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

export function diffNights(checkIn: string, checkOut: string): number {
  const a = new Date(`${checkIn}T12:00:00Z`).getTime();
  const b = new Date(`${checkOut}T12:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function hoursUntil(dateIso: string): number {
  const target = new Date(`${dateIso}T14:00:00Z`).getTime();
  return (target - Date.now()) / 3_600_000;
}

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

export function defaultPreferences(): UserPreferences {
  return {
    roomFloor: 'any',
    bedType: 'king',
    pillowType: 'soft',
    dietaryNotes: [],
    accessibilityNeeds: {
      wheelchairAccessible: false,
      rollInShower: false,
      visualAlerts: false,
      hearingLoop: false,
      lowBedHeight: false,
      elevatorProximity: false,
    },
    preferredAmbience: 'any',
    quietRoom: false,
    specialRequests: '',
  };
}

class InnReservaaStore {
  users: UserRecord[] = [];
  properties: PropertyRecord[] = [];
  roomTypes: RoomTypeRecord[] = [];
  rooms: RoomRecord[] = [];
  cancellationPolicies: CancellationPolicyRecord[] = [];
  ratePlans: RatePlanRecord[] = [];
  inventory: InventoryDayRecord[] = [];
  tiers: TierRecord[] = [];
  members: MemberRecord[] = [];
  pointsTransactions: PointsTransactionRecord[] = [];
  rewards: RewardItemRecord[] = [];
  redemptions: RedemptionRecord[] = [];
  promotions: PromotionRecord[] = [];
  reservations: ReservationRecord[] = [];
  payments: PaymentRecord[] = [];
  complaints: ComplaintRecord[] = [];
  waitlist: WaitlistRecord[] = [];
  pricingSuggestions: PricingSuggestionRecord[] = [];
  manualAdjustments: ManualAdjustmentRequest[] = [];
  auditLogs: AuditLogRecord[] = [];
  rules: LoyaltyRulesConfig = {
    basePointsPer100Inr: 10,
    redeemableHoldHours: 24,
    inactivityExpiryMonths: 24,
    dualApprovalThreshold: 2500,
    directDiscountVsOtaPercent: 12,
  };

  // In-process async mutex to guarantee atomic inventory checks & decrements
  private bookingLock: Promise<void> = Promise.resolve();

  constructor() {
    this.seed();
  }

  async withAtomicLock<T>(fn: () => Promise<T> | T): Promise<T> {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const previous = this.bookingLock;
    this.bookingLock = previous.then(() => gate);
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private seed(): void {
    const demoPass = process.env.DEMO_SEED_PASSWORD || 'InnDemo!2026';
    const hash = bcrypt.hashSync(demoPass, 10);
    const now = new Date().toISOString();
    const year = new Date().getFullYear();

    // 1. Loyalty Tiers (Silver, Gold, Platinum)
    this.tiers = [
      {
        code: 'silver',
        name: 'Silver',
        minQualifyingNights: 0,
        pointsMultiplier: 1.0,
        perks: [
          'Member-only direct rates (save 10%)',
          'Earn 10 pts per ₹100 eligible room spend',
          'Complimentary high-speed Wi-Fi',
          'Digital express check-in',
        ],
        guaranteedRoom72h: false,
      },
      {
        code: 'gold',
        name: 'Gold',
        minQualifyingNights: 10,
        pointsMultiplier: 1.25,
        perks: [
          '1.25x bonus loyalty points multiplier',
          '2:00 PM late check-out on availability',
          'Complimentary welcome beverage & room preference priority',
          '15% savings at InnReservaa dining venues',
        ],
        guaranteedRoom72h: false,
      },
      {
        code: 'platinum',
        name: 'Platinum',
        minQualifyingNights: 25,
        pointsMultiplier: 1.5,
        perks: [
          '1.5x loyalty points multiplier on every eligible stay',
          'Guaranteed standard-room availability 72h prior (overrides stop-sell)',
          'Complimentary suite upgrade when available',
          'Daily breakfast for two & 4:00 PM late check-out',
        ],
        guaranteedRoom72h: true,
      },
    ];

    // 2. Cancellation Policies
    this.cancellationPolicies = [
      {
        id: 'pol_flex',
        code: 'FLEX_24H',
        name: 'Flexible 24-Hour',
        freeCancelHoursBefore: 24,
        penaltyType: 'first_night',
        penaltyValue: 100,
        modifiable: true,
        description: 'Free cancellation up to 24 hours before check-in. One-night penalty applies afterward.',
      },
      {
        id: 'pol_member',
        code: 'MEM_48H',
        name: 'Member Flexible',
        freeCancelHoursBefore: 48,
        penaltyType: 'percentage',
        penaltyValue: 50,
        modifiable: true,
        description: 'Free cancellation up to 48 hours before arrival. 50% of stay retained within 48 hours.',
      },
      {
        id: 'pol_nonref',
        code: 'NON_REF',
        name: 'Non-Refundable Advance',
        freeCancelHoursBefore: 0,
        penaltyType: 'full_stay',
        penaltyValue: 100,
        modifiable: false,
        description: 'Discounted advance purchase rate. Cannot be modified or refunded after confirmation.',
      },
      {
        id: 'pol_bkfst',
        code: 'BKFST_24H',
        name: 'Breakfast Flexible',
        freeCancelHoursBefore: 24,
        penaltyType: 'first_night',
        penaltyValue: 100,
        modifiable: true,
        description: 'Daily breakfast included. Free cancellation up to 24 hours prior to arrival.',
      },
    ];

    // 3. Rate Plans
    this.ratePlans = [
      {
        id: 'rp_bar',
        code: 'BAR',
        name: 'Best Available Rate',
        type: 'bar',
        discountPercent: 0,
        nightlyAddon: 0,
        memberOnly: false,
        modifiable: true,
        includesBreakfast: false,
        cancellationPolicyId: 'pol_flex',
        description: 'Our standard flexible direct rate with zero hidden booking fees.',
      },
      {
        id: 'rp_member',
        code: 'MEMBER',
        name: 'InnReservaa Member Exclusive',
        type: 'member_only',
        discountPercent: 12,
        nightlyAddon: 0,
        memberOnly: true,
        modifiable: true,
        includesBreakfast: false,
        cancellationPolicyId: 'pol_member',
        description: 'Visible and bookable exclusively by signed-in InnReservaa members.',
      },
      {
        id: 'rp_nonref',
        code: 'ADV_NONREF',
        name: 'Advance Saver (Non-Refundable)',
        type: 'non_refundable',
        discountPercent: 18,
        nightlyAddon: 0,
        memberOnly: false,
        modifiable: false,
        includesBreakfast: false,
        cancellationPolicyId: 'pol_nonref',
        description: 'Lowest direct rate when your dates are firm. Modifications and refunds are locked.',
      },
      {
        id: 'rp_bkfst',
        code: 'BED_BKFST',
        name: 'Stay & Artisan Breakfast',
        type: 'breakfast',
        discountPercent: 0,
        nightlyAddon: 1400,
        memberOnly: false,
        modifiable: true,
        includesBreakfast: true,
        cancellationPolicyId: 'pol_bkfst',
        description: 'Includes daily regional and continental buffet breakfast for two guests.',
      },
    ];

    // 4. Properties (Pan-India InnReservaa Portfolio — 16 destinations, zero duplicates)
    const rawProperties: PropertyRecord[] = [
      {
        id: 'prop_chennai',
        code: 'IR-MAA',
        name: 'InnReservaa Marina Grand',
        city: 'Chennai',
        district: 'Chennai',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '600090',
        coordinates: { lat: 13.0002, lng: 80.2667 },
        address: '14 East Coast Boulevard, Besant Nagar, Chennai 600090',
        propertyType: 'resort',
        style: 'coastal',
        locationTags: ['Besant Nagar', 'ECR', 'Marina Beach', 'Adyar', 'Coromandel'],
        starRating: 5,
        guestRating: 4.9,
        reviewCount: 642,
        description:
          'Flagship oceanfront resort framed by an infinity pool at dusk, coastal dining pavilions, and private bay-view suites steps from the Coromandel shore.',
        amenities: ['Infinity Pool', 'Ocean Spa', 'Fine Dining', 'Private Beach', 'EV Charging', 'Executive Lounge'],
        accessibilityFeatures: [
          'Wheelchair-accessible routes',
          'Roll-in shower suites',
          'Visual fire alerts',
          'Priority elevator access',
        ],
        images: [IMG.hero, IMG.suite, IMG.deluxe],
        startingRate: 9200,
        active: true,
      },
      {
        id: 'prop_bengaluru',
        code: 'IR-BLR',
        name: 'InnReservaa Skyline Tower',
        city: 'Bengaluru',
        district: 'Bengaluru Urban',
        state: 'Karnataka',
        country: 'India',
        pincode: '560001',
        coordinates: { lat: 12.9716, lng: 77.5946 },
        address: '88 Lavelle Road, Central Business District, Bengaluru 560001',
        propertyType: 'business',
        style: 'urban',
        locationTags: ['Bangalore', 'Lavelle Road', 'MG Road', 'CBD', 'Indiranagar'],
        starRating: 5,
        guestRating: 4.8,
        reviewCount: 518,
        description:
          'Architectural glass-and-marble sanctuary in the heart of Bengaluru, uniting quiet executive suites, atrium dining, and seamless business concierge services.',
        amenities: ['Rooftop Pool', 'Co-Work Club', 'Fitness Studio', 'Atrium Bar', 'Airport Transfer', 'High-Speed Wi-Fi'],
        accessibilityFeatures: [
          'Wheelchair-accessible routes',
          'Hearing loop reception',
          'Priority elevator access',
          'Tactile signage',
        ],
        images: [IMG.urban, IMG.deluxe, IMG.suite],
        startingRate: 7800,
        active: true,
      },
      {
        id: 'prop_goa',
        code: 'IR-GOI',
        name: 'InnReservaa Heritage Courtyard',
        city: 'Goa',
        district: 'North Goa',
        state: 'Goa',
        country: 'India',
        pincode: '403001',
        coordinates: { lat: 15.4989, lng: 73.8278 },
        address: '22 Fontainhas Lane, Panaji, Goa 403001',
        propertyType: 'heritage',
        style: 'heritage',
        locationTags: ['Panaji', 'Panjim', 'Fontainhas', 'Candolim', 'Konkan'],
        starRating: 5,
        guestRating: 4.9,
        reviewCount: 489,
        description:
          'Restored coastal mansion gathered around limestone arches and lotus reflecting pools, blending quiet Goan craft with modern suite comfort.',
        amenities: ['Lotus Courtyard Pool', 'Ayurveda Spa', 'Herb Garden', 'Coastal Bistro', 'Bicycle Rental', 'Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible ground suites', 'Roll-in shower suites', 'Low bed height options'],
        images: [IMG.heritage, IMG.suite, IMG.deluxe],
        startingRate: 10500,
        active: true,
      },
      {
        id: 'prop_munnar',
        code: 'IR-MNR',
        name: 'InnReservaa Misty Highlands',
        city: 'Munnar',
        district: 'Idukki',
        state: 'Kerala',
        country: 'India',
        pincode: '685613',
        coordinates: { lat: 10.0889, lng: 77.0595 },
        address: 'Devikulam Tea Ridge, Munnar, Kerala 685613',
        propertyType: 'hill_lodge',
        style: 'mountain',
        locationTags: ['Devikulam', 'Tea Estates', 'Western Ghats', 'Idukki'],
        starRating: 5,
        guestRating: 4.8,
        reviewCount: 374,
        description:
          'Timber-and-glass mountain lodge hovering above mist-veiled tea valleys, featuring heated infinity plunge pools, fireplace lounges, and sunrise trails.',
        amenities: ['Heated Plunge Pool', 'Tea Lounge', 'Fireplace Library', 'Guided Trails', 'Wellness Spa', 'Wi-Fi'],
        accessibilityFeatures: ['Priority elevator access', 'Visual alerts', 'Quiet sanctuary wings'],
        images: [IMG.alpine, IMG.deluxe, IMG.suite],
        startingRate: 8600,
        active: true,
      },
      {
        id: 'prop_mumbai',
        code: 'IR-BOM',
        name: 'InnReservaa Harbourfront Suites',
        city: 'Mumbai',
        district: 'Mumbai City',
        state: 'Maharashtra',
        country: 'India',
        pincode: '400005',
        coordinates: { lat: 18.9067, lng: 72.8147 },
        address: '5 Marine Promenade, Colaba, Mumbai 400005',
        propertyType: 'business',
        style: 'urban',
        locationTags: ['Colaba', 'Marine Drive', 'South Mumbai', 'Nariman Point', 'Bombay'],
        starRating: 5,
        guestRating: 4.7,
        reviewCount: 605,
        description:
          'Panoramic all-suite harbour residence showcasing sweeping Arabian Sea views, tailored brass-and-oak interiors, and 24-hour butler service.',
        amenities: ['Sea-View Suites', 'Butler Service', 'Champagne Terrace', 'Boardrooms', 'Fitness Studio', 'Spa'],
        accessibilityFeatures: [
          'Wheelchair-accessible routes',
          'Roll-in shower suites',
          'Hearing loop reception',
          'Visual fire alerts',
        ],
        images: [IMG.suite, IMG.urban, IMG.hero],
        startingRate: 12400,
        active: true,
      },
      {
        id: 'prop_jaipur',
        code: 'IR-JAI',
        name: 'InnReservaa Lotus Residency',
        city: 'Jaipur',
        district: 'Jaipur',
        state: 'Rajasthan',
        country: 'India',
        pincode: '302006',
        coordinates: { lat: 26.9124, lng: 75.7873 },
        address: '9 Rambagh Circle, Civil Lines, Jaipur 302006',
        propertyType: 'heritage',
        style: 'heritage',
        locationTags: ['Pink City', 'Civil Lines', 'Rambagh', 'Amer'],
        starRating: 4,
        guestRating: 4.7,
        reviewCount: 298,
        description:
          'Serene boutique residence inspired by Rajasthani symmetry, calming lavender-slate textiles, quiet courtyard breakfasts, and sunlit reading desks.',
        amenities: ['Courtyard Dining', 'Rooftop Sunset Deck', 'Pool', 'Craft Gallery', 'Airport Pickup', 'Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible routes', 'Elevator access', 'Low bed height options'],
        images: [IMG.deluxe, IMG.heritage, IMG.urban],
        startingRate: 6400,
        active: true,
      },
      {
        id: 'prop_coimbatore',
        code: 'IR-CJB',
        name: 'InnReservaa Race Course Grand',
        city: 'Coimbatore',
        district: 'Coimbatore',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '641018',
        coordinates: { lat: 11.0018, lng: 76.9629 },
        address: '42 Race Course Road, Gopalapuram, Coimbatore 641018',
        propertyType: 'business',
        style: 'urban',
        locationTags: ['Race Course', 'Kovai', 'RS Puram', 'Avinashi Road'],
        starRating: 5,
        guestRating: 4.8,
        reviewCount: 312,
        description:
          'Tree-lined business and leisure sanctuary in the heart of Coimbatore with Kongu specialty dining, fitness terrace, and serene executive rooms.',
        amenities: ['Rooftop Pool', 'Fine Dining', 'Fitness Studio', 'Boardrooms', 'EV Charging', 'High-Speed Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible routes', 'Priority elevator access', 'Roll-in shower suites'],
        images: [IMG.urban, IMG.deluxe, IMG.suite],
        startingRate: 5800,
        active: true,
      },
      {
        id: 'prop_vellore',
        code: 'IR-VLR',
        name: 'InnReservaa Fort View Residency',
        city: 'Vellore',
        district: 'Vellore',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '632004',
        coordinates: { lat: 12.9165, lng: 79.1325 },
        address: '18 Officer’s Line, near Vellore Fort, Vellore 632004',
        propertyType: 'city_hotel',
        style: 'heritage',
        locationTags: ['Katpadi', 'CMC', 'VIT', 'Vellore Fort', 'Golden Temple'],
        starRating: 4,
        guestRating: 4.6,
        reviewCount: 245,
        description:
          'Refined city hotel minutes from Vellore Fort, CMC, and Katpadi Junction, offering quiet family suites, South Indian breakfast salon, and patient-friendly accessibility.',
        amenities: ['Courtyard Restaurant', 'Airport Shuttle', 'Fitness Studio', 'Parking', 'Laundry', 'High-Speed Wi-Fi'],
        accessibilityFeatures: [
          'Wheelchair-accessible routes',
          'Roll-in shower suites',
          'Low bed height options',
          'Priority elevator access',
        ],
        images: [IMG.heritage, IMG.deluxe, IMG.urban],
        startingRate: 4600,
        active: true,
      },
      {
        id: 'prop_hosur',
        code: 'IR-HSR',
        name: 'InnReservaa Silicon Gateway',
        city: 'Hosur',
        district: 'Krishnagiri',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '635109',
        coordinates: { lat: 12.7409, lng: 77.8253 },
        address: '77 SIPCOT Ring Road, Bagalur Cross, Hosur 635109',
        propertyType: 'business',
        style: 'urban',
        locationTags: ['SIPCOT', 'Krishnagiri', 'Bagalur', 'NH44'],
        starRating: 4,
        guestRating: 4.6,
        reviewCount: 184,
        description:
          'Contemporary business hotel serving the Hosur–Bengaluru industrial corridor with acoustic workspaces, EV bays, and relaxed all-day dining.',
        amenities: ['Co-Work Club', 'EV Charging', 'All-Day Dining', 'Fitness Studio', 'Conference Hall', 'High-Speed Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible routes', 'Priority elevator access', 'Hearing loop reception'],
        images: [IMG.urban, IMG.deluxe, IMG.suite],
        startingRate: 4200,
        active: true,
      },
      {
        id: 'prop_madurai',
        code: 'IR-IXM',
        name: 'InnReservaa Pandyan Court',
        city: 'Madurai',
        district: 'Madurai',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '625020',
        coordinates: { lat: 9.9252, lng: 78.1198 },
        address: '31 Alagar Kovil Main Road, Tallakulam, Madurai 625020',
        propertyType: 'heritage',
        style: 'heritage',
        locationTags: ['Meenakshi Temple', 'Tallakulam', 'KK Nagar', 'Temple City'],
        starRating: 5,
        guestRating: 4.8,
        reviewCount: 366,
        description:
          'Gracious heritage courtyard property ten minutes from the Meenakshi Amman Temple, featuring verandas, lotus gardens, and curated heirloom dining.',
        amenities: ['Lotus Courtyard Pool', 'Heritage Dining', 'Ayurveda Spa', 'Airport Transfer', 'Garden', 'Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible ground suites', 'Roll-in shower suites', 'Visual fire alerts'],
        images: [IMG.heritage, IMG.suite, IMG.deluxe],
        startingRate: 5600,
        active: true,
      },
      {
        id: 'prop_ooty',
        code: 'IR-OOT',
        name: 'InnReservaa Nilgiri Crest',
        city: 'Ooty',
        district: 'Nilgiris',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '643001',
        coordinates: { lat: 11.4102, lng: 76.6950 },
        address: '12 Doddabetta Ridge Road, Charring Cross, Ooty 643001',
        propertyType: 'hill_lodge',
        style: 'mountain',
        locationTags: ['Udhagamandalam', 'Nilgiris', 'Coonoor', 'Doddabetta', 'Botanical Garden'],
        starRating: 5,
        guestRating: 4.9,
        reviewCount: 412,
        description:
          'Highland timber sanctuary overlooking blue eucalyptus ridges in the Nilgiris, with fireplace suites, heated indoor plunge pools, and estate tea tastings.',
        amenities: ['Heated Plunge Pool', 'Fireplace Library', 'Tea Lounge', 'Guided Trails', 'Wellness Spa', 'Wi-Fi'],
        accessibilityFeatures: ['Priority elevator access', 'Quiet sanctuary wings', 'Low bed height options'],
        images: [IMG.alpine, IMG.suite, IMG.deluxe],
        startingRate: 7900,
        active: true,
      },
      {
        id: 'prop_kodaikanal',
        code: 'IR-KDK',
        name: 'InnReservaa Lakeview Chalets',
        city: 'Kodaikanal',
        district: 'Dindigul',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '624101',
        coordinates: { lat: 10.2381, lng: 77.4892 },
        address: 'Upper Lake Promenade, Coaker’s Walk, Kodaikanal 624101',
        propertyType: 'resort',
        style: 'mountain',
        locationTags: ['Kodai', 'Dindigul', 'Coakers Walk', 'Palani Hills', 'Kodai Lake'],
        starRating: 5,
        guestRating: 4.8,
        reviewCount: 289,
        description:
          'Lakeside pinewood resort tucked above Kodaikanal Lake with mist-wrapped balconies, hearthside lounges, organic farm breakfasts, and evening bonfires.',
        amenities: ['Lake-View Suites', 'Fireplace Lounge', 'Organic Dining', 'Wellness Spa', 'Nature Walks', 'Wi-Fi'],
        accessibilityFeatures: ['Visual fire alerts', 'Priority elevator access', 'Quiet sanctuary wings'],
        images: [IMG.alpine, IMG.deluxe, IMG.suite],
        startingRate: 7400,
        active: true,
      },
      {
        id: 'prop_salem',
        code: 'IR-SLM',
        name: 'InnReservaa Yercaud Foothills',
        city: 'Salem',
        district: 'Salem',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '636004',
        coordinates: { lat: 11.6643, lng: 78.1460 },
        address: '56 Five Roads Junction, Fairlands, Salem 636004',
        propertyType: 'city_hotel',
        style: 'urban',
        locationTags: ['Fairlands', 'Yercaud', 'Five Roads', 'Shevaroy Hills'],
        starRating: 4,
        guestRating: 4.5,
        reviewCount: 162,
        description:
          'Calm modern transit and business hotel at the gateway to Yercaud hills, pairing spacious king rooms with pool terrace dining and fast highway access.',
        amenities: ['Outdoor Pool', 'Restaurant', 'Fitness Studio', 'Parking', 'Meeting Rooms', 'High-Speed Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible routes', 'Priority elevator access'],
        images: [IMG.deluxe, IMG.urban, IMG.alpine],
        startingRate: 3900,
        active: true,
      },
      {
        id: 'prop_trichy',
        code: 'IR-TRZ',
        name: 'InnReservaa Cauvery Pavilion',
        city: 'Trichy',
        district: 'Tiruchirappalli',
        state: 'Tamil Nadu',
        country: 'India',
        pincode: '620001',
        coordinates: { lat: 10.7905, lng: 78.7047 },
        address: '24 Collectors Office Road, Cantonment, Tiruchirappalli 620001',
        propertyType: 'boutique',
        style: 'heritage',
        locationTags: ['Tiruchirappalli', 'Srirangam', 'Rockfort', 'Cantonment', 'Thillai Nagar'],
        starRating: 4,
        guestRating: 4.7,
        reviewCount: 221,
        description:
          'Refined boutique stay in green Cantonment, convenient to Srirangam, Rockfort, and Trichy International Airport with serene courtyard dining.',
        amenities: ['Airport Transfer', 'Courtyard Dining', 'Pool', 'Fitness Studio', 'Parking', 'Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible routes', 'Roll-in shower suites', 'Low bed height options'],
        images: [IMG.heritage, IMG.deluxe, IMG.suite],
        startingRate: 4800,
        active: true,
      },
      {
        id: 'prop_hyderabad',
        code: 'IR-HYD',
        name: 'InnReservaa Deccan Heights',
        city: 'Hyderabad',
        district: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
        pincode: '500081',
        coordinates: { lat: 17.4401, lng: 78.3489 },
        address: '101 Jubilee Hills Crest, HITEC Road, Hyderabad 500081',
        propertyType: 'business',
        style: 'urban',
        locationTags: ['Jubilee Hills', 'Banjara Hills', 'HITEC City', 'Gachibowli', 'Secunderabad'],
        starRating: 5,
        guestRating: 4.8,
        reviewCount: 478,
        description:
          'Skyline hospitality address bridging Jubilee Hills and HITEC City, featuring rooftop infinity pools, Nizami tasting rooms, and soundproofed executive suites.',
        amenities: ['Infinity Pool', 'Fine Dining', 'Executive Lounge', 'Co-Work Club', 'EV Charging', 'Spa'],
        accessibilityFeatures: [
          'Wheelchair-accessible routes',
          'Roll-in shower suites',
          'Hearing loop reception',
          'Visual fire alerts',
        ],
        images: [IMG.urban, IMG.suite, IMG.deluxe],
        startingRate: 8400,
        active: true,
      },
      {
        id: 'prop_delhi',
        code: 'IR-DEL',
        name: 'InnReservaa Lutyens Manor',
        city: 'New Delhi',
        district: 'New Delhi',
        state: 'Delhi',
        country: 'India',
        pincode: '110003',
        coordinates: { lat: 28.6139, lng: 77.2090 },
        address: '7 Amrita Shergill Avenue, Khan Market, New Delhi 110003',
        propertyType: 'boutique',
        style: 'heritage',
        locationTags: ['Delhi', 'NCR', 'Khan Market', 'Connaught Place', 'Lutyens', 'Aerocity'],
        starRating: 5,
        guestRating: 4.9,
        reviewCount: 534,
        description:
          'Discreet luxury manor set beside tree-lined avenues near Khan Market, combining sunlit limestone suites, private library dining, and curated wellness.',
        amenities: ['Garden Courtyard', 'Wellness Spa', 'Fine Dining', 'Boardrooms', 'Airport Transfer', 'Butler Service'],
        accessibilityFeatures: [
          'Wheelchair-accessible routes',
          'Roll-in shower suites',
          'Hearing loop reception',
          'Priority elevator access',
        ],
        images: [IMG.hero, IMG.heritage, IMG.suite],
        startingRate: 11800,
        active: true,
      },
      {
        id: 'prop_kochi',
        code: 'IR-COK',
        name: 'InnReservaa Malabar Quay',
        city: 'Kochi',
        district: 'Ernakulam',
        state: 'Kerala',
        country: 'India',
        pincode: '682001',
        coordinates: { lat: 9.9658, lng: 76.2421 },
        address: '16 Princess Street, Fort Kochi, Ernakulam, Kerala 682001',
        propertyType: 'heritage',
        style: 'coastal',
        locationTags: ['Cochin', 'Fort Kochi', 'Ernakulam', 'Marine Drive', 'Backwaters'],
        starRating: 5,
        guestRating: 4.8,
        reviewCount: 341,
        description:
          'Demo heritage waterfront hotel in Fort Kochi blending Dutch-Malabar timber verandas, backwater sunset cruises, and spice-route dining.',
        amenities: ['Infinity Pool', 'Ayurveda Spa', 'Fine Dining', 'Backwater Tours', 'EV Charging', 'High-Speed Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible routes', 'Roll-in shower suites', 'Priority elevator access'],
        images: [IMG.hero, IMG.heritage, IMG.deluxe],
        startingRate: 7600,
        active: true,
      },
      {
        id: 'prop_mysore',
        code: 'IR-MYQ',
        name: 'InnReservaa Chamundi Courtyard',
        city: 'Mysore',
        district: 'Mysuru',
        state: 'Karnataka',
        country: 'India',
        pincode: '570004',
        coordinates: { lat: 12.2958, lng: 76.6394 },
        address: '29 Nazarbad Main Road, near Mysore Palace, Mysuru 570004',
        propertyType: 'heritage',
        style: 'heritage',
        locationTags: ['Mysuru', 'Chamundi Hills', 'Mysore Palace', 'Gokulam', 'Brindavan'],
        starRating: 4,
        guestRating: 4.7,
        reviewCount: 276,
        description:
          'Demo courtyard residence framed by sandalwood gardens minutes from Mysore Palace, featuring calm classic suites, silk gallery, and traditional dining.',
        amenities: ['Courtyard Pool', 'Heritage Dining', 'Wellness Spa', 'Garden', 'Parking', 'High-Speed Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible ground suites', 'Low bed height options', 'Priority elevator access'],
        images: [IMG.heritage, IMG.deluxe, IMG.suite],
        startingRate: 5400,
        active: true,
      },
      {
        id: 'prop_pondicherry',
        code: 'IR-PNY',
        name: 'InnReservaa Promenade Maison',
        city: 'Pondicherry',
        district: 'Puducherry',
        state: 'Puducherry',
        country: 'India',
        pincode: '605001',
        coordinates: { lat: 11.9341, lng: 79.8306 },
        address: '11 Rue Romain Rolland, White Town, Puducherry 605001',
        propertyType: 'boutique',
        style: 'coastal',
        locationTags: ['Puducherry', 'Pondy', 'White Town', 'Auroville', 'Promenade Beach', 'French Quarter'],
        starRating: 4,
        guestRating: 4.8,
        reviewCount: 318,
        description:
          'Demo French-quarter boutique hotel steps from Promenade Beach with sun-drenched mustard courtyards, coastal bakery mornings, and quiet suites.',
        amenities: ['Courtyard Pool', 'Bakery & Bistro', 'Bicycle Rental', 'Coastal Dining', 'Wellness Spa', 'Wi-Fi'],
        accessibilityFeatures: ['Wheelchair-accessible ground suites', 'Roll-in shower suites', 'Quiet sanctuary wings'],
        images: [IMG.deluxe, IMG.hero, IMG.heritage],
        startingRate: 6200,
        active: true,
      },
    ];

    // Deduplicate seed records by code or (name + city) and explicitly tag demo listings
    const seenCodes = new Set<string>();
    const seenNameCity = new Set<string>();
    this.properties = rawProperties
      .filter((p) => {
        const ncKey = `${p.name.toLowerCase()}::${p.city.toLowerCase()}`;
        if (seenCodes.has(p.code.toUpperCase()) || seenNameCity.has(ncKey)) return false;
        seenCodes.add(p.code.toUpperCase());
        seenNameCity.add(ncKey);
        return true;
      })
      .map((p) => ({
        ...p,
        isDemo: p.isDemo ?? true,
        dataSource: p.dataSource ?? 'demo_seed',
      }));


    // 5. Room Types (3 per property = 18 room types)
    this.roomTypes = [];
    this.rooms = [];
    for (const p of this.properties) {
      const specs = [
        {
          code: 'STD',
          name: 'Classic King Room',
          category: 'standard' as const,
          sizeSqFt: 360,
          maxGuests: 2,
          bedConfig: '1 King Bed',
          mult: 1,
          totalRooms: 6,
          isStandardRoom: true,
          img: IMG.deluxe,
          desc: 'Calm, thoughtfully proportioned retreat featuring crisp Italian linens, quiet acoustic glazing, and rainfall shower.',
          acc: ['Wheelchair-accessible option', 'Visual alerts', 'Low bed height'],
        },
        {
          code: 'DLX',
          name: 'Grand Premier Room',
          category: 'deluxe' as const,
          sizeSqFt: 480,
          maxGuests: 3,
          bedConfig: '1 King or 2 Twin Beds',
          mult: 1.32,
          totalRooms: 5,
          isStandardRoom: false,
          img: p.images[1] || IMG.deluxe,
          desc: 'Generous corner layout with dedicated walnut lounge desk, curated mini-bar, and deep soaking marble tub.',
          acc: ['Roll-in shower option', 'Priority elevator proximity', 'Hearing loop'],
        },
        {
          code: 'STE',
          name: 'InnReservaa Signature Suite',
          category: 'suite' as const,
          sizeSqFt: 820,
          maxGuests: 4,
          bedConfig: '1 King Bed + Lounge Sofa',
          mult: 1.85,
          totalRooms: 3,
          isStandardRoom: false,
          img: IMG.suite,
          desc: 'Separate living parlor, panoramic horizon windows, evening turndown service, and complimentary lounge privileges.',
          acc: ['Wheelchair-accessible routes', 'Roll-in shower suite', 'Visual alerts', 'Priority elevator proximity'],
        },
      ];

      specs.forEach((s, idx) => {
        const rtId = `rt_${p.id.replace('prop_', '')}_${s.code.toLowerCase()}`;
        this.roomTypes.push({
          id: rtId,
          propertyId: p.id,
          code: s.code,
          name: s.name,
          category: s.category,
          description: s.desc,
          sizeSqFt: s.sizeSqFt,
          maxGuests: s.maxGuests,
          bedConfig: s.bedConfig,
          baseRate: Math.round((p.startingRate * s.mult) / 100) * 100,
          totalRooms: s.totalRooms,
          amenities: ['High-Speed Wi-Fi', 'Rainfall Shower', 'Espresso Bar', 'Smart TV', ...(idx === 2 ? ['Lounge Access', 'Bathtub'] : [])],
          accessibilityFeatures: s.acc,
          images: [s.img, p.images[0]],
          isStandardRoom: s.isStandardRoom,
        });

        for (let r = 1; r <= s.totalRooms; r++) {
          const floor = idx + 2 + Math.floor((r - 1) / 3);
          this.rooms.push({
            id: `rm_${rtId}_${r}`,
            propertyId: p.id,
            roomTypeId: rtId,
            roomNumber: `${floor}0${r}`,
            floor,
            status: r === 1 && idx === 0 ? 'occupied' : 'available',
            accessibilityCompliant: r <= 2,
          });
        }
      });
    }

    // 6. 60-Day Inventory Calendar (with realistic stop-sell & MinLOS restrictions)
    for (const rt of this.roomTypes) {
      for (let dayOffset = -2; dayOffset < 60; dayOffset++) {
        const dStr = isoDate(dayOffset);
        const dayOfWeek = new Date(`${dStr}T12:00:00Z`).getUTCDay();
        const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
        // Demonstrate Platinum 72h stop-sell override on Chennai Classic King 2 days from now
        const isStopSellDemo =
          (rt.id === 'rt_chennai_std' && (dayOffset === 2 || dayOffset === 3)) ||
          (rt.id === 'rt_goa_ste' && dayOffset >= 4 && dayOffset <= 5);
        // Demonstrate sold-out room for Smart Waitlist on Goa Signature Suite dayOffset 6-7
        const isSoldOutDemo = rt.id === 'rt_goa_ste' && (dayOffset === 6 || dayOffset === 7);
        const minLosDemo = rt.id === 'rt_munnar_dlx' && isWeekend ? 2 : 1;

        const booked = isSoldOutDemo
          ? rt.totalRooms
          : Math.min(rt.totalRooms - 1, Math.max(0, Math.floor((isWeekend ? 0.65 : 0.35) * rt.totalRooms) + ((dayOffset + rt.code.length) % 2)));
        const rate = Math.round((rt.baseRate * (isWeekend ? 1.15 : 1)) / 50) * 50;

        this.inventory.push({
          id: `inv_${rt.id}_${dStr}`,
          propertyId: rt.propertyId,
          roomTypeId: rt.id,
          date: dStr,
          totalInventory: rt.totalRooms,
          bookedCount: booked,
          availableCount: isSoldOutDemo ? 0 : Math.max(0, rt.totalRooms - booked),
          rate,
          stopSell: isStopSellDemo,
          minLos: minLosDemo,
        });
      }
    }

    // 7. Users across ALL 6 roles (with bcrypt hashes)
    this.users = [
      {
        id: 'usr_guest',
        name: 'Karthik Subramanian',
        email: 'guest@innreservaa.com',
        passwordHash: hash,
        phone: '+91 98400 11220',
        role: 'guest',
        active: true,
        lastActivityAt: now,
        createdAt: isoDate(-40) + 'T09:00:00Z',
        preferences: { ...defaultPreferences(), preferredAmbience: 'urban' },
      },
      {
        id: 'usr_platinum',
        name: 'Ananya Krishnan',
        email: 'ananya@innreservaa.com',
        passwordHash: hash,
        phone: '+91 98401 44556',
        role: 'member',
        active: true,
        lastActivityAt: now,
        createdAt: isoDate(-220) + 'T09:00:00Z',
        preferences: {
          roomFloor: 'high',
          bedType: 'king',
          pillowType: 'hypoallergenic',
          dietaryNotes: ['Vegetarian', 'Gluten-free breakfast'],
          accessibilityNeeds: {
            wheelchairAccessible: false,
            rollInShower: true,
            visualAlerts: false,
            hearingLoop: false,
            lowBedHeight: false,
            elevatorProximity: true,
          },
          preferredAmbience: 'coastal',
          quietRoom: true,
          specialRequests: 'Quiet sea-facing room away from service lift, chamomile tea setup.',
        },
      },
      {
        id: 'usr_gold',
        name: 'Vikram Nair',
        email: 'member@innreservaa.com',
        passwordHash: hash,
        phone: '+91 98402 88991',
        role: 'member',
        active: true,
        lastActivityAt: now,
        createdAt: isoDate(-160) + 'T09:00:00Z',
        preferences: { ...defaultPreferences(), preferredAmbience: 'mountain', quietRoom: true },
      },
      {
        id: 'usr_staff',
        name: 'Sindhu Menon',
        email: 'sindhu.staff@innreservaa.com',
        passwordHash: hash,
        phone: '+91 98403 33445',
        role: 'staff',
        assignedPropertyId: 'prop_chennai',
        active: true,
        lastActivityAt: now,
        createdAt: isoDate(-300) + 'T09:00:00Z',
        preferences: defaultPreferences(),
      },
      {
        id: 'usr_revenue',
        name: 'Ezhil Arasi',
        email: 'ezhil.revenue@innreservaa.com',
        passwordHash: hash,
        phone: '+91 98404 55667',
        role: 'revenue_manager',
        active: true,
        lastActivityAt: now,
        createdAt: isoDate(-320) + 'T09:00:00Z',
        preferences: defaultPreferences(),
      },
      {
        id: 'usr_loyalty_admin',
        name: 'Preethi Natarajan',
        email: 'preethi.loyalty@innreservaa.com',
        passwordHash: hash,
        phone: '+91 98405 77889',
        role: 'loyalty_admin',
        active: true,
        lastActivityAt: now,
        createdAt: isoDate(-310) + 'T09:00:00Z',
        preferences: defaultPreferences(),
      },
      {
        id: 'usr_admin',
        name: 'Divya Logaraja',
        email: 'divya.admin@innreservaa.com',
        passwordHash: hash,
        phone: '+91 98406 99001',
        role: 'property_admin',
        active: true,
        lastActivityAt: now,
        createdAt: isoDate(-365) + 'T09:00:00Z',
        preferences: defaultPreferences(),
      },
    ];

    // 8. Members
    this.members = [
      {
        id: 'mem_ananya',
        userId: 'usr_platinum',
        membershipNumber: 'IR-PL-804219',
        tier: 'platinum',
        pointsBalance: 42800,
        pendingPoints: 3600,
        lifetimePoints: 96400,
        qualifyingNightsYtd: 29,
        calendarYear: year,
        lastActivityAt: now,
        enrolledAt: isoDate(-220) + 'T09:00:00Z',
      },
      {
        id: 'mem_vikram',
        userId: 'usr_gold',
        membershipNumber: 'IR-GD-519084',
        tier: 'gold',
        pointsBalance: 18450,
        pendingPoints: 1200,
        lifetimePoints: 34200,
        qualifyingNightsYtd: 14,
        calendarYear: year,
        lastActivityAt: now,
        enrolledAt: isoDate(-160) + 'T09:00:00Z',
      },
    ];

    // 9. Points Transactions Ledger
    this.pointsTransactions = [
      {
        id: 'ptx_1',
        memberId: 'mem_ananya',
        userId: 'usr_platinum',
        type: 'earn_posted',
        points: 14200,
        balanceAfter: 46800,
        status: 'available',
        redeemableAt: isoDate(-28) + 'T11:00:00Z',
        description: 'Stay completed · InnReservaa Heritage Courtyard (4 nights, Platinum 1.5x)',
        createdAt: isoDate(-29) + 'T11:00:00Z',
      },
      {
        id: 'ptx_2',
        memberId: 'mem_ananya',
        userId: 'usr_platinum',
        type: 'redeem',
        points: -4000,
        balanceAfter: 42800,
        status: 'available',
        description: 'Reward voucher · Oceanfront Spa Ritual',
        createdAt: isoDate(-14) + 'T16:20:00Z',
      },
      {
        id: 'ptx_3',
        memberId: 'mem_ananya',
        userId: 'usr_platinum',
        type: 'earn_pending',
        points: 3600,
        balanceAfter: 42800,
        status: 'pending',
        redeemableAt: isoDate(1) + 'T11:00:00Z',
        description: 'Pending post-checkout · InnReservaa Marina Grand (becomes redeemable after 24h)',
        createdAt: isoDate(0) + 'T08:00:00Z',
      },
      {
        id: 'ptx_4',
        memberId: 'mem_vikram',
        userId: 'usr_gold',
        type: 'earn_posted',
        points: 8450,
        balanceAfter: 18450,
        status: 'available',
        redeemableAt: isoDate(-20) + 'T11:00:00Z',
        description: 'Stay completed · InnReservaa Misty Highlands (3 nights, Gold 1.25x)',
        createdAt: isoDate(-21) + 'T11:00:00Z',
      },
    ];

    // 10. Reward Catalog & Promotions
    this.rewards = [
      {
        id: 'rw_free_std',
        name: '1 Free Night — Classic King Room',
        category: 'free_night',
        pointsCost: 15000,
        stock: 28,
        description: 'Complimentary standard room night at any InnReservaa city or highland hotel.',
        minTier: 'silver',
      },
      {
        id: 'rw_free_suite',
        name: '1 Free Night — Signature Suite',
        category: 'free_night',
        pointsCost: 28000,
        stock: 10,
        description: 'Redeem for an oceanfront or skyline suite night including lounge privileges.',
        minTier: 'gold',
      },
      {
        id: 'rw_dining',
        name: '₹2,500 Chef’s Table Dining Credit',
        category: 'dining',
        pointsCost: 5000,
        stock: 60,
        description: 'Valid across all InnReservaa coastal bistros, rooftop lounges, and breakfast salons.',
        minTier: 'silver',
      },
      {
        id: 'rw_spa',
        name: '90-Minute Holistic Spa Ritual',
        category: 'spa',
        pointsCost: 4000,
        stock: 34,
        description: 'Signature aromatherapy or Ayurvedic massage for one guest during your stay.',
        minTier: 'silver',
      },
      {
        id: 'rw_upgrade',
        name: 'Confirmed Suite Upgrade Certificate',
        category: 'upgrade',
        pointsCost: 7500,
        stock: 18,
        description: 'Lock in a confirmed one-category suite upgrade up to 72 hours prior to arrival.',
        minTier: 'gold',
      },
    ];

    this.promotions = [
      {
        id: 'promo_monsoon',
        code: 'DOUBLE2X',
        title: 'Double Points Weekend Escape',
        description: 'Earn 2x base loyalty points on Friday–Sunday direct stays of 2 or more nights.',
        bonusMultiplier: 2,
        minNights: 2,
        validUntil: isoDate(90),
        active: true,
      },
      {
        id: 'promo_direct12',
        code: 'DIRECT12',
        title: 'Member Direct Guarantee',
        description: 'Save 12% instantly compared to Best Available Rate when signed in to InnReservaa.',
        bonusMultiplier: 1.2,
        minNights: 1,
        validUntil: isoDate(180),
        active: true,
      },
    ];

    // 11. Sample Reservations (including Today's Arrivals & Today's Departures!)
    this.reservations = [
      {
        id: 'res_today_arr_1',
        confirmationNumber: 'IR-2026-4812',
        userId: 'usr_platinum',
        propertyId: 'prop_chennai',
        propertyName: 'InnReservaa Marina Grand',
        propertyCity: 'Chennai',
        roomTypeId: 'rt_chennai_ste',
        roomTypeName: 'InnReservaa Signature Suite',
        ratePlanId: 'rp_member',
        ratePlanName: 'InnReservaa Member Exclusive',
        ratePlanType: 'member_only',
        assignedRoomNumber: '401',
        checkIn: isoDate(0),
        checkOut: isoDate(2),
        nights: 2,
        guestsCount: 2,
        status: 'confirmed',
        channel: 'direct_web',
        isRedemptionBooking: false,
        pointsRedeemed: 0,
        platinumOverrideUsed: false,
        roomSubtotal: 29920,
        taxes: 5386,
        directSavings: 4080,
        totalAmount: 35306,
        cancellationPenalty: 0,
        refundAmount: 0,
        pendingPointsEarned: 4488,
        pointsPosted: false,
        guestName: 'Ananya Krishnan',
        guestEmail: 'ananya@innreservaa.com',
        guestPhone: '+91 98401 44556',
        specialRequests: 'Quiet sea-facing suite, roll-in shower, chamomile tea on arrival.',
        createdAt: isoDate(-6) + 'T10:15:00Z',
      },
      {
        id: 'res_today_dep_1',
        confirmationNumber: 'IR-2026-4705',
        userId: 'usr_gold',
        propertyId: 'prop_chennai',
        propertyName: 'InnReservaa Marina Grand',
        propertyCity: 'Chennai',
        roomTypeId: 'rt_chennai_dlx',
        roomTypeName: 'Grand Premier Room',
        ratePlanId: 'rp_bkfst',
        ratePlanName: 'Stay & Artisan Breakfast',
        ratePlanType: 'breakfast',
        assignedRoomNumber: '302',
        checkIn: isoDate(-2),
        checkOut: isoDate(0),
        nights: 2,
        guestsCount: 2,
        status: 'checked_in',
        channel: 'direct_mobile',
        isRedemptionBooking: false,
        pointsRedeemed: 0,
        platinumOverrideUsed: false,
        roomSubtotal: 27000,
        taxes: 4860,
        directSavings: 3240,
        totalAmount: 31860,
        cancellationPenalty: 0,
        refundAmount: 0,
        pendingPointsEarned: 3375,
        pointsPosted: false,
        guestName: 'Vikram Nair',
        guestEmail: 'member@innreservaa.com',
        guestPhone: '+91 98402 88991',
        specialRequests: 'Early invoice request for corporate travel.',
        createdAt: isoDate(-12) + 'T14:20:00Z',
        checkedInAt: isoDate(-2) + 'T15:10:00Z',
      },
      {
        id: 'res_today_arr_2',
        confirmationNumber: 'IR-2026-4839',
        userId: 'usr_guest',
        propertyId: 'prop_bengaluru',
        propertyName: 'InnReservaa Skyline Tower',
        propertyCity: 'Bengaluru',
        roomTypeId: 'rt_bengaluru_std',
        roomTypeName: 'Classic King Room',
        ratePlanId: 'rp_nonref',
        ratePlanName: 'Advance Saver (Non-Refundable)',
        ratePlanType: 'non_refundable',
        assignedRoomNumber: '203',
        checkIn: isoDate(0),
        checkOut: isoDate(3),
        nights: 3,
        guestsCount: 1,
        status: 'confirmed',
        channel: 'corporate',
        isRedemptionBooking: false,
        pointsRedeemed: 0,
        platinumOverrideUsed: false,
        roomSubtotal: 19188,
        taxes: 3454,
        directSavings: 4212,
        totalAmount: 22642,
        cancellationPenalty: 0,
        refundAmount: 0,
        pendingPointsEarned: 0,
        pointsPosted: false,
        guestName: 'Karthik Subramanian',
        guestEmail: 'guest@innreservaa.com',
        guestPhone: '+91 98400 11220',
        specialRequests: 'High-speed ethernet cable for evening call.',
        createdAt: isoDate(-9) + 'T11:40:00Z',
      },
      {
        id: 'res_past_1',
        confirmationNumber: 'IR-2026-4290',
        userId: 'usr_platinum',
        propertyId: 'prop_goa',
        propertyName: 'InnReservaa Heritage Courtyard',
        propertyCity: 'Goa',
        roomTypeId: 'rt_goa_ste',
        roomTypeName: 'InnReservaa Signature Suite',
        ratePlanId: 'rp_member',
        ratePlanName: 'InnReservaa Member Exclusive',
        ratePlanType: 'member_only',
        assignedRoomNumber: '402',
        checkIn: isoDate(-33),
        checkOut: isoDate(-29),
        nights: 4,
        guestsCount: 2,
        status: 'checked_out',
        channel: 'direct_web',
        isRedemptionBooking: false,
        pointsRedeemed: 0,
        platinumOverrideUsed: false,
        roomSubtotal: 68288,
        taxes: 12292,
        directSavings: 9312,
        totalAmount: 80580,
        cancellationPenalty: 0,
        refundAmount: 0,
        pendingPointsEarned: 14200,
        pointsPosted: true,
        guestName: 'Ananya Krishnan',
        guestEmail: 'ananya@innreservaa.com',
        guestPhone: '+91 98401 44556',
        specialRequests: '',
        createdAt: isoDate(-48) + 'T10:00:00Z',
        checkedInAt: isoDate(-33) + 'T14:00:00Z',
        checkedOutAt: isoDate(-29) + 'T11:00:00Z',
      },
      {
        id: 'res_past_2',
        confirmationNumber: 'IR-2026-4411',
        userId: 'usr_gold',
        propertyId: 'prop_munnar',
        propertyName: 'InnReservaa Misty Highlands',
        propertyCity: 'Munnar',
        roomTypeId: 'rt_munnar_dlx',
        roomTypeName: 'Grand Premier Room',
        ratePlanId: 'rp_bar',
        ratePlanName: 'Best Available Rate',
        ratePlanType: 'bar',
        assignedRoomNumber: '301',
        checkIn: isoDate(-24),
        checkOut: isoDate(-21),
        nights: 3,
        guestsCount: 2,
        status: 'checked_out',
        channel: 'ota_referral',
        isRedemptionBooking: false,
        pointsRedeemed: 0,
        platinumOverrideUsed: false,
        roomSubtotal: 34200,
        taxes: 6156,
        directSavings: 0,
        totalAmount: 40356,
        cancellationPenalty: 0,
        refundAmount: 0,
        pendingPointsEarned: 8450,
        pointsPosted: true,
        guestName: 'Vikram Nair',
        guestEmail: 'member@innreservaa.com',
        guestPhone: '+91 98402 88991',
        specialRequests: '',
        createdAt: isoDate(-35) + 'T09:10:00Z',
        checkedInAt: isoDate(-24) + 'T14:30:00Z',
        checkedOutAt: isoDate(-21) + 'T11:00:00Z',
      },
      {
        id: 'res_past_3',
        confirmationNumber: 'IR-2026-4599',
        userId: 'usr_platinum',
        propertyId: 'prop_mumbai',
        propertyName: 'InnReservaa Harbourfront Suites',
        propertyCity: 'Mumbai',
        roomTypeId: 'rt_mumbai_dlx',
        roomTypeName: 'Grand Premier Room',
        ratePlanId: 'rp_member',
        ratePlanName: 'InnReservaa Member Exclusive',
        ratePlanType: 'member_only',
        assignedRoomNumber: '304',
        checkIn: isoDate(-15),
        checkOut: isoDate(-12),
        nights: 3,
        guestsCount: 2,
        status: 'checked_out',
        channel: 'direct_web',
        isRedemptionBooking: false,
        pointsRedeemed: 0,
        platinumOverrideUsed: false,
        roomSubtotal: 43200,
        taxes: 7776,
        directSavings: 5890,
        totalAmount: 50976,
        cancellationPenalty: 0,
        refundAmount: 0,
        pendingPointsEarned: 6480,
        pointsPosted: true,
        guestName: 'Ananya Krishnan',
        guestEmail: 'ananya@innreservaa.com',
        guestPhone: '+91 98401 44556',
        specialRequests: '',
        createdAt: isoDate(-28) + 'T16:40:00Z',
        checkedInAt: isoDate(-15) + 'T14:15:00Z',
        checkedOutAt: isoDate(-12) + 'T11:10:00Z',
      },
    ];

    this.payments = this.reservations.map((r, i) => ({
      id: `pay_${i + 1}`,
      reservationId: r.id,
      userId: r.userId,
      amount: r.totalAmount,
      currency: 'INR',
      method: i % 2 === 0 ? 'card' : 'upi',
      status: 'captured',
      transactionRef: `TXN-IR-${202610 + i}`,
      cardLast4: i % 2 === 0 ? '4242' : '',
      createdAt: r.createdAt,
    }));

    // 12. Guest Care Complaints
    this.complaints = [
      {
        id: 'cmp_1',
        reservationId: 'res_today_dep_1',
        confirmationNumber: 'IR-2026-4705',
        propertyId: 'prop_chennai',
        propertyName: 'InnReservaa Marina Grand',
        guestName: 'Vikram Nair',
        guestUserId: 'usr_gold',
        category: 'Housekeeping Delay',
        severity: 'medium',
        description: 'Evening turndown service arrived 45 minutes past requested window on night one.',
        status: 'in_progress',
        compensationPoints: 0,
        compensationVoucher: '',
        resolutionNotes: 'Duty manager apologized personally; pending voucher sign-off.',
        assignedTo: 'Sindhu Menon',
        createdAt: isoDate(-1) + 'T19:30:00Z',
      },
      {
        id: 'cmp_2',
        reservationId: 'res_past_1',
        confirmationNumber: 'IR-2026-4290',
        propertyId: 'prop_goa',
        propertyName: 'InnReservaa Heritage Courtyard',
        guestName: 'Ananya Krishnan',
        guestUserId: 'usr_platinum',
        category: 'AC Calibration',
        severity: 'low',
        description: 'Bedroom thermostat ran slightly warm on check-in evening.',
        status: 'resolved',
        compensationPoints: 1000,
        compensationVoucher: 'IR-CARE-8821',
        resolutionNotes: 'Engineering replaced sensor within 20 minutes; 1,000 service recovery points credited.',
        assignedTo: 'Sindhu Menon',
        createdAt: isoDate(-32) + 'T21:15:00Z',
        resolvedAt: isoDate(-31) + 'T10:00:00Z',
      },
    ];

    // 13. Demand-Based Pricing Suggestions (Revenue Manager Approval Queue)
    this.pricingSuggestions = [
      {
        id: 'ps_1',
        propertyId: 'prop_chennai',
        propertyName: 'InnReservaa Marina Grand',
        roomTypeId: 'rt_chennai_dlx',
        roomTypeName: 'Grand Premier Room',
        dateRange: `${isoDate(5)} to ${isoDate(8)}`,
        currentRate: 12100,
        suggestedRate: 13900,
        occupancyForecast: 88,
        rationale: 'Projected weekend demand surge across coastal suites (+18% search velocity vs. 30-day average).',
        status: 'pending',
        createdAt: now,
      },
      {
        id: 'ps_2',
        propertyId: 'prop_jaipur',
        propertyName: 'InnReservaa Lotus Residency',
        roomTypeId: 'rt_jaipur_std',
        roomTypeName: 'Classic King Room',
        dateRange: `${isoDate(10)} to ${isoDate(14)}`,
        currentRate: 6400,
        suggestedRate: 5850,
        occupancyForecast: 42,
        rationale: 'Mid-week pace lags target by 14 pts; modest adjustment protects occupancy without discounting suites.',
        status: 'pending',
        createdAt: now,
      },
      {
        id: 'ps_3',
        propertyId: 'prop_mumbai',
        propertyName: 'InnReservaa Harbourfront Suites',
        roomTypeId: 'rt_mumbai_ste',
        roomTypeName: 'InnReservaa Signature Suite',
        dateRange: `${isoDate(7)} to ${isoDate(9)}`,
        currentRate: 22900,
        suggestedRate: 25600,
        occupancyForecast: 92,
        rationale: 'Regional summit compression leaves only 1 unsold suite; lift BAR to maximize ADR.',
        status: 'pending',
        createdAt: now,
      },
    ];

    // 14. Dual-Admin Manual Point Adjustment Queue
    this.manualAdjustments = [
      {
        id: 'adj_1',
        memberId: 'mem_ananya',
        memberName: 'Ananya Krishnan',
        membershipNumber: 'IR-PL-804219',
        points: 3500,
        reason: 'Missing partner dining credit reconciliation from Marina Grand gala.',
        requestedByUserId: 'usr_loyalty_admin',
        requestedByName: 'Preethi Natarajan',
        status: 'pending_second_approval',
        createdAt: isoDate(-1) + 'T14:00:00Z',
      },
    ];

    // 15. Audit Log
    this.auditLogs = [
      {
        id: 'aud_1',
        actorUserId: 'usr_admin',
        actorName: 'Divya Logaraja',
        actorRole: 'property_admin',
        action: 'SYSTEM_SEED',
        entityType: 'Platform',
        entityId: 'innreservaa',
        details: 'Initialized 6 InnReservaa properties, 18 room types, 4 rate plans, and 60-day inventory ledger.',
        createdAt: isoDate(-2) + 'T08:00:00Z',
      },
      {
        id: 'aud_2',
        actorUserId: 'usr_loyalty_admin',
        actorName: 'Preethi Natarajan',
        actorRole: 'loyalty_admin',
        action: 'ADJUSTMENT_REQUESTED',
        entityType: 'ManualAdjustment',
        entityId: 'adj_1',
        details: 'Requested +3,500 pts for IR-PL-804219 (above 2,500 threshold; awaiting second administrator approval).',
        createdAt: isoDate(-1) + 'T14:00:00Z',
      },
    ];
  }

  getMemberByUserId(userId: string): MemberRecord | undefined {
    return this.members.find((m) => m.userId === userId);
  }

  getTier(code: TierCode): TierRecord {
    return this.tiers.find((t) => t.code === code) || this.tiers[0];
  }

  evaluateTierUpgrade(member: MemberRecord): TierCode {
    if (member.qualifyingNightsYtd >= 25) member.tier = 'platinum';
    else if (member.qualifyingNightsYtd >= 10) member.tier = 'gold';
    else member.tier = 'silver';
    return member.tier;
  }

  ensureMemberForUser(user: UserRecord): MemberRecord {
    let mem = this.getMemberByUserId(user.id);
    if (!mem) {
      const rand = Math.floor(100000 + Math.random() * 899999);
      mem = {
        id: makeId('mem'),
        userId: user.id,
        membershipNumber: `IR-SV-${rand}`,
        tier: 'silver',
        pointsBalance: 0,
        pendingPoints: 0,
        lifetimePoints: 0,
        qualifyingNightsYtd: 0,
        calendarYear: new Date().getFullYear(),
        lastActivityAt: new Date().toISOString(),
        enrolledAt: new Date().toISOString(),
      };
      this.members.push(mem);
    }
    return mem;
  }

  recordAudit(actor: { userId: string; name: string; role: string }, action: string, entityType: string, entityId: string, details: string): void {
    this.auditLogs.unshift({
      id: makeId('aud'),
      actorUserId: actor.userId,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      entityType,
      entityId,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.auditLogs.length > 200) this.auditLogs.pop();
  }

  calculateCancellationPenalty(reservation: ReservationRecord): {
    canCancel: boolean;
    canModify: boolean;
    penalty: number;
    refund: number;
    policySummary: string;
  } {
    if (reservation.status === 'cancelled' || reservation.status === 'checked_out') {
      return {
        canCancel: false,
        canModify: false,
        penalty: 0,
        refund: 0,
        policySummary: `Reservation is already ${reservation.status.replace('_', ' ')}.`,
      };
    }

    const plan = this.ratePlans.find((rp) => rp.id === reservation.ratePlanId);
    const policy = this.cancellationPolicies.find((cp) => cp.id === plan?.cancellationPolicyId);
    if (!policy) {
      return { canCancel: true, canModify: true, penalty: 0, refund: reservation.totalAmount, policySummary: 'Standard flexible cancellation.' };
    }

    if (reservation.isRedemptionBooking) {
      const hrs = hoursUntil(reservation.checkIn);
      return {
        canCancel: hrs > 0,
        canModify: false,
        penalty: 0,
        refund: 0,
        policySummary: 'Award night redemption: points returned if cancelled before arrival day.',
      };
    }

    const hrs = hoursUntil(reservation.checkIn);
    if (policy.penaltyType === 'full_stay') {
      return {
        canCancel: true,
        canModify: false,
        penalty: reservation.totalAmount,
        refund: 0,
        policySummary: policy.description,
      };
    }

    if (hrs >= policy.freeCancelHoursBefore) {
      return {
        canCancel: true,
        canModify: policy.modifiable,
        penalty: 0,
        refund: reservation.totalAmount,
        policySummary: `Eligible for free cancellation (${policy.freeCancelHoursBefore}h policy).`,
      };
    }

    const firstNightEstimate = Math.round(reservation.totalAmount / Math.max(1, reservation.nights));
    const penalty =
      policy.penaltyType === 'first_night'
        ? firstNightEstimate
        : Math.round((reservation.totalAmount * policy.penaltyValue) / 100);

    return {
      canCancel: true,
      canModify: policy.modifiable,
      penalty,
      refund: Math.max(0, reservation.totalAmount - penalty),
      policySummary: `Within ${policy.freeCancelHoursBefore}h cancellation window. Penalty: ₹${penalty.toLocaleString('en-IN')}.`,
    };
  }

  publicUser(u: UserRecord) {
    const member = this.getMemberByUserId(u.id);
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      assignedPropertyId: u.assignedPropertyId,
      active: u.active,
      createdAt: u.createdAt,
      preferences: u.preferences,
      member: member
        ? {
            membershipNumber: member.membershipNumber,
            tier: member.tier,
            pointsBalance: member.pointsBalance,
            pendingPoints: member.pendingPoints,
            qualifyingNightsYtd: member.qualifyingNightsYtd,
            calendarYear: member.calendarYear,
            pointsMultiplier: this.getTier(member.tier).pointsMultiplier,
          }
        : null,
    };
  }
}

export const store = new InnReservaaStore();
