# AVEZQARIO — Final Security Audit Report

> **Audit Date:** 2026-12-19 | **Scope:** Full codebase, Express APIs, Cloud Functions, Firestore rules, file uploads, payments, and live HTTP probes on `http://localhost:3000`.

---

## 1. Vulnerabilities Fixed & Verified

| Severity | Finding | Status | Verification |
| :--- | :--- | :--- | :--- |
| **Critical** | 35 backup/config files in `public/assets/aistudio/` exposed via HTTP | **FIXED** | Moved to `.aistudio/legacy_public_backup/`; confirmed `dist/assets/aistudio` absent and HTTP returns SPA shell (`apiKey=False`, `rules_version=False`) |
| **Critical** | Express `/api/admin/auth/login` bypassed mandatory 6-digit email OTP | **FIXED** | Restored full OTP challenge; returns `HTTP 503` when `OTP_SECRET`/email unset |
| **Critical** | Unprotected `/api/admin/auth/setup` allowed anonymous admin password takeover | **FIXED** | Requires `ADMIN_SETUP_TOKEN` (≥ 16 chars); live probe returns `HTTP 403` |
| **High** | CSRF bypass when `Origin` / `Sec-Fetch-Site` omitted | **FIXED** | Enforced `X-Requested-With: AVEZQARIO-Admin` + strict prod `Origin` checks; live probe returns `HTTP 403` |
| **High** | In-memory admin security state lost on server restart | **FIXED** | Persisted hashed revocations, lockouts, OTP challenges, and reset tokens atomically to `.data/admin-auth.json` (`0600`); unit-tested across restart |
| **High** | Client-side order creation allowed self-declaring `paymentStatus: 'paid'` | **FIXED** | `firestore.rules` restricts client `create` to `paymentStatus == 'pending'`; `/api/payments/verify` transitions orders to `'paid'` server-side only after cryptographic verification + ownership check |
| **High** | Duplicate/replayed Razorpay payment verification accepted | **FIXED** | Persisted payment intents & verified payment IDs to `.data/payment-intents.json` (`0600`); replay returns `HTTP 409` (unit-tested) |
| **High** | Silent fake-success mutations in Admin Studio when `!firestoreAdminLinked` | **FIXED** | All admin Firestore mutation handlers now reject honestly with error toasts & thrown errors |
| **Medium** | `/api/emails/order-confirmation` lacked order ownership check | **FIXED** | Verifies referenced Firestore order belongs to caller via caller's Firebase ID token (`userId` + `customerEmail`) |
| **Medium** | Upload endpoints trusted MIME header only; weak rate limiting | **FIXED** | Added magic-byte signature validation (`JPEG/PNG/WebP/AVIF/MP4/WebM`), CSRF check on admin upload, and tighter rate limits (5/15m IP, 60/hr global) on review uploads |
| **Medium** | Cloud Functions lacked brute-force lockout & HTTPS-aware cookie flags | **FIXED** | Added `adminLoginAttempts` Firestore lockout, `sec-fetch-site: cross-site` check, and HTTP/HTTPS-aware cookie attributes |
| **Low** | Missing HTTP security headers | **FIXED** | Verified live: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` |

---

## 2. Remaining Security Risks (Require Owner Action / Production Infra)

1. **Firestore Rules Not Yet Deployed:** The hardened `firestore.rules` (blocking client `paymentStatus: 'paid'` and accepting `token.admin == true`) passes local ESLint, but must be deployed to Firebase (`firebase deploy --only firestore:rules`).
2. **No Firebase Admin Service Account Configured:** Until `FIREBASE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS` is set, `/api/payments/verify` cannot update orders to `'paid'` in Firestore (they stay `'pending'`) and `/api/admin/auth/firebase-token` returns `HTTP 503`.
3. **Hardcoded Admin Email Fallback:** `shiventerprise.business@gmail.com` remains in `firestore.rules`, `src/lib/firebase.ts`, `server/adminAuth.ts`, and `functions/otpService.js` to avoid locking out the legitimate owner before custom claims are provisioned.
4. **Public Review Media Upload Endpoint:** `/api/reviews/upload` remains unauthenticated by design for guest reviewers (mitigated by magic-byte inspection and rate limits). Consider adding Firebase App Check or requiring signed-in reviewers if abused.
5. **Public `GET /discounts/{id}` in `firestore.rules`:** Kept readable for checkout promo lookup; ensure discount IDs remain non-sequential or move lookup server-side.
6. **File-Backed `.data/` Persistence:** Safe for single-instance deployment; multi-instance cloud hosting should migrate session revocations, lockouts, OTP challenges, and payment intents to Firestore or Redis.
