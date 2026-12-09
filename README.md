# RentX

A community rental marketplace called RentX, built with React, Vite, Express, and MongoDB/Mongoose. Renters and owners use one account; admin operations are protected by a one-time bootstrap key. The interface is responsive and the API owns booking availability, verification, and state changes.

## What is implemented

- Email/password registration with email verification OTP, passwordless email OTP sign-in, and optional Google OAuth.
- Unified renter/owner accounts, role-protected admin bootstrap, and private manual identity review.
- Categorized listings, Cloudinary-backed photos, city/text search, owner listing management, and admin approval.
- Date overlap checks guarded by an atomic per-listing lock, owner approval, persisted simulated payments/deposits, and booking state transitions.
- Pickup/return OTP verification, private condition evidence uploads, overdue monitoring, recovery cases and PDF reports, disputes, and admin deposit settlement.
- Reviews limited to verified completed bookings, in-app/email notifications, member support tickets, and database-derived admin metrics.
- Three seedable marketplace listings, three reusable local demo accounts, and focused business-rule tests.

The payment workflow is intentionally simulated; it does not collect or move real money. See [workflow notes](docs/WORKFLOWS.md) before treating this as production-ready.

## Requirements

- Node.js 20.19 or newer and npm.
- MongoDB Atlas or a local replica set (dispute creation and settlement use transactions).
- Cloudinary for listing, KYC, and condition-evidence uploads.
- SMTP service for production OTP email and email notifications.
- Google OAuth credentials only if Google sign-in is needed.

## Local setup

1. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` and a unique `JWT_SECRET` (at least 24 characters). Copy `client/.env.example` to `client/.env` if the API is not at `http://localhost:4000/api`.
2. Run `npm install` from the repository root.
3. Configure Cloudinary before uploading images. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` to receive email. In development, the API logs OTPs to the server console and returns a `developmentOtp` in its response, including when SMTP delivery fails; this fallback is disabled outside development. The client and seeded item artwork load locally without external font/image CDNs.
4. Optionally configure Google OAuth. The authorized callback URL must match `GOOGLE_CALLBACK_URL`, normally `http://localhost:4000/api/auth/google/callback`.
5. Start both applications with `npm run dev`. The client is at `http://localhost:5173`, the API at `http://localhost:4000`, and health is checked at `/api/health`.
6. To seed three publicly browsable listings and verified owner/renter demo accounts, run `npm run seed` after MongoDB is configured. Credentials are stored in [`demo-credentials.json`](demo-credentials.json); these fixed demo passwords are for local testing only. The seed command is disabled in production and does not upload images.

For private admin bootstrap, set `ADMIN_BOOTSTRAP_KEY` in the server environment and make a one-time request:

```http
POST /api/auth/admin/bootstrap
Content-Type: application/json

{
  "key": "<ADMIN_BOOTSTRAP_KEY>",
  "name": "Marketplace Admin",
  "email": "admin@example.com",
  "password": "<unique password of at least 12 characters>"
}
```

The route is unavailable without a configured key and permanently closes once an administrator exists. Do not put keys or credentials in source control.

## Commands

Run these from the root:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API and Vite development server |
| `npm run build` | Create the client production build in `client/dist` |
| `npm start` | Start the API (requires a reachable MongoDB) |
| `npm test` | Run focused API business-rule tests |
| `npm run seed` | Add sample listings to the configured non-production database |

More endpoint detail is in [API reference](docs/API.md). Authentication, KYC, booking states, and external-service constraints are in [workflow notes](docs/WORKFLOWS.md).

## Production and integration notes

- Never use the example environment values in production. Set a unique secret and configure the backing services before enabling their features.
- Google OAuth, email, and Cloudinary are only active when their required environment variables are present. Upload endpoints return an explicit service-unavailable error when Cloudinary is not configured.
- The app records a simulated payment reference and deposits in MongoDB. Integrate and verify a payment provider, webhook signatures, refunds, and accounting before charging users.
- Recovery checks run in the API process on `OVERDUE_CHECK_CRON` and use atomic MongoDB updates to avoid duplicate cases. For deployment, ensure the database is reachable and use a process manager with health monitoring.
- Search supports listing text/category/city, not geocoding or map-radius search. Location coordinates can be added when a trusted geocoding provider is selected.
- Tests cover pure booking date/overlap rules. External OAuth, SMTP, Cloudinary, and full MongoDB integration are not exercised by the local test suite.
