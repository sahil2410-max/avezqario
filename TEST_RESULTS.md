# AVEZQARIO — Verification & Test Results

> **Execution Date:** 2026-12-19 | **Runtime:** Node.js `v26.2.0`, Bun `1.4.4`, npm `10.9.9`
>
> All external-service integrations (live Google OAuth, live Firebase Email/Password, live SMTP/Resend delivery, live Razorpay capture, live Admin Firestore writes) are **honestly marked unverified** where credentials/console access were unavailable.

## 1. Automated Checks Summary

| Check | Command | Exit Code | Result |
| :--- | :--- | :---: | :--- |
| TypeScript Type Check | `npm run lint` (`tsc --noEmit`) | `0` | **PASS** — zero type errors |
| Firestore Rules Lint | `npx eslint firestore.rules` | `0` | **PASS** — zero security rule warnings/errors |
| Root Unit & Security Tests | `npx tsx --test server/*.test.ts src/utils/*.test.ts` | `0` | **PASS** — `60 / 60` passed (2.51s) |
| Cloud Functions Unit Tests | `node --test functions/otpService.test.js functions/globalService.test.js` | `0` | **PASS** — `7 / 7` passed (0.51s) |
| Vite Production Build | `npm run build` | `0` | **PASS (with 2 warnings)** — built `dist/` in 1.30s |
| Backup Exposure Check (disk) | `Test-Path dist/assets/aistudio` & `Test-Path public/assets/aistudio` | `0` | **PASS** — `False` / `False` |

### Build Warnings Observed
1. `vite.config.ts:22:40`: `__dirname` deprecation warning under Vite 8 native `configLoader` (pre-existing).
2. `dist/assets/index-CfPKhhob.js` (`1,599.38 kB`, gzip `434.47 kB`): single-chunk size warning > 500 kB (pre-existing; recommend route/admin code-splitting later).

## 2. Authentication & Security Test Coverage (Verified Locally)

### Customer Auth Helpers (`src/utils/customerAuth.test.ts` — 5 tests, all PASS)
- Email normalization & strict format validation
- Password strength enforcement (min 8 chars, uppercase, lowercase, number)
- Registration validation (name, email, password, confirm match)
- Login required field validation
- Firebase error mapping (`auth/email-already-in-use`, `auth/invalid-credential`, `auth/weak-password`, `auth/popup-blocked` + redirect suggestion, `auth/popup-closed-by-user`, `auth/unauthorized-domain`, `auth/account-exists-with-different-credential`, `auth/operation-not-allowed`, `auth/network-request-failed`)

### Admin Auth & Persistence (`server/adminAuth.test.ts` — 8 tests, all PASS)
- `ADMIN_SETUP_TOKEN` required (missing token → `403`, wrong token → `403`, valid token → succeeds, second claim → `403`)
- Case-insensitive admin email allowlist & weak password rejection
- Wrong password denial & 5-failure brute-force lockout (`429`) + expiry reset
- 6-digit OTP max 5 attempts, 5-min expiry, single-use replay denial, 60s resend cooldown (`429`)
- Forgot-password OTP purpose isolation, reset token single-use, session version revocation
- `OTP_SECRET` enforcement (refuses OTP generation & validation when unset)
- Strict CSRF validation (blocks cross-origin, blocks missing `Origin` in prod, blocks missing `X-Requested-With: AVEZQARIO-Admin`, allows same-origin proxy & `APP_URL`)
- **Restart persistence verified:** revoked session tokens, brute-force lockouts, and hashed OTP challenges persist across `AdminAuthManager` restarts in `.data/admin-auth.json` without storing plaintext OTPs

### Payment Security (`server/globalCommerce.test.ts` — 6 tests, all PASS)
- Authoritative server-side catalog pricing & unknown SKU rejection
- Manual country pricing & disabled market SKU blocking
- Proxy country detection & `autoDetectCountry=false`
- Razorpay international capability gating
- Firestore value decoder
- **Invalid HMAC signature (`400`), cross-user order verification (`403`), and duplicate/replayed payment verification (`409`) rejected**

## 3. Live HTTP Security Probes (`http://localhost:3000`)

| Probe | Expected | Actual | Result |
| :--- | :---: | :--- | :---: |
| `GET /api/admin/auth/session` | `200` with honest flags | `200` (`setupRequired: true`, `setupTokenConfigured: false`, `otpSecretConfigured: false`, `emailConfigured: false`, `firebaseBridgeConfigured: false`) | **PASS** |
| Security Headers on `/api/health` | Standard hardening headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()` | **PASS** |
| `POST /api/admin/auth/login` (no CSRF header) | `403` | `HTTP 403` | **PASS** |
| `POST /api/admin/auth/login` (same-origin + CSRF, missing `OTP_SECRET`) | `503` (fail closed) | `HTTP 503` | **PASS** |
| `POST /api/admin/auth/setup` (no `ADMIN_SETUP_TOKEN`) | `403` | `HTTP 403` | **PASS** |
| `POST /api/admin/auth/firebase-token` (unauthenticated) | `401` | `HTTP 401` | **PASS** |
| `POST /api/emails/order-confirmation` (unauthenticated) | `401` | `HTTP 401` | **PASS** |
| `GET /assets/aistudio/firebase-applet-config_2db7a218.json` | No JSON config leaked | `text/html` SPA fallback (`Contains apiKey: False`) | **PASS** |
| `GET /assets/aistudio/firestore_74c38a2d.rules` | No rules file leaked | `text/html` SPA fallback (`Contains rules_version: False`) | **PASS** |

## 4. Not Verified Externally (Blocked by Missing Console Access / `.env`)

- Live Firebase **Email/Password** signup, email delivery, verification click, login, and password reset emails
- Live **Google OAuth** popup and redirect flows against Firebase Authorized Domains
- Live **Admin Email OTP** delivery through Resend or SMTP
- Live **Firebase Admin SDK** custom token minting & `verifiedPayments` Firestore writes
- Live **Razorpay** test-mode order creation, checkout capture, and signature verification
- Live deployment of updated `firestore.rules` (linted locally; not deployed remotely)
