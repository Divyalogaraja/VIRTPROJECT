export type UserRole =
  | 'guest'
  | 'member'
  | 'staff'
  | 'revenue_manager'
  | 'loyalty_admin'
  | 'property_admin';

export type TierCode = 'silver' | 'gold' | 'platinum';

export interface UserPreferences {
  roomFloor: 'any' | 'low' | 'high';
  bedType: 'any' | 'king' | 'queen' | 'twin';
  pillowType: 'soft' | 'firm' | 'hypoallergenic' | 'memory_foam';
  dietaryNotes: string[];
  accessibilityNeeds: {
    wheelchairAccessible: boolean;
    rollInShower: boolean;
    visualAlerts: boolean;
    hearingLoop: boolean;
    lowBedHeight: boolean;
    elevatorProximity: boolean;
  };
  preferredAmbience: 'coastal' | 'urban' | 'heritage' | 'mountain' | 'any';
  quietRoom: boolean;
  specialRequests: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  phone: string;
  role: UserRole;
  assignedPropertyId?: string;
  active: boolean;
  lastActivityAt: string;
  createdAt: string;
  preferences: UserPreferences;
  resetTokenHash?: string;
  resetTokenExpiresAt?: string;
}

export type PropertyType =
  | 'resort'
  | 'business'
  | 'heritage'
  | 'boutique'
  | 'hill_lodge'
  | 'city_hotel';

export interface PropertyRecord {
  id: string;
  code: string;
  name: string;
  city: string;
  district: string;
  state: string;
  country: string;
  pincode: string;
  coordinates: { lat: number; lng: number };
  address: string;
  propertyType: PropertyType;
  style: 'coastal' | 'urban' | 'heritage' | 'mountain';
  locationTags: string[];
  starRating: number;
  guestRating: number;
  reviewCount: number;
  description: string;
  amenities: string[];
  accessibilityFeatures: string[];
  images: string[];
  startingRate: number;
  isDemo?: boolean;
  dataSource?: 'demo_seed' | 'property_admin' | 'external_provider';
  active: boolean;
}

export interface RoomTypeRecord {
  id: string;
  propertyId: string;
  code: string;
  name: string;
  category: 'standard' | 'deluxe' | 'suite' | 'villa';
  description: string;
  sizeSqFt: number;
  maxGuests: number;
  bedConfig: string;
  baseRate: number;
  totalRooms: number;
  amenities: string[];
  accessibilityFeatures: string[];
  images: string[];
  isStandardRoom: boolean;
}

export interface RoomRecord {
  id: string;
  propertyId: string;
  roomTypeId: string;
  roomNumber: string;
  floor: number;
  status: 'available' | 'occupied' | 'dirty' | 'maintenance';
  accessibilityCompliant: boolean;
}

export interface CancellationPolicyRecord {
  id: string;
  code: string;
  name: string;
  freeCancelHoursBefore: number;
  penaltyType: 'none' | 'first_night' | 'percentage' | 'full_stay';
  penaltyValue: number;
  modifiable: boolean;
  description: string;
}

export interface RatePlanRecord {
  id: string;
  code: string;
  name: string;
  type: 'bar' | 'member_only' | 'non_refundable' | 'breakfast';
  discountPercent: number;
  nightlyAddon: number;
  memberOnly: boolean;
  modifiable: boolean;
  includesBreakfast: boolean;
  cancellationPolicyId: string;
  description: string;
}

export interface InventoryDayRecord {
  id: string;
  propertyId: string;
  roomTypeId: string;
  date: string; // YYYY-MM-DD
  totalInventory: number;
  bookedCount: number;
  availableCount: number;
  rate: number;
  stopSell: boolean;
  minLos: number;
}

export interface TierRecord {
  code: TierCode;
  name: string;
  minQualifyingNights: number;
  pointsMultiplier: number;
  perks: string[];
  guaranteedRoom72h: boolean;
}

export interface MemberRecord {
  id: string;
  userId: string;
  membershipNumber: string;
  tier: TierCode;
  pointsBalance: number;
  pendingPoints: number;
  lifetimePoints: number;
  qualifyingNightsYtd: number;
  calendarYear: number;
  lastActivityAt: string;
  enrolledAt: string;
}

