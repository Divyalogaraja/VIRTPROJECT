# InnReservaa — Hotel Direct Booking & Loyalty Platform

> **Book Direct. Stay Better. Get Rewarded.**

InnReservaa is a full-stack hotel chain direct booking, loyalty rewards, front-office guest care, and revenue analytics platform built on the **UC-17 Hotel Chain Direct Booking & Loyalty Platform** specification.

## Technology Stack
- **Frontend:** React 19, TypeScript, React Router, Axios, Tailwind CSS v4, Recharts, Lucide React
- **Backend:** Node.js, Express.js, REST APIs, Multer (image uploads), Nodemailer (email confirmations)
- **Database:** MongoDB Atlas via Mongoose (`backend/models/schemas.ts`) with seamless seeded in-memory runtime fallback when `MONGODB_URI` is unset
- **Authentication:** JWT (`Authorization: Bearer`) held in memory + `bcryptjs` password hashing + RBAC across 6 roles
- **AI Enhancement:** Server-side `@google/genai` concierge recommendations alongside a transparent rule-based preference & accessibility matcher

## Key Business Rules Implemented
1. **Member-only rates** are gated and visible only to signed-in loyalty members.
2. **Atomic inventory updates** prevent overbooking using an async critical-section lock.
3. **Cancellation penalties & modification locks** follow the rate plan policy (non-refundable stays cannot be modified or refunded).
4. **Post-checkout points accrual**: points post only after check-out and become redeemable after 24 hours.
5. **Award redemption exclusion**: redemption stays do not earn new points.
6. **Cancelled stay reversal**: cancelling a stay automatically reverses pending points and notifies matching waitlist guests.
7. **Calendar-year tier upgrades**: Silver (0–9 nights, 1.0x), Gold (10–24 nights, 1.25x), Platinum (25+ nights, 1.5x).
8. **Platinum 72-hour guarantee**: overrides stop-sell restrictions on standard (`Classic King`) rooms within 72 hours of arrival.
9. **Dual-admin control**: manual point adjustments above the configured threshold require approval from a second administrator.
10. **Inactivity expiry**: points expire after 24 months of account inactivity.

## Demonstration Accounts (Shared Password: `InnDemo!2026`)
| Role | Email | Key Access |
|---|---|---|
| Guest | `guest@innreservaa.com` | Standard rates only |
| Platinum Member | `ananya@innreservaa.com` | Member rates, 29 nights, 72h stop-sell override |
| Gold Member | `member@innreservaa.com` | Member rates, 1.25x multiplier |
| Front Office Staff | `sindhu.staff@innreservaa.com` | Arrivals, departures, check-in/out, guest care |
| Revenue Manager | `ezhil.revenue@innreservaa.com` | Analytics, bulk rates, pricing assistant |
| Loyalty Admin | `preethi.loyalty@innreservaa.com` | Loyalty rules, adjustments & dual approvals |
| Property Admin | `divya.admin@innreservaa.com` | Properties, Multer uploads, staff roles, audit log |

## Environment Variables
Copy `.env.example` to `.env` to configure:
- `MONGODB_URI` — MongoDB Atlas connection string (optional for preview)
- `JWT_SECRET` — Signing secret for JWT tokens (optional; generates ephemeral secret if unset)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Nodemailer SMTP credentials (optional; returns email previews when unset)
- `GEMINI_API_KEY` — Gemini API key for server-side AI hotel recommendations (optional; rule-based matcher always available)

## Running Locally
```bash
npm install
npm run dev
```
The full-stack Express + Vite application listens on `http://localhost:3000`.
