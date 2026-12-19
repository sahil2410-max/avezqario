# AVEZQARIO — Authentication Architecture & Production Security Audit

> **Mode:** Strictly **read-only** (no source files modified, no credentials touched, no deployments).
> **Date:** 2026-12-19 | **Project:** `gen-lang-client-0270011987` | **Database:** `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`

---

## 1. Confirmed Working Functionality (Verified Locally)
- **`server/customerOtp.ts` (`CustomerOtpManager`):** CSPRNG 6-digit OTPs (`crypto.randomInt`), 5-min TTL, HMAC-SHA256 hashing (no plaintext OTP on disk), `scrypt` password hashing, 5-attempt lockout, 60s resend cooldown, 5/15m IP & email rate limits, single-use consumption, atomic `.data/customer-otp.json` (`0600`) persistence, HTML-escaped branded OTP email template.
- **Unit tests:** `server/customerOtp.test.ts`, `server/adminAuth.test.ts`, `server/globalCommerce.test.ts`, `src/utils/customerAuth.test.ts` — **22/22 PASS**.
- **TypeScript & Vite build:** `tsc --noEmit` (`0` errors) and `vite build` (`520ms`).
- **Google OAuth client wiring:** `signInWithGoogle` (`prompt: 'select_account'`), `signInWithGoogleRedirect`, `handleGoogleRedirectResult`, and `auth/account-exists-with-different-credential` error handling are cleanly implemented in `src/lib/firebase.ts` and `src/App.tsx`. *(Not live-verified due to missing Authorized Domains / console access.)*
- **Admin OTP & Session Security:** Fail-closed `503` without `OTP_SECRET`/email, `ADMIN_SETUP_TOKEN`-gated setup, CSRF header + strict `Origin` checks, persistent `.data/admin-auth.json` revocations/lockouts.

---

## 2. Critical Defects Discovered

### C1. Frontend Is NOT Wired to `/api/auth/register/*` Yet
- **Files:** [src/components/CustomerAuthPanel.tsx](file:///d:/avezqario/src/components/CustomerAuthPanel.tsx), [src/App.tsx](file:///d:/avezqario/src/App.tsx), [src/lib/firebase.ts](file:///d:/avezqario/src/lib/firebase.ts)
- **Finding:** `CustomerAuthPanel.tsx` still calls Firebase client `registerWithEmail()` (`createUserWithEmailAndPassword` + `sendEmailVerification` link). It does **not** call `/api/auth/register/send-otp`, `/api/auth/register/resend-otp`, or `/api/auth/register/verify-otp`, and does **not** display a 6-digit OTP entry screen for customers.
- **Impact:** Customers currently get the Firebase verification link flow, not the newly built 6-digit email OTP flow.

### C2. Password Not Verified Against `verified.passwordHash` in `/api/auth/register/verify-otp`
- **File:** [server.ts](file:///d:/avezqario/server.ts) (`POST /api/auth/register/verify-otp`)
- **Finding:** `customerOtpManager.verifyChallenge()` returns `verified.passwordHash` (`scrypt`), yet `server.ts` passes `password: req.body?.password || undefined` straight into `adminAuth.createUser()` **without** calling `verifyCustomerPasswordScrypt(password, verified.passwordHash)`.
- **Impact:** A caller who submits `/send-otp` with Password A could submit `/verify-otp` with a blank or weak Password B, creating a passwordless or weak-password Firebase account (which would break subsequent `signInWithEmailAndPassword()`).
- **Required Fix:** Require `password` on `/verify-otp` and verify `verifyCustomerPasswordScrypt(password, verified.passwordHash)` before calling `adminAuth.createUser()`.

---

## 3. High & Medium Risks

| Severity | Finding | File / Area | Recommendation |
| :--- | :--- | :--- | :--- |
| **High** | `.data/customer-otp.json` is **not multi-instance safe** (no shared state across Cloud Run / multiple containers) | `server/customerOtp.ts` | Store OTP challenges and rate buckets in Firestore (with TTL policy) or Redis before horizontal scaling. |
| **High** | **Account enumeration** on `/api/auth/register/send-otp` (`HTTP 409 EMAIL_ALREADY_EXISTS`) | `server.ts` | Return a generic `200` message or enforce CAPTCHA / App Check if strict anti-enumeration is required. |
| **Medium** | **Partial failure recovery:** If `adminAuth.createUser()` succeeds and `adminDb.collection('users').doc(uid).set(...)` fails, no Firestore profile exists until lazy creation on login | `server.ts` | Return success with a logged warning (lazy hydration in `App.tsx` already recovers on first login), or wrap with retry. |
| **Medium** | **Missing Origin/App Check/CAPTCHA** on public `/api/auth/register/*` endpoints | `server.ts` | Add Firebase App Check or Cloudflare Turnstile/reCAPTCHA before exposing publicly to prevent email-bombing abuse. |
| **Medium** | **Live Firebase Auth & Email providers unconfigured** (no `.env`) | Local environment | Configure per [AUTH_OWNER_SETUP_GUIDE.md](file:///d:/avezqario/AUTH_OWNER_SETUP_GUIDE.md). |

---

## 4. Exact Missing Owner Configurations
1. `.env`: `OTP_SECRET` (32+ chars), `ADMIN_SETUP_TOKEN` (16+ chars), `RESEND_API_KEY` + `EMAIL_FROM` (or SMTP), `FIREBASE_SERVICE_ACCOUNT_JSON` (or `GOOGLE_APPLICATION_CREDENTIALS`).
2. Firebase Console (`gen-lang-client-0270011987`): Enable **Email/Password**, confirm **Google**, add **Authorized domains** (`localhost` + staging/prod).
3. Google Cloud Console: Verify OAuth consent screen publishing status and OAuth 2.0 Web Client origins/redirects.
4. Deploy hardened `firestore.rules` explicitly to `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`.

---

## 5. Real-World End-to-End Test Checklist (Once Owner Configures `.env` & Console)
- [ ] Fix **C1** (wire frontend OTP UI) and **C2** (enforce `verifyCustomerPasswordScrypt` on `/verify-otp`).
- [ ] Register new email → receive 6-digit OTP → verify → confirm `emailVerified: true` in Firebase Auth & `/users/{uid}` in named Firestore DB.
- [ ] Logout → sign in with `signInWithEmailAndPassword()` → refresh page → confirm session persists.
- [ ] Test wrong OTP (5 tries → lockout), expired OTP (5 min), reused OTP (`401`), resend cooldown (`429`), rate limit (`429`), and duplicate email (`409`).
- [ ] Test Forgot Password email reset.
- [ ] Test Google OAuth (new user, existing user, popup cancel, blocked popup redirect fallback).
- [ ] Test Admin login → 6-digit OTP → session cookie → logout.
