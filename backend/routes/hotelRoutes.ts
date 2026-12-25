import crypto from 'crypto';
import { Router } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { optionalAuth, requireAuth, requireRole, type AuthedRequest } from '../middleware/auth.ts';
import { diffNights, enumerateDates, hoursUntil, isoDate, makeId, store } from '../services/store.ts';
import type { PropertyRecord, PropertyType } from '../services/types.ts';

const router = Router();

const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `property_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPEG, PNG, and WebP images are permitted.'));
  },
});

const ALLOWED_PROPERTY_TYPES: PropertyType[] = [
  'resort',
  'business',
  'heritage',
  'boutique',
  'hill_lodge',
  'city_hotel',
];

function matchesLocation(p: PropertyRecord, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const tokens = q.split(/[\s,]+/).filter(Boolean);
  const haystack = [
    p.name,
    p.city,
    p.district,
    p.state,
    p.country,
    p.pincode,
    p.address,
    p.description,
    p.propertyType.replace('_', ' '),
    ...p.locationTags,
  ]
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

function buildLocationSuggestions(rawQuery: string) {
  const q = rawQuery.trim().toLowerCase();
  const active = store.properties.filter((p) => p.active);

  const cityMap = new Map<string, { city: string; district: string; state: string; count: number }>();
  const districtMap = new Map<string, { district: string; state: string; count: number }>();
  const stateMap = new Map<string, { state: string; count: number }>();

  for (const p of active) {
    const cityKey = `${p.city.toLowerCase()}|${p.state.toLowerCase()}`;
    const cEntry = cityMap.get(cityKey) || { city: p.city, district: p.district, state: p.state, count: 0 };
    cEntry.count += 1;
    cityMap.set(cityKey, cEntry);

    if (p.district && p.district.toLowerCase() !== p.city.toLowerCase()) {
      const distKey = `${p.district.toLowerCase()}|${p.state.toLowerCase()}`;
      const dEntry = districtMap.get(distKey) || { district: p.district, state: p.state, count: 0 };
      dEntry.count += 1;
      districtMap.set(distKey, dEntry);
    }

    const stKey = p.state.toLowerCase();
    const sEntry = stateMap.get(stKey) || { state: p.state, count: 0 };
    sEntry.count += 1;
    stateMap.set(stKey, sEntry);
  }

  type Suggestion = {
    label: string;
    sublabel: string;
    type: 'city' | 'district' | 'state' | 'property';
    query: string;
    propertyCount: number;
  };

  const results: Suggestion[] = [];

  for (const c of cityMap.values()) {
    const searchBlob = `${c.city} ${c.district} ${c.state}`.toLowerCase();
    if (!q || searchBlob.includes(q)) {
      results.push({
        label: c.city,
        sublabel: c.district && c.district !== c.city ? `${c.district} district, ${c.state}` : c.state,
        type: 'city',
        query: c.city,
        propertyCount: c.count,
      });
    }
  }

  for (const d of districtMap.values()) {
    if (!q || `${d.district} ${d.state}`.toLowerCase().includes(q)) {
      results.push({
        label: d.district,
        sublabel: `District, ${d.state}`,
        type: 'district',
        query: d.district,
        propertyCount: d.count,
      });
    }
  }

  for (const s of stateMap.values()) {
    if (!q || s.state.toLowerCase().includes(q)) {
      results.push({
        label: s.state,
        sublabel: `State / UT`,
        type: 'state',
        query: s.state,
        propertyCount: s.count,
      });
    }
  }

  if (q) {
    for (const p of active) {
      if (
        p.name.toLowerCase().includes(q) ||
        p.pincode.toLowerCase().includes(q) ||
        p.locationTags.some((t) => t.toLowerCase().includes(q))
      ) {
        results.push({
          label: p.name,
          sublabel: `${p.city}, ${p.state}`,
          type: 'property',
          query: p.city,
          propertyCount: 1,
        });
      }
    }
  }

  // Prioritize exact prefix matches, then cities before districts/states
  const typeWeight = { city: 0, district: 1, state: 2, property: 3 };
  return results
    .sort((a, b) => {
      if (q) {
        const aPrefix = a.label.toLowerCase().startsWith(q) ? 0 : 1;
        const bPrefix = b.label.toLowerCase().startsWith(q) ? 0 : 1;
        if (aPrefix !== bPrefix) return aPrefix - bPrefix;
      }
      return typeWeight[a.type] - typeWeight[b.type] || b.propertyCount - a.propertyCount || a.label.localeCompare(b.label);
    })
    .slice(0, 10);
}

// Dynamic destination autocomplete endpoint powered strictly by active database properties
router.get('/locations', (req, res) => {
  const q = String(req.query.q || '');
  const suggestions = buildLocationSuggestions(q);
  const totalProperties = store.properties.filter((p) => p.active).length;
  const totalCities = new Set(store.properties.filter((p) => p.active).map((p) => p.city.toLowerCase())).size;
  const totalStates = new Set(store.properties.filter((p) => p.active).map((p) => p.state.toLowerCase())).size;

  res.json({
    suggestions,
    coverage: { totalProperties, totalCities, totalStates },
  });
});

// Dynamic all-location search with real inventory, guest capacity, and booking restrictions
router.get('/properties', optionalAuth, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim();
  const style = String(req.query.style || '').trim().toLowerCase();
  const propertyType = String(req.query.propertyType || '').trim().toLowerCase();
  const minRating = Number(req.query.minRating || 0);
  const maxPrice = Number(req.query.maxPrice || 0);
  const amenity = String(req.query.amenity || '').trim().toLowerCase();
  const accessibility = String(req.query.accessibility || '').trim().toLowerCase();
  const roomCategory = String(req.query.roomCategory || '').trim().toLowerCase();
  const sortBy = String(req.query.sort || 'popular').trim().toLowerCase();
  const guests = Math.max(1, Number(req.query.guests || 1));
  const roomsRequested = Math.min(5, Math.max(1, Number(req.query.rooms || 1)));
  const checkIn = req.query.checkIn ? String(req.query.checkIn) : '';
  const checkOut = req.query.checkOut ? String(req.query.checkOut) : '';
  const onlyAvailable = req.query.onlyAvailable !== 'false';

  const hasDates = /^\d{4}-\d{2}-\d{2}$/.test(checkIn) && /^\d{4}-\d{2}-\d{2}$/.test(checkOut);
  const nights = hasDates ? diffNights(checkIn, checkOut) : 0;
  const dates = hasDates && nights > 0 ? enumerateDates(checkIn, checkOut) : [];

  if (hasDates && nights <= 0) {
    res.status(400).json({ error: 'Check-out date must be after check-in date.' });
    return;
  }

  const caller = req.user ? store.users.find((u) => u.id === req.user!.userId) : undefined;
  const member = caller ? store.getMemberByUserId(caller.id) : undefined;
  const isMember = Boolean(caller && caller.role !== 'guest');
  const isPlatinum = member?.tier === 'platinum';
  const within72h = hasDates && hoursUntil(checkIn) <= 72 && hoursUntil(checkIn) >= -24;

  const matched = store.properties.filter((p) => {
    if (!p.active) return false;
    if (q && !matchesLocation(p, q)) return false;
    if (style && style !== 'all' && p.style !== style) return false;
    if (propertyType && propertyType !== 'all' && p.propertyType !== propertyType) return false;
    if (minRating > 0 && p.guestRating < minRating) return false;
    if (amenity && !p.amenities.some((a) => a.toLowerCase().includes(amenity))) return false;
    if (accessibility && !p.accessibilityFeatures.some((f) => f.toLowerCase().includes(accessibility))) return false;
    return true;
  });

  const evaluated = matched.map((p) => {
    const allPropRooms = store.roomTypes.filter((rt) => rt.propertyId === p.id);
    const categoryFilteredRooms =
      roomCategory && roomCategory !== 'all'
        ? allPropRooms.filter((rt) => rt.category === roomCategory)
        : allPropRooms;
    const capacityRooms = categoryFilteredRooms.filter((rt) => rt.maxGuests * roomsRequested >= guests);
    let availableRoomTypesCount = 0;
    let totalAvailableRooms = 0;
    let hasStopSell = false;
    let hasMinLosBlock = false;
    let minLosRequired = 1;
    let platinumOverrideAvailable = false;
    let lowestNightlyRate = p.startingRate;
    let bestBookableRoomTypeId = capacityRooms[0]?.id || allPropRooms[0]?.id || '';
    let bestRoomRate = Number.POSITIVE_INFINITY;

    if (dates.length > 0) {
      for (const rt of capacityRooms) {
        const invSlice = dates
          .map((d) => store.inventory.find((i) => i.roomTypeId === rt.id && i.date === d))
          .filter((x): x is NonNullable<typeof x> => Boolean(x));

        if (invSlice.length !== dates.length) continue;

        const minAvail = Math.min(...invSlice.map((i) => i.availableCount));
        const rtStopSell = invSlice.some((i) => i.stopSell);
        const rtMinLos = Math.max(...invSlice.map((i) => i.minLos));
        const avgNightly = Math.round(invSlice.reduce((s, i) => s + i.rate, 0) / invSlice.length);

        const platCanOverride = isPlatinum && rt.isStandardRoom && within72h && rtStopSell;
        if (rtStopSell) hasStopSell = true;
        if (nights < rtMinLos) {
          hasMinLosBlock = true;
          minLosRequired = Math.max(minLosRequired, rtMinLos);
        }

        const rtBookable =
          (minAvail >= roomsRequested && !rtStopSell && nights >= rtMinLos) ||
          (platCanOverride && nights >= rtMinLos);
        if (rtBookable) {
          availableRoomTypesCount += 1;
          totalAvailableRooms += Math.max(roomsRequested, minAvail);
          if (platCanOverride) platinumOverrideAvailable = true;
          if (avgNightly < bestRoomRate) {
            bestRoomRate = avgNightly;
            bestBookableRoomTypeId = rt.id;
          }
        }
      }
      lowestNightlyRate = Number.isFinite(bestRoomRate) ? bestRoomRate : p.startingRate;
    } else {
      availableRoomTypesCount = capacityRooms.length;
      totalAvailableRooms = capacityRooms.reduce((sum, rt) => sum + rt.totalRooms, 0);
      if (capacityRooms.length > 0) {
        const cheapest = capacityRooms.reduce((min, rt) => (rt.baseRate < min.baseRate ? rt : min), capacityRooms[0]);
        lowestNightlyRate = cheapest.baseRate;
        bestBookableRoomTypeId = cheapest.id;
      } else {
        lowestNightlyRate = p.startingRate;
      }
    }

    const isAvailableForDates = capacityRooms.length > 0 && availableRoomTypesCount > 0;
    const effectiveRate = isMember ? Math.round(lowestNightlyRate * 0.88) : lowestNightlyRate;
    const defaultRatePlan =
      (isMember && store.ratePlans.find((rp) => rp.type === 'member_only')) ||
      store.ratePlans.find((rp) => rp.type === 'bar') ||
      store.ratePlans[0];

    let availabilityNote = `${totalAvailableRooms} ${totalAvailableRooms === 1 ? 'room' : 'rooms'} available`;
    if (categoryFilteredRooms.length === 0) {
      availabilityNote = `No ${roomCategory} rooms at this property`;
    } else if (capacityRooms.length === 0) {
      availabilityNote = `Fits fewer than ${guests} guests in ${roomsRequested} ${roomsRequested === 1 ? 'room' : 'rooms'}`;
    } else if (!isAvailableForDates) {
      if (hasMinLosBlock) availabilityNote = `Minimum ${minLosRequired}-night stay required`;
      else if (hasStopSell) availabilityNote = 'Stop-sell restriction on selected dates';
      else if (roomsRequested > 1) availabilityNote = `Fewer than ${roomsRequested} rooms left for selected dates`;
      else availabilityNote = 'Sold out for selected dates';
    } else if (platinumOverrideAvailable) {
      availabilityNote = 'Platinum 72h guaranteed room available';
    }

    return {
      ...p,
      isDemo: p.isDemo ?? true,
      dataSource: p.dataSource ?? 'demo_seed',
      startingRate: lowestNightlyRate,
      memberStartingRate: isMember ? effectiveRate : null,
      roomTypesCount: allPropRooms.length,
      roomCategories: Array.from(new Set(allPropRooms.map((rt) => rt.category))),
      roomTypesSummary: allPropRooms.map((rt) => ({
        id: rt.id,
        name: rt.name,
        category: rt.category,
        maxGuests: rt.maxGuests,
        baseRate: rt.baseRate,
      })),
      defaultRoomTypeId: bestBookableRoomTypeId,
      defaultRatePlanId: defaultRatePlan?.id || 'rp_bar',
      availableRoomTypesCount,
      totalAvailableRooms: isAvailableForDates ? totalAvailableRooms : 0,
      isAvailableForDates,
      hasStopSell,
      platinumOverrideAvailable,
      availabilityNote,
      effectiveRate,
    };
  });

  // Apply price filter on real effective rate (for requested dates & member status)
  const priceFiltered = evaluated.filter((p) => (maxPrice > 0 ? p.effectiveRate <= maxPrice : true));

  // Apply requested sort order
  const sortFn = (a: (typeof priceFiltered)[number], b: (typeof priceFiltered)[number]) => {
    if (sortBy === 'price_asc') return a.effectiveRate - b.effectiveRate || b.guestRating - a.guestRating;
    if (sortBy === 'price_desc') return b.effectiveRate - a.effectiveRate || b.guestRating - a.guestRating;
    if (sortBy === 'rating_desc') return b.guestRating - a.guestRating || b.reviewCount - a.reviewCount;
    return b.reviewCount - a.reviewCount || b.guestRating - a.guestRating;
  };

  const availableProperties = priceFiltered.filter((p) => p.isAvailableForDates).sort(sortFn);
  const unavailableProperties = priceFiltered.filter((p) => !p.isAvailableForDates).sort(sortFn);

  // If filtering by roomCategory and property had zero rooms of that category, don't clutter unavailable list
  const relevantUnavailable =
    roomCategory && roomCategory !== 'all'
      ? unavailableProperties.filter((p) => p.roomCategories.includes(roomCategory as any))
      : unavailableProperties;

  const visibleProperties = hasDates && onlyAvailable ? availableProperties : [...priceFiltered].sort(sortFn);

  // Dynamic suggestions if searched destination has no matching properties
  const alternativeDestinations =
    visibleProperties.length === 0 && relevantUnavailable.length === 0
      ? buildLocationSuggestions('').slice(0, 8)
      : [];

  res.json({
    properties: visibleProperties,
    unavailableProperties: hasDates && onlyAvailable ? relevantUnavailable : [],
    alternativeDestinations,
    query: q,
    checkIn: hasDates ? checkIn : null,
    checkOut: hasDates ? checkOut : null,
    nights,
    guests,
    rooms: roomsRequested,
    sort: sortBy,
    isMember,
    totalMatchedLocations: matched.length,
    totalAvailableCount: availableProperties.length,
    hasDemoListings: visibleProperties.some((p) => p.isDemo),
  });
});

router.get('/properties/:id', optionalAuth, (req: AuthedRequest, res) => {
  const property = store.properties.find((p) => p.id === req.params.id);
  if (!property) {
    res.status(404).json({ error: 'Property not found.' });
    return;
  }

  const checkIn = String(req.query.checkIn || isoDate(2));
  const checkOut = String(req.query.checkOut || isoDate(4));
  const roomsRequested = Math.min(5, Math.max(1, Number(req.query.rooms || 1)));
  const nights = Math.max(1, diffNights(checkIn, checkOut));
  const dates = enumerateDates(checkIn, checkOut);

  const caller = req.user ? store.users.find((u) => u.id === req.user!.userId) : undefined;
  const member = caller ? store.getMemberByUserId(caller.id) : undefined;
  const isMember = Boolean(caller && caller.role !== 'guest');
  const isPlatinum = member?.tier === 'platinum';
  const within72h = hoursUntil(checkIn) <= 72 && hoursUntil(checkIn) >= -24;

  const roomTypes = store.roomTypes
    .filter((rt) => rt.propertyId === property.id)
    .map((rt) => {
      const invSlice = dates
        .map((d) => store.inventory.find((i) => i.roomTypeId === rt.id && i.date === d))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const minAvailable = invSlice.length > 0 ? Math.min(...invSlice.map((i) => i.availableCount)) : 0;
      const anyStopSell = invSlice.some((i) => i.stopSell);
      const maxMinLos = invSlice.length > 0 ? Math.max(...invSlice.map((i) => i.minLos)) : 1;
      const avgNightly =
        invSlice.length > 0
          ? Math.round(invSlice.reduce((sum, i) => sum + i.rate, 0) / invSlice.length)
          : rt.baseRate;

      const platinumGuaranteeAvailable = isPlatinum && rt.isStandardRoom && within72h && anyStopSell;
      const bookable =
        (minAvailable >= roomsRequested && !anyStopSell && nights >= maxMinLos) ||
        (platinumGuaranteeAvailable && nights >= maxMinLos);

      const ratePlans = store.ratePlans.map((rp) => {
        const policy = store.cancellationPolicies.find((cp) => cp.id === rp.cancellationPolicyId);
        const lockedForGuest = rp.memberOnly && !isMember;
        const rawNightly = Math.round(avgNightly * (1 - rp.discountPercent / 100) + rp.nightlyAddon);
        return {
          ...rp,
          lockedForGuest,
          nightlyRate: lockedForGuest ? null : rawNightly,
          staySubtotal: lockedForGuest ? null : rawNightly * nights * roomsRequested,
          cancellationPolicy: policy,
        };
      });

      const calendar = store.inventory
        .filter((i) => i.roomTypeId === rt.id && i.date >= isoDate(0) && i.date <= isoDate(20))
        .sort((a, b) => a.date.localeCompare(b.date));

      return {
        ...rt,
        nights,
        roomsRequested,
        avgNightly,
        minAvailable,
        anyStopSell,
        maxMinLos,
        platinumGuaranteeAvailable,
        bookable,
        ratePlans,
        calendar,
      };
    });

  res.json({
    property: {
      ...property,
      isDemo: property.isDemo ?? true,
      dataSource: property.dataSource ?? 'demo_seed',
    },
    checkIn,
    checkOut,
    nights,
    rooms: roomsRequested,
    isMember,
    isPlatinum,
    roomTypes,
  });
});

router.get('/rate-plans', optionalAuth, (req: AuthedRequest, res) => {
  const isMember = Boolean(req.user && req.user.role !== 'guest');
  res.json({
    ratePlans: store.ratePlans.map((rp) => ({
      ...rp,
      lockedForGuest: rp.memberOnly && !isMember,
      cancellationPolicy: store.cancellationPolicies.find((cp) => cp.id === rp.cancellationPolicyId),
    })),
    isMember,
  });
});

// Create property in ANY city, district, state, or country with duplicate prevention & 60-day room inventory
router.post('/properties', requireAuth, requireRole('property_admin'), (req: AuthedRequest, res) => {
  const {
    name,
    code,
    city,
    district,
    state,
    country,
    pincode,
    coordinates,
    address,
    propertyType,
    style,
    description,
    startingRate,
    amenities,
    accessibilityFeatures,
    locationTags,
    totalRooms,
  } = req.body || {};

  const cleanName = String(name || '').trim();
  const cleanCity = String(city || '').trim();
  const cleanState = String(state || cleanCity).trim();
  const rateNum = Math.round(Number(startingRate));

  if (!cleanName || !cleanCity || !Number.isFinite(rateNum) || rateNum < 500) {
    res.status(400).json({ error: 'Valid property name, city, and starting rate (min ₹500) are required.' });
    return;
  }

  // Prevent duplicating existing hotel record (case-insensitive name + city check)
  const duplicate = store.properties.find(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase() && p.city.toLowerCase() === cleanCity.toLowerCase()
  );
  if (duplicate) {
    res.status(409).json({
      error: `A property named "${duplicate.name}" already exists in ${duplicate.city}.`,
    });
    return;
  }

  const baseCode = String(code || `IR-${cleanCity.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'HTL'}`).toUpperCase();
  const uniqueCode = store.properties.some((p) => p.code === baseCode)
    ? `${baseCode}-${Math.floor(10 + Math.random() * 89)}`
    : baseCode;

  const validType: PropertyType = ALLOWED_PROPERTY_TYPES.includes(propertyType)
    ? propertyType
    : 'city_hotel';
  const validStyle = ['coastal', 'urban', 'heritage', 'mountain'].includes(style) ? style : 'urban';
  const roomsCount = Math.min(40, Math.max(2, Math.round(Number(totalRooms || 6))));

  const parsedAmenities = Array.isArray(amenities)
    ? amenities.map((a) => String(a).trim()).filter(Boolean)
    : typeof amenities === 'string' && amenities.trim()
    ? amenities.split(',').map((a) => a.trim()).filter(Boolean)
    : ['High-Speed Wi-Fi', 'Fitness Studio', 'Dining', 'Parking'];

  const parsedAccessibility = Array.isArray(accessibilityFeatures)
    ? accessibilityFeatures.map((a) => String(a).trim()).filter(Boolean)
    : typeof accessibilityFeatures === 'string' && accessibilityFeatures.trim()
    ? accessibilityFeatures.split(',').map((a) => a.trim()).filter(Boolean)
    : ['Wheelchair-accessible routes', 'Priority elevator access'];

  const parsedTags = Array.isArray(locationTags)
    ? locationTags.map((t) => String(t).trim()).filter(Boolean)
    : typeof locationTags === 'string' && locationTags.trim()
    ? locationTags.split(',').map((t) => t.trim()).filter(Boolean)
    : [];

  const imgByStyle: Record<string, string[]> = {
    coastal: ['/src/assets/images/hero_innreservaa_grand_1797857881071.jpg', '/src/assets/images/room_royal_suite_1797857884861.jpg'],
    heritage: ['/src/assets/images/hotel_heritage_palace_1797857883849.jpg', '/src/assets/images/room_deluxe_king_1797857884601.jpg'],
    mountain: ['/src/assets/images/hotel_alpine_retreat_1797857880706.jpg', '/src/assets/images/room_royal_suite_1797857884861.jpg'],
    urban: ['/src/assets/images/hotel_urban_tower_1797857882925.jpg', '/src/assets/images/room_deluxe_king_1797857884601.jpg'],
  };

  const prop: PropertyRecord = {
    id: makeId('prop'),
    code: uniqueCode,
    name: cleanName,
    city: cleanCity,
    district: String(district || cleanCity).trim(),
    state: cleanState,
    country: String(country || 'India').trim(),
    pincode: String(pincode || '').trim(),
    coordinates: {
      lat: Number(coordinates?.lat) || 0,
      lng: Number(coordinates?.lng) || 0,
    },
    address: String(address || `${cleanCity}, ${cleanState}, India`).trim(),
    propertyType: validType,
    style: validStyle,
    locationTags: parsedTags,
    starRating: 5,
    guestRating: 4.8,
    reviewCount: 0,
    description: String(description || `Newly opened InnReservaa ${validType.replace('_', ' ')} property in ${cleanCity}, ${cleanState}.`).trim(),
    amenities: parsedAmenities,
    accessibilityFeatures: parsedAccessibility,
    images: imgByStyle[validStyle] || imgByStyle.urban,
    startingRate: rateNum,
    isDemo: false,
    dataSource: 'property_admin',
    active: true,
  };
  store.properties.push(prop);

  // Create Standard, Deluxe, and Suite room types with 60-day inventory & physical rooms
  const tiers = [
    { code: 'STD', name: 'Classic King Room', category: 'standard' as const, mult: 1, maxGuests: 2, size: 360, count: roomsCount, isStd: true, img: '/src/assets/images/room_deluxe_king_1797857884601.jpg' },
    { code: 'DLX', name: 'Grand Premier Room', category: 'deluxe' as const, mult: 1.3, maxGuests: 3, size: 480, count: Math.max(2, roomsCount - 2), isStd: false, img: prop.images[0] },
    { code: 'STE', name: 'InnReservaa Signature Suite', category: 'suite' as const, mult: 1.8, maxGuests: 4, size: 780, count: Math.max(1, Math.floor(roomsCount / 2)), isStd: false, img: '/src/assets/images/room_royal_suite_1797857884861.jpg' },
  ];

  for (const t of tiers) {
    const rtId = makeId('rt');
    const rtRate = Math.round((rateNum * t.mult) / 50) * 50;
    store.roomTypes.push({
      id: rtId,
      propertyId: prop.id,
      code: t.code,
      name: t.name,
      category: t.category,
      description: `Thoughtfully appointed ${t.category} accommodation in ${prop.city}.`,
      sizeSqFt: t.size,
      maxGuests: t.maxGuests,
      bedConfig: t.category === 'suite' ? '1 King Bed + Lounge Sofa' : '1 King Bed',
      baseRate: rtRate,
      totalRooms: t.count,
      amenities: parsedAmenities.slice(0, 4),
      accessibilityFeatures: parsedAccessibility.slice(0, 2),
      images: [t.img],
      isStandardRoom: t.isStd,
    });

    for (let r = 1; r <= t.count; r++) {
      const floor = t.isStd ? 2 : t.category === 'deluxe' ? 3 : 4;
      store.rooms.push({
        id: makeId('rm'),
        propertyId: prop.id,
        roomTypeId: rtId,
        roomNumber: `${floor}0${r}`,
        floor,
        status: 'available',
        accessibilityCompliant: r <= 2,
      });
    }

    for (let i = 0; i < 60; i++) {
      const dStr = isoDate(i);
      store.inventory.push({
        id: `inv_${rtId}_${dStr}`,
        propertyId: prop.id,
        roomTypeId: rtId,
        date: dStr,
        totalInventory: t.count,
        bookedCount: 0,
        availableCount: t.count,
        rate: rtRate,
        stopSell: false,
        minLos: 1,
      });
    }
  }

  store.recordAudit(
    req.user!,
    'PROPERTY_CREATED',
    'Property',
    prop.id,
    `Added ${prop.name} in ${prop.city}, ${prop.district}, ${prop.state} (${uniqueCode}).`
  );
  res.status(201).json({ property: prop });
});

router.post(
  '/properties/:id/images',
  requireAuth,
  requireRole('property_admin', 'revenue_manager'),
  upload.single('image'),
  (req: AuthedRequest, res) => {
    const prop = store.properties.find((p) => p.id === req.params.id);
    if (!prop) {
      res.status(404).json({ error: 'Property not found.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select a JPEG, PNG, or WebP image file.' });
      return;
    }
    const imageUrl = `/uploads/${path.basename(req.file.filename)}`;
    prop.images.unshift(imageUrl);
    store.recordAudit(req.user!, 'IMAGE_UPLOADED', 'Property', prop.id, `Uploaded image ${req.file.filename}.`);
    res.status(201).json({ imageUrl, property: prop });
  }
);

export default router;