export interface PointsTransactionRecord {
  id: string;
  memberId: string;
  userId: string;
  reservationId?: string;
  type: 'earn_pending' | 'earn_posted' | 'redeem' | 'reverse' | 'adjustment' | 'compensation' | 'expire' | 'bonus';
  points: number;
  balanceAfter: number;
  status: 'pending' | 'available' | 'reversed' | 'expired';
  redeemableAt?: string;
  description: string;
  createdAt: string;
}

export interface RewardItemRecord {
  id: string;
  name: string;
  category: 'free_night' | 'dining' | 'spa' | 'upgrade';
  pointsCost: number;
  stock: number;
  description: string;
  minTier: TierCode;
}

export interface RedemptionRecord {
  id: string;
  memberId: string;
  userId: string;
  rewardItemId: string;
  rewardName: string;
  pointsCost: number;
  voucherCode: string;
  status: 'issued' | 'used' | 'cancelled';
  createdAt: string;
}

export interface PromotionRecord {
  id: string;
  code: string;
  title: string;
  description: string;
  bonusMultiplier: number;
  minNights: number;
  validUntil: string;
  active: boolean;
}

export interface ReservationRecord {
  id: string;
  confirmationNumber: string;
  userId: string;
  propertyId: string;
  propertyName: string;
  propertyCity: string;
  roomTypeId: string;
  roomTypeName: string;
  ratePlanId: string;
  ratePlanName: string;
  ratePlanType: 'bar' | 'member_only' | 'non_refundable' | 'breakfast';
  assignedRoomNumber: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestsCount: number;
  roomsCount?: number;
  status: 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled' | 'no_show';
  channel: 'direct_web' | 'direct_mobile' | 'corporate' | 'ota_referral';
  isRedemptionBooking: boolean;
  pointsRedeemed: number;
  platinumOverrideUsed: boolean;
  roomSubtotal: number;
  taxes: number;
  directSavings: number;
  totalAmount: number;
  cancellationPenalty: number;
  refundAmount: number;
  pendingPointsEarned: number;
  pointsPosted: boolean;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  specialRequests: string;
  createdAt: string;
  checkedInAt?: string;
  checkedOutAt?: string;
  cancelledAt?: string;
}

export interface PaymentRecord {
  id: string;
  reservationId: string;
  userId: string;
  amount: number;
  currency: string;
  method: 'card' | 'upi' | 'netbanking' | 'points';
  status: 'authorized' | 'captured' | 'refunded' | 'partial_refund';
  transactionRef: string;
  cardLast4: string;
  createdAt: string;
}

export interface ComplaintRecord {
  id: string;
  reservationId: string;
  confirmationNumber: string;
  propertyId: string;
  propertyName: string;
  guestName: string;
  guestUserId: string;
  category: string;
  severity: 'low' | 'medium' | 'high';
  description: string;
  status: 'open' | 'in_progress' | 'resolved';
  compensationPoints: number;
  compensationVoucher: string;
  resolutionNotes: string;
  assignedTo: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface WaitlistRecord {
  id: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  propertyId: string;
  propertyName: string;
  roomTypeId: string;
  roomTypeName: string;
  checkIn: string;
  checkOut: string;
  guestsCount: number;
  status: 'waiting' | 'notified' | 'booked';
  createdAt: string;
}

export interface PricingSuggestionRecord {
  id: string;
  propertyId: string;
  propertyName: string;
  roomTypeId: string;
  roomTypeName: string;
  dateRange: string;
  currentRate: number;
  suggestedRate: number;
  occupancyForecast: number;
  rationale: string;
  status: 'pending' | 'approved' | 'dismissed';
  createdAt: string;
}

export interface ManualAdjustmentRequest {
  id: string;
  memberId: string;
  memberName: string;
  membershipNumber: string;
  points: number;
  reason: string;
  requestedByUserId: string;
  requestedByName: string;
  approvedByUserId?: string;
  approvedByName?: string;
  status: 'pending_second_approval' | 'approved' | 'rejected';
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface LoyaltyRulesConfig {
  basePointsPer100Inr: number;
  redeemableHoldHours: number;
  inactivityExpiryMonths: number;
  dualApprovalThreshold: number;
  directDiscountVsOtaPercent: number;
}
