# Marketplace workflow and operational boundaries

## Account and identity

Registration creates one account with both `renter` and `owner` roles. Email is trimmed and normalized to lowercase. Email is verified by a short-lived OTP before password sign-in; a verified member can also request a passwordless OTP. In development, OTPs are printed to the API console and returned in the response even if SMTP is unavailable or rejects delivery. Production requires working SMTP and never returns OTPs in API responses. Invalid login credentials do not invalidate or clear an existing session; only unauthorized responses from authenticated API requests do. Google OAuth is optional and requires a Google-verified email. The first admin is created only through `/api/auth/admin/bootstrap` when an `ADMIN_BOOTSTRAP_KEY` exists and no admin account exists.

KYC is manually reviewed. The member uploads an image to authenticated Cloudinary storage; the document URL and public ID are excluded from normal user queries and JSON serialization. Admins can read pending documents from the admin queue. KYC status is visible to the member. Approved KYC is required before listing or booking.

## Listing and booking lifecycle

Owners submit a listing after KYC approval. Listings remain hidden until an admin approves them. Editing an unapproved listing sends it back through review. A renter selects dates and requests the listing; the owner approves or declines. Approved requests block those dates until completed or cancelled.

Availability uses an atomic temporary lock on the listing. While holding that lock, the API checks every blocking booking interval and persists the new request. Locks are released in a `finally` block and stale locks expire. The booking time window is half-open (`startAt <= time < endAt`) so one handoff may begin when a prior one ends.

After owner approval, the renter records a simulated payment. The API persists the amount, deposit, method, timestamp, and reference. No funds are charged, held, or refunded. A one-time pickup code is shared with the renter, who gives it to the owner at pickup. The owner verifies it to activate the rental. Both participants can upload private condition photos.

The renter requests a return and receives a new one-time code to show the owner. The owner verifies the code and completes the booking; the system records the deposit as returned to the renter. Expired return codes can be renewed. If an active rental or pending return remains unverified beyond its end time, a scheduled job opens a recovery case and notifies both participants.

## Disputes and evidence

Either booking participant can open a dispute while the rental is active, awaiting return, overdue, or completed. Opening a dispute blocks the booking from ordinary completion. An administrator records a resolution and a non-negative amount to release to the owner; the remainder is recorded for the renter. The amount cannot exceed the deposit recorded on the booking. Evidence uploads are authenticated Cloudinary assets and booking access is restricted to the two participants and admins.

Recovery PDFs are generated from saved booking, participant, and evidence-note records. They are operational summaries, not legal determinations. Support can review open disputes, recovery cases, and tickets. Reviews can only be created by the renter for a completed booking, with a unique database constraint per booking.

## Production integration checklist

- Configure Atlas/MongoDB replica set, strong JWT/admin secrets, TLS, allowed client origin, SMTP, Cloudinary, and Google OAuth as applicable. Dispute creation/settlement use MongoDB transactions.
- Replace the simulated payment path with a real provider, signed webhooks, idempotency, ledger records, reconciliation, and refund/deposit handling before accepting money.
- Review KYC retention, consent, deletion, regional privacy rules, access logs, signed asset URL lifetimes, and incident-response policy before real document collection.
- Configure monitoring for the API, database connectivity, cron execution, email delivery, and failed Cloudinary uploads. The current scheduler runs in the API process.
- Select a geocoding/map provider if location-radius discovery is required; current public search is text/category/city based.
- Run integration and end-to-end tests against a non-production database and provider accounts before deployment. The included test suite is intentionally limited to isolated date/overlap business rules.
