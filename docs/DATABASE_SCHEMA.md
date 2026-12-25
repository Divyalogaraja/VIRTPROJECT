# InnReservaa — Database Schema (Mongoose / MongoDB Atlas)

All schemas are defined in `backend/models/schemas.ts` with validation, indexes, relational `ObjectId` references, and automatic `timestamps: true`.

## Core UC-17 Collections
1. **User** — Account identity, unique lowercase `email`, `passwordHash` (bcrypt), `role` (`guest`, `member`, `staff`, `revenue_manager`, `loyalty_admin`, `property_admin`), `assignedPropertyId`, `lastActivityAt`, password reset token hash/expiry.
2. **Preference** — One-to-one with `User`: `roomFloor`, `bedType`, `pillowType`, `dietaryNotes`, `accessibilityNeeds` (wheelchair, roll-in shower, visual alerts, hearing loop, low bed height, elevator proximity), `preferredAmbience`, `quietRoom`.
3. **Property** — Unique uppercase `code`, `name`, `city`, `state`, `address`, `style`, ratings, `amenities`, `accessibilityFeatures`, `images`, `startingRate`.
4. **RoomType** — Linked to `Property` (`propertyId` + `code` unique index), capacity, bed config, `baseRate`, `totalRooms`, `isStandardRoom` (used for Platinum 72h stop-sell override).
5. **Room** — Physical room unit linked to `Property` & `RoomType`, `roomNumber`, `floor`, `status`, `accessibilityCompliant`.
6. **CancellationPolicy** — `freeCancelHoursBefore`, `penaltyType` (`none`, `first_night`, `percentage`, `full_stay`), `penaltyValue`, `modifiable`.
7. **RatePlan** — `BAR`, `MEMBER`, `ADV_NONREF`, `BED_BKFST`, linked to `CancellationPolicy`.
8. **Rate** — Per-date override price indexed by `{ roomTypeId, ratePlanId, date }`.
9. **Restriction** — Per-date `stopSell`, `minLos`, and `closedToArrival` rules.
10. **InventoryDay** — Atomic room availability ledger per `{ roomTypeId, date }` (`totalInventory`, `bookedCount`, `availableCount`, `baseRate`, `stopSell`, `minLos`).
11. **Guest** — Guest contact & VIP notes record.
12. **Tier** — `silver` (0n, 1.0x), `gold` (10n, 1.25x), `platinum` (25n, 1.5x, `guaranteedRoom72h: true`).
13. **Member** — Unique `membershipNumber`, `tier`, `pointsBalance`, `pendingPoints`, `lifetimePoints`, `qualifyingNightsYtd`, `calendarYear`, `lastActivityAt`.
14. **Reservation** — Unique `confirmationNumber`, dates, rate plan snapshot, `isRedemptionBooking`, `platinumOverrideUsed`, `roomSubtotal`, `taxes`, `directSavings`, `cancellationPenalty`, `refundAmount`, `pendingPointsEarned`, `pointsPosted`.
15. **ReservationNight** — Per-night rate breakdown per reservation.
16. **Payment** — Captured/refunded payment transaction linked to `Reservation`.
17. **PointsTransaction** — Immutable ledger of `earn_pending`, `earn_posted`, `redeem`, `reverse`, `adjustment`, `compensation`, `expire`, and `bonus` events with `balanceAfter` and `redeemableAt`.
18. **Redemption** — Issued reward vouchers linked to `Member`.
19. **AuditLog** — Compliance trail recording actor, role, action, entity, and details.

## Supporting Collections
20. **Complaint** — Guest care service recovery cases with approved compensation points and vouchers.
21. **WaitlistEntry** — Smart room waitlist notified automatically when matching reservations cancel.
