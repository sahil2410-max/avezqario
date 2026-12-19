# AVEZQARIO — Final Security Verification

- **Dependency Audit (`bun audit`):** **0 vulnerabilities** across 501 packages.
- **Public Exposure:** All 35 backup files removed from `public/assets/aistudio/` → `.aistudio/legacy_public_backup/`. Live HTTP requests return SPA HTML (`apiKey=False`, `rules_version=False`).
- **Admin Login & Setup:** Mandatory 6-digit email OTP (fail-closed `503` without `OTP_SECRET`/email); `ADMIN_SETUP_TOKEN` required on `/api/admin/auth/setup` (`403` when missing/invalid); hashed revocations, lockouts, OTP challenges, and reset tokens persisted atomically to `.data/admin-auth.json` (`0600`).
- **CSRF & Headers:** `X-Requested-With: AVEZQARIO-Admin` + strict `Origin` validation (`403` on missing header); `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **Payments & Orders:** `firestore.rules` blocks client-created `paymentStatus: 'paid'`; `/api/payments/verify` validates HMAC-SHA256, amount/currency, ownership (`403`), and replay (`409`); transitions orders to `'paid'` server-side only when Admin SDK is configured.
- **Uploads & Email:** Magic-byte verification (`JPEG/PNG/WebP/AVIF/MP4/WebM`), CSRF check on `/api/uploads/image`, rate limits (`5/15m` IP, `60/hr` global) on `/api/reviews/upload`, and Firestore ownership check on `/api/emails/order-confirmation`.
- **Remaining Risks:** Deploy updated `firestore.rules`, configure Firebase Admin credentials, add Razorpay webhook for browser-drop recovery, migrate hardcoded admin email fallback to custom claims/`/admins/{uid}`, and replace `.data/` file persistence if scaling horizontally.
