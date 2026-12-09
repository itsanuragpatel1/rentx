# API reference

Base URL: `http://localhost:4000/api`. Protected routes require `Authorization: Bearer <JWT>`. JSON errors use `{ "error": "..." }`; validation errors may include `details`. Resource IDs are MongoDB ObjectIds.

## Health and identity

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | Public | API health |
| POST | `/auth/register` | Public | Create renter/owner account and send email verification OTP |
| POST | `/auth/login` | Public | Email/password sign-in for verified accounts |
| POST | `/auth/otp/resend` | Public | Resend an account-verification code |
| POST | `/auth/otp/verify` | Public | Verify registration code and return a JWT |
| POST | `/auth/otp/login` | Public | Send one-time sign-in code to an eligible account |
| POST | `/auth/otp/login/verify` | Public | Verify passwordless sign-in code and return a JWT |
| GET | `/auth/me` | Signed in | Read the current member |
| GET | `/auth/google` | Public | Begin Google OAuth when configured |
| GET | `/auth/google/callback` | OAuth callback | Finish Google sign-in |
| POST | `/auth/admin/bootstrap` | One-time setup key | Create the first admin, only when none exists |
| GET | `/auth/kyc` | Signed in | Read own KYC status (never returns document URL) |
| POST | `/auth/kyc` | Signed in | Submit private JPEG/PNG/WebP KYC image as multipart `document` |

Register body: `{ "name": "Alex Morgan", "email": "alex@example.com", "password": "at-least-8-characters" }`. OTP requests use `{ "email": "alex@example.com" }`; verification adds `{ "code": "123456" }`.

## Listings and uploads

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/listings` | Public | Search approved listings with `search`, `city`, `category`, `page`, and `limit` query parameters |
| GET | `/listings/:id` | Public | Listing detail |
| GET | `/listings/:id/reviews` | Public | Listing reviews and rating summary |
| POST | `/listings` | Signed in + approved KYC | Submit listing for admin review |
| GET | `/listings/mine` | Signed in | Read own listings and review notes |
| PATCH | `/listings/:id` | Listing owner | Edit a non-approved listing and resubmit it |
| POST | `/uploads/listing` | Signed in | Upload a public listing photo as multipart `image` |
| POST | `/uploads/evidence` | Signed in | Upload authenticated/private evidence image as multipart `image` |

Listing body fields: `title`, `description`, `category`, `pricePerDay`, `deposit`, `city`, `address`, and optional `images` (`[{ "url": "...", "publicId": "..." }]`). Listing categories are `electronics`, `tools`, `outdoor`, `home`, `events`, `vehicles`, and `other`.

## Rentals

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| GET | `/bookings` | Signed in | Read bookings where member is renter or owner (admins can read all) |
| POST | `/bookings` | Signed in + approved KYC | Request a listing for a date interval |
| GET | `/bookings/:id` | Booking participant/admin | Read private booking |
| POST | `/bookings/:id/decision` | Listing owner | Approve or decline `{ "action": "approve" \| "decline" }` |
| POST | `/bookings/:id/cancel` | Booking participant | Cancel an unpaid request before it enters the rental lifecycle |
| POST | `/bookings/:id/pay` | Renter | Record simulated payment and return a one-time pickup OTP |
| POST | `/bookings/:id/pickup-code` | Renter | Replace and resend an expired or misplaced pickup OTP |
| POST | `/bookings/:id/pickup` | Owner | Verify `{ "otp": "123456", "note": "..." }` and activate rental |
| POST | `/bookings/:id/return-request` | Renter | Start/renew return handoff and return one-time OTP |
| POST | `/bookings/:id/return` | Owner | Verify return `{ "otp": "123456", "note": "..." }`, complete rental, release deposit |
| POST | `/bookings/:id/evidence/pickup` | Booking participant | Upload private pickup evidence |
| POST | `/bookings/:id/evidence/return` | Booking participant | Upload private return evidence |
| POST | `/bookings/:id/disputes` | Booking participant | Open a dispute with reason and optional evidence URLs |
| POST | `/bookings/:id/reviews` | Renter after completion | Submit a 1–5-star review |
| GET | `/bookings/:id/recovery-report.pdf` | Booking participant/admin | Download the incident PDF after a recovery case opens |

Booking body: `{ "listingId": "<id>", "startAt": "<ISO date>", "endAt": "<ISO date>" }`. Rental intervals are half-open: adjacent bookings are allowed, overlapping intervals are rejected. Requested, approved, confirmed, active, return-requested, overdue, and disputed bookings block overlapping dates. A listing lock serializes availability checks for concurrent requests.

## Admin and support

All `/admin` routes require a JWT with the `admin` role.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/admin/metrics` | Database-derived marketplace totals |
| GET | `/admin/listings` | Pending listings |
| PATCH | `/admin/listings/:id` | Approve/reject listing with optional review note |
| GET | `/admin/kyc` | Pending KYC applications with private signed image URL |
| PATCH | `/admin/kyc/:id` | Approve/reject private identity review |
| GET | `/admin/disputes` | Open disputes and booking participants |
| PATCH | `/admin/disputes/:id` | Resolve dispute and split recorded deposit |
| GET | `/admin/recovery` | Recovery-case queue |
| GET | `/admin/support` | Unresolved support queue |
| PATCH | `/admin/support/:id` | Reply and mark ticket in progress/resolved |
| PATCH | `/admin/users/:id/status` | Disable/enable a non-admin account |
| GET/POST | `/support` | List or create own support tickets |
| GET | `/support/:id` | Read own support ticket |
| GET | `/notifications` | List own in-app notifications |
| PATCH | `/notifications/:id/read` | Mark one notification as read |
| POST | `/notifications/read-all` | Mark all own notifications as read |

## Operational behavior

- Uploads require Cloudinary credentials. KYC and evidence use authenticated delivery; listing photos are public.
- OTP email requires working SMTP in production. In development, OTPs are logged and returned as `developmentOtp` for local testing, including when configured SMTP delivery fails. The frontend suppresses session-expired handling for public login, registration, and OTP requests.
- The payment endpoint is a persisted demo action, not a payment provider.
- Scheduled overdue monitoring opens recovery cases for active rentals or returns that remain unverified after the scheduled end.
