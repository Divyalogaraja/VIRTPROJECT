import mongoose, { Schema } from 'mongoose';

export const USER_ROLES = [
  'guest',
  'member',
  'staff',
  'revenue_manager',
  'loyalty_admin',
  'property_admin',
] as const;

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, default: '' },
    role: { type: String, enum: USER_ROLES, default: 'member', index: true },
    avatarUrl: { type: String, default: '' },
    assignedPropertyId: { type: Schema.Types.ObjectId, ref: 'Property' },
    active: { type: Boolean, default: true },
    lastActivityAt: { type: Date, default: Date.now },
    resetTokenHash: { type: String },
    resetTokenExpiresAt: { type: Date },
  },
  { timestamps: true }
);

const PreferenceSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    roomFloor: { type: String, enum: ['any', 'low', 'high'], default: 'any' },
    bedType: { type: String, enum: ['any', 'king', 'queen', 'twin'], default: 'any' },
    pillowType: { type: String, enum: ['soft', 'firm', 'hypoallergenic', 'memory_foam'], default: 'soft' },
    dietaryNotes: { type: [String], default: [] },
    accessibilityNeeds: {
      wheelchairAccessible: { type: Boolean, default: false },
      rollInShower: { type: Boolean, default: false },
      visualAlerts: { type: Boolean, default: false },
      hearingLoop: { type: Boolean, default: false },
      lowBedHeight: { type: Boolean, default: false },
      elevatorProximity: { type: Boolean, default: false },
    },
    preferredAmbience: { type: String, enum: ['coastal', 'urban', 'heritage', 'mountain', 'any'], default: 'any' },
    quietRoom: { type: Boolean, default: false },
    specialRequests: { type: String, default: '' },
  },
  { timestamps: true }
);

const PropertySchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    city: { type: String, required: true, index: true },
    district: { type: String, default: '', index: true },
    state: { type: String, required: true, index: true },
    country: { type: String, default: 'India', index: true },
    pincode: { type: String, default: '', index: true },
    coordinates: {
      lat: { type: Number, default: 0 },
      lng: { type: Number, default: 0 },
    },
    address: { type: String, required: true },
    propertyType: {
      type: String,
      enum: ['resort', 'business', 'heritage', 'boutique', 'hill_lodge', 'city_hotel'],
      default: 'city_hotel',
      index: true,
    },
    style: { type: String, enum: ['coastal', 'urban', 'heritage', 'mountain'], required: true },
    locationTags: { type: [String], default: [] },
    starRating: { type: Number, min: 1, max: 5, default: 5 },
    guestRating: { type: Number, min: 0, max: 5, default: 4.8 },
    reviewCount: { type: Number, default: 0 },
    description: { type: String, required: true },
    amenities: { type: [String], default: [] },
    accessibilityFeatures: { type: [String], default: [] },
    images: { type: [String], default: [] },
    startingRate: { type: Number, required: true },
    isDemo: { type: Boolean, default: true, index: true },
    dataSource: {
      type: String,
      enum: ['demo_seed', 'property_admin', 'external_provider'],
      default: 'demo_seed',
      index: true,
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);
PropertySchema.index({ city: 1, district: 1, state: 1 });
PropertySchema.index({ 'coordinates.lat': 1, 'coordinates.lng': 1 });
PropertySchema.index({ name: 'text', city: 'text', district: 'text', state: 'text', address: 'text', locationTags: 'text' });

const RoomTypeSchema = new Schema(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    code: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, enum: ['standard', 'deluxe', 'suite', 'villa'], default: 'standard' },
    description: { type: String, required: true },
    sizeSqFt: { type: Number, required: true },
    maxGuests: { type: Number, required: true, min: 1 },
    bedConfig: { type: String, required: true },
    baseRate: { type: Number, required: true },
    totalRooms: { type: Number, required: true, min: 1 },
    amenities: { type: [String], default: [] },
    accessibilityFeatures: { type: [String], default: [] },
    images: { type: [String], default: [] },
    isStandardRoom: { type: Boolean, default: false },
  },
  { timestamps: true }
);
RoomTypeSchema.index({ propertyId: 1, code: 1 }, { unique: true });

const RoomSchema = new Schema(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
    roomNumber: { type: String, required: true },
    floor: { type: Number, required: true },
    status: { type: String, enum: ['available', 'occupied', 'dirty', 'maintenance'], default: 'available' },
    accessibilityCompliant: { type: Boolean, default: false },
  },
  { timestamps: true }
);
RoomSchema.index({ propertyId: 1, roomNumber: 1 }, { unique: true });

const CancellationPolicySchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    freeCancelHoursBefore: { type: Number, default: 24 },
    penaltyType: { type: String, enum: ['none', 'first_night', 'percentage', 'full_stay'], default: 'first_night' },
    penaltyValue: { type: Number, default: 100 },
    modifiable: { type: Boolean, default: true },
    description: { type: String, required: true },
  },
  { timestamps: true }
);

const RatePlanSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    type: { type: String, enum: ['bar', 'member_only', 'non_refundable', 'breakfast'], required: true },
    discountPercent: { type: Number, default: 0 },
    nightlyAddon: { type: Number, default: 0 },
    memberOnly: { type: Boolean, default: false },
    modifiable: { type: Boolean, default: true },
    includesBreakfast: { type: Boolean, default: false },
    cancellationPolicyId: { type: Schema.Types.ObjectId, ref: 'CancellationPolicy', required: true },
    description: { type: String, required: true },
  },
  { timestamps: true }
);

const RateSchema = new Schema(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
    ratePlanId: { type: Schema.Types.ObjectId, ref: 'RatePlan', required: true },
    date: { type: String, required: true },
    nightlyPrice: { type: Number, required: true },
  },
  { timestamps: true }
);
RateSchema.index({ roomTypeId: 1, ratePlanId: 1, date: 1 }, { unique: true });

const RestrictionSchema = new Schema(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
    date: { type: String, required: true },
    stopSell: { type: Boolean, default: false },
    minLos: { type: Number, default: 1, min: 1 },
    closedToArrival: { type: Boolean, default: false },
  },
  { timestamps: true }
);
RestrictionSchema.index({ roomTypeId: 1, date: 1 }, { unique: true });

const InventoryDaySchema = new Schema(
  {
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true, index: true },
    date: { type: String, required: true, index: true },
    totalInventory: { type: Number, required: true },
    bookedCount: { type: Number, default: 0, min: 0 },
    availableCount: { type: Number, required: true, min: 0 },
    baseRate: { type: Number, required: true },
    stopSell: { type: Boolean, default: false },
    minLos: { type: Number, default: 1 },
  },
  { timestamps: true }
);
InventoryDaySchema.index({ roomTypeId: 1, date: 1 }, { unique: true });

const GuestSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    fullName: { type: String, required: true },
    email: { type: String, required: true, index: true },
    phone: { type: String, required: true },
    country: { type: String, default: 'India' },
    vipNotes: { type: String, default: '' },
  },
  { timestamps: true }
);

const TierSchema = new Schema(
  {
    code: { type: String, enum: ['silver', 'gold', 'platinum'], unique: true, required: true },
    name: { type: String, required: true },
    minQualifyingNights: { type: Number, required: true },
    pointsMultiplier: { type: Number, required: true },
    perks: { type: [String], default: [] },
    guaranteedRoom72h: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const MemberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    membershipNumber: { type: String, required: true, unique: true },
    tier: { type: String, enum: ['silver', 'gold', 'platinum'], default: 'silver' },
    pointsBalance: { type: Number, default: 0, min: 0 },
    pendingPoints: { type: Number, default: 0, min: 0 },
    lifetimePoints: { type: Number, default: 0 },
    qualifyingNightsYtd: { type: Number, default: 0 },
    calendarYear: { type: Number, default: () => new Date().getFullYear() },
    lastActivityAt: { type: Date, default: Date.now },
    enrolledAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const ReservationSchema = new Schema(
  {
    confirmationNumber: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    guestId: { type: Schema.Types.ObjectId, ref: 'Guest' },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true, index: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
    ratePlanId: { type: Schema.Types.ObjectId, ref: 'RatePlan', required: true },
    assignedRoomNumber: { type: String, default: '' },
    checkIn: { type: String, required: true, index: true },
    checkOut: { type: String, required: true, index: true },
    nights: { type: Number, required: true, min: 1 },
    guestsCount: { type: Number, required: true, min: 1 },
    roomsCount: { type: Number, required: true, min: 1, default: 1 },
    status: {
      type: String,
      enum: ['confirmed', 'checked_in', 'checked_out', 'cancelled', 'no_show'],
      default: 'confirmed',
      index: true,
    },
    channel: { type: String, enum: ['direct_web', 'direct_mobile', 'corporate', 'ota_referral'], default: 'direct_web' },
    isRedemptionBooking: { type: Boolean, default: false },
    pointsRedeemed: { type: Number, default: 0 },
    platinumOverrideUsed: { type: Boolean, default: false },
    roomSubtotal: { type: Number, required: true },
    taxes: { type: Number, required: true },
    directSavings: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
    cancellationPenalty: { type: Number, default: 0 },
    refundAmount: { type: Number, default: 0 },
    pendingPointsEarned: { type: Number, default: 0 },
    pointsPosted: { type: Boolean, default: false },
    guestName: { type: String, required: true },
    guestEmail: { type: String, required: true },
    guestPhone: { type: String, default: '' },
    specialRequests: { type: String, default: '' },
    checkedInAt: { type: Date },
    checkedOutAt: { type: Date },
    cancelledAt: { type: Date },
  },
  { timestamps: true }
);

const ReservationNightSchema = new Schema(
  {
    reservationId: { type: Schema.Types.ObjectId, ref: 'Reservation', required: true, index: true },
    propertyId: { type: Schema.Types.ObjectId, ref: 'Property', required: true },
    roomTypeId: { type: Schema.Types.ObjectId, ref: 'RoomType', required: true },
    date: { type: String, required: true },
    nightlyRate: { type: Number, required: true },
  },
  { timestamps: true }
);

const PaymentSchema = new Schema(
  {
    reservationId: { type: Schema.Types.ObjectId, ref: 'Reservation', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    method: { type: String, enum: ['card', 'upi', 'netbanking', 'points'], default: 'card' },
    status: { type: String, enum: ['authorized', 'captured', 'refunded', 'partial_refund'], default: 'captured' },
    transactionRef: { type: String, required: true, unique: true },
    cardLast4: { type: String, default: '' },
  },
  { timestamps: true }
);

const PointsTransactionSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reservationId: { type: Schema.Types.ObjectId, ref: 'Reservation' },
    type: {
      type: String,
      enum: ['earn_pending', 'earn_posted', 'redeem', 'reverse', 'adjustment', 'compensation', 'expire', 'bonus'],
      required: true,
    },
    points: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'available', 'reversed', 'expired'], default: 'available' },
    redeemableAt: { type: Date },
    description: { type: String, required: true },
  },
  { timestamps: true }
);

