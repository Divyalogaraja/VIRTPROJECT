# InnReservaa — REST API Documentation

Base URL: `/api`
Authentication: `Authorization: Bearer <JWT>`

## Health
- `GET /api/health` — Returns server status and active database mode (`mongodb` or `memory`).

## Module 1 — Authentication & Users (`/api/auth`)
- `GET /api/auth/demo-accounts` — Lists seeded demonstration accounts across all 6 roles.
- `POST /api/auth/register` — Registers a user (bcrypt password hashing) and optionally enrolls them into InnReservaa Club with 500 welcome points.
- `POST /api/auth/login` — Verifies credentials and issues a 24h JWT.
- `POST /api/auth/logout` — Acknowledges session logout.
- `POST /api/auth/forgot-password` — Generates a time-limited SHA-256 hashed reset code.
- `POST /api/auth/reset-password` — Validates code and updates bcrypt password hash.
- `GET /api/auth/me` — Returns authenticated user profile, preferences, and loyalty membership.
- `PUT /api/auth/profile` — Updates name, phone, room preferences, and accessibility needs.
- `POST /api/auth/enroll-loyalty` — Upgrades a guest account to an InnReservaa Club member.

## Module 2 — Hotels & Rooms (`/api/hotels`)
- `GET /api/hotels/properties` — Searches & filters properties (`q`, `style`, `maxPrice`, `minRating`, `amenity`, `accessibility`, `guests`). Unlocks member-only starting rates only for signed-in members.
- `GET /api/hotels/properties/:id` — Returns property details, room types, 21-day inventory calendar, stop-sell/MinLOS flags, Platinum 72h guarantee availability, and rate plans.
- `GET /api/hotels/rate-plans` — Lists active rate plans and linked cancellation policies.
- `POST /api/hotels/properties` *(Property Admin)* — Adds a new hotel property and initializes 60-day room inventory.
- `POST /api/hotels/properties/:id/images` *(Property Admin / Revenue Manager)* — Uploads a JPEG/PNG/WebP image via Multer (max 5 MB).

## Module 3 — Bookings & Reservations (`/api/bookings`)
- `POST /api/bookings/quote` — Calculates nightly totals, 18% GST, direct savings vs OTA, estimated loyalty points, cancellation policy, and Platinum 72h stop-sell override eligibility.
- `POST /api/bookings` — Atomically validates availability & restrictions under an async lock, decrements `InventoryDay`, creates payment record, records pending points (except award stays), logs audit event, and sends Nodemailer confirmation email (or preview).
- `GET /api/bookings/my` — Lists authenticated guest reservations with live cancellation penalty evaluation.
- `PATCH /api/bookings/:id/modify` — Shifts stay dates for modifiable plans (blocks non-refundable/award plans).
- `POST /api/bookings/:id/cancel` — Cancels reservation per policy, restores atomic inventory, reverses pending points, returns redeemed award points, and alerts matching Smart Room Waitlist entries.
- `POST /api/bookings/waitlist` — Adds guest to Smart Room Waitlist for sold-out or restricted dates.
- `GET /api/bookings/waitlist/my` — Lists user's waitlist entries.

## Module 4 — Loyalty & Rewards (`/api/loyalty`)
- `GET /api/loyalty/tiers` — Public Silver / Gold / Platinum tier rules and promotions.
- `GET /api/loyalty/dashboard` — Member card, qualifying nights progress, auto-release of 24h-matured pending points, 24-month inactivity check, points ledger, rewards catalog, and active vouchers.
- `POST /api/loyalty/redeem` — Atomically deducts points, decrements reward stock, issues voucher code, and records ledger entry.
- `POST /api/loyalty/adjustments` *(Loyalty Admin / Property Admin)* — Applies manual points adjustment or queues for second-admin approval if above threshold.
- `POST /api/loyalty/adjustments/:id/approve` *(Loyalty Admin / Property Admin)* — Enforces dual-control approval (cannot approve own request).

## Module 5 — Staff & Guest Care (`/api/staff`)
- `GET /api/staff/overview` *(Staff / Admin)* — Today's arrivals, departures, in-house count, reservation lookup, member tier & preferences, and complaints list.
- `POST /api/staff/reservations/:id/checkin` *(Staff / Admin)* — Checks guest in and assigns room number.
- `POST /api/staff/reservations/:id/checkout` *(Staff / Admin)* — Checks guest out, posts pending stay points with 24h redeemable hold, increments qualifying nights, and runs automatic tier upgrades.
- `POST /api/staff/complaints` — Logs guest service recovery complaint.
- `PATCH /api/staff/complaints/:id/resolve` *(Staff / Admin)* — Resolves case and optionally issues compensation points and recovery voucher.

## Module 6 — Admin & Revenue Analytics (`/api/admin`)
- `GET /api/admin/analytics` *(Revenue Manager / Loyalty Admin / Property Admin)* — Total bookings, revenue, occupancy %, ADR, direct share %, points liability, property/channel charts, forward trend, pricing suggestions, dual-approval queue, staff list, and audit logs.
- `POST /api/admin/bulk-rates` *(Revenue Manager / Property Admin)* — Bulk updates nightly rate, stop-sell, and MinLOS across a date range.
- `POST /api/admin/pricing-suggestions/:id/decision` *(Revenue Manager / Property Admin)* — Approves or dismisses demand-based pricing assistant suggestion.
- `PATCH /api/admin/staff/:id/role` *(Property Admin)* — Updates user role assignment.
- `PATCH /api/admin/loyalty-rules` *(Loyalty Admin / Property Admin)* — Updates base earn rate, hold hours, expiry months, and dual-approval threshold.

## Personalized Recommendations (`/api/ai`)
- `POST /api/ai/recommendations` — Runs either transparent rule-based preference & accessibility matching (`mode: "rule_based"`) or server-side Gemini AI concierge matching (`mode: "gemini"`).