const RedemptionSchema = new Schema(
  {
    memberId: { type: Schema.Types.ObjectId, ref: 'Member', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rewardItemId: { type: String, required: true },
    rewardName: { type: String, required: true },
    pointsCost: { type: Number, required: true },
    voucherCode: { type: String, required: true, unique: true },
    status: { type: String, enum: ['issued', 'used', 'cancelled'], default: 'issued' },
  },
  { timestamps: true }
);

const AuditLogSchema = new Schema(
  {
    actorUserId: { type: String, required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, index: true },
    entityType: { type: String, required: true },
    entityId: { type: String, default: '' },
    details: { type: String, default: '' },
  },
  { timestamps: true }
);

const ComplaintSchema = new Schema(
  {
    reservationId: { type: String, required: true },
    confirmationNumber: { type: String, required: true },
    propertyId: { type: String, required: true },
    guestName: { type: String, required: true },
    guestUserId: { type: String, required: true },
    category: { type: String, required: true },
    severity: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    description: { type: String, required: true },
    status: { type: String, enum: ['open', 'in_progress', 'resolved'], default: 'open' },
    compensationPoints: { type: Number, default: 0 },
    compensationVoucher: { type: String, default: '' },
    resolutionNotes: { type: String, default: '' },
    assignedTo: { type: String, default: 'Front Office Team' },
  },
  { timestamps: true }
);

const WaitlistSchema = new Schema(
  {
    userId: { type: String, required: true },
    guestName: { type: String, required: true },
    guestEmail: { type: String, required: true },
    propertyId: { type: String, required: true },
    roomTypeId: { type: String, required: true },
    checkIn: { type: String, required: true },
    checkOut: { type: String, required: true },
    guestsCount: { type: Number, default: 2 },
    status: { type: String, enum: ['waiting', 'notified', 'booked'], default: 'waiting' },
  },
  { timestamps: true }
);

export const Models = {
  User: mongoose.models.User || mongoose.model('User', UserSchema),
  Preference: mongoose.models.Preference || mongoose.model('Preference', PreferenceSchema),
  Property: mongoose.models.Property || mongoose.model('Property', PropertySchema),
  RoomType: mongoose.models.RoomType || mongoose.model('RoomType', RoomTypeSchema),
  Room: mongoose.models.Room || mongoose.model('Room', RoomSchema),
  CancellationPolicy:
    mongoose.models.CancellationPolicy || mongoose.model('CancellationPolicy', CancellationPolicySchema),
  RatePlan: mongoose.models.RatePlan || mongoose.model('RatePlan', RatePlanSchema),
  Rate: mongoose.models.Rate || mongoose.model('Rate', RateSchema),
  Restriction: mongoose.models.Restriction || mongoose.model('Restriction', RestrictionSchema),
  InventoryDay: mongoose.models.InventoryDay || mongoose.model('InventoryDay', InventoryDaySchema),
  Guest: mongoose.models.Guest || mongoose.model('Guest', GuestSchema),
  Tier: mongoose.models.Tier || mongoose.model('Tier', TierSchema),
  Member: mongoose.models.Member || mongoose.model('Member', MemberSchema),
  Reservation: mongoose.models.Reservation || mongoose.model('Reservation', ReservationSchema),
  ReservationNight:
    mongoose.models.ReservationNight || mongoose.model('ReservationNight', ReservationNightSchema),
  Payment: mongoose.models.Payment || mongoose.model('Payment', PaymentSchema),
  PointsTransaction:
    mongoose.models.PointsTransaction || mongoose.model('PointsTransaction', PointsTransactionSchema),
  Redemption: mongoose.models.Redemption || mongoose.model('Redemption', RedemptionSchema),
  AuditLog: mongoose.models.AuditLog || mongoose.model('AuditLog', AuditLogSchema),
  Complaint: mongoose.models.Complaint || mongoose.model('Complaint', ComplaintSchema),
  WaitlistEntry: mongoose.models.WaitlistEntry || mongoose.model('WaitlistEntry', WaitlistSchema),
};
