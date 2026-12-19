# AVEZQARIO — Final Authentication Report

> **Audit Date:** 2026-12-19 | **Project:** `gen-lang-client-0270011987` (existing Firebase project preserved)

---

## 1. Status Matrix

| Feature | Implemented | Locally Tested | Externally Verified | Blocker / Remaining Work |
| :--- | :---: | :---: | :---: | :--- |
| Customer Email/Password Signup | Yes | Yes (unit tests + TS/build) | **No** | Enable Email/Password in Firebase Console |
| Customer Email/Password Login | Yes | Yes (unit tests + TS/build) | **No** | Enable Email/Password in Firebase Console |
| Google Popup Login | Yes | Yes (error mapping + TS/build) | **No** | Confirm Authorized Domains & OAuth consent screen |
| Google Redirect Fallback | Yes | Yes (wiring + TS/build) | **No** | Test live redirect on browser |
| Email Verification & Resend | Yes | Yes (UI + full hydration fix) | **No** | Test live Firebase verification email |
| Customer Forgot Password | Yes | Yes (UI + non-enumerating copy) | **No** | Test live Firebase password reset email |
| Customer Logout & Persistence | Yes | Yes (SDK wiring + TS/build) | **No** | Verify live browser refresh persistence |
| Checkout Auth Gate (No Auto-Popup) | Yes | Yes (code audit + TS/build) | **No** | Verify interactively in Chrome |
| Admin Password + Email OTP | Yes | Yes (unit tests + HTTP 403/503) | **No** | Configure `OTP_SECRET` + Resend/SMTP in `.env` |
| Admin Provisioning (`ADMIN_SETUP_TOKEN`) | Yes | Yes (unit tests + HTTP 403) | **No** | Set `ADMIN_SETUP_TOKEN` or `ADMIN_PASSWORD_HASH` |
| Admin Custom Token Bridge | Yes | Yes (endpoint 401 + client wiring) | **No** | Set `FIREBASE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS` |
| Admin Persistent Revocation & Logout | Yes | Yes (restart persistence test) | **No** | Test HTTPS cookie clearing in production |

---

## 2. Customer Authentication Architecture
- **Files:** `src/lib/firebase.ts`, `src/utils/customerAuth.ts`, `src/components/CustomerAuthPanel.tsx`, `src/components/AccountView.tsx`, `src/components/CheckoutView.tsx`, `src/App.tsx`
- **Functions:** `configureAuthPersistence`, `registerWithEmail`, `signInWithEmail`, `signInWithGoogle` (`prompt: 'select_account'`), `signInWithGoogleRedirect`, `handleGoogleRedirectResult`, `sendVerificationEmail`, `resendVerificationEmail`, `reloadCurrentUser`, `resetCustomerPassword`, `signOutUser`, `signInAdminWithCustomToken`.
- **Verification Flow Fix:** Both `onAuthStateChanged` and `handleRefreshVerification` now call the shared `hydrateVerifiedUserData(currentUser)` function so verifying an email immediately hydrates profile, saved addresses, sorted orders, and admin collections without requiring a manual page reload.
- **No unsafe account linking:** `auth/account-exists-with-different-credential` surfaces clear guidance to sign in with the existing provider first.
- **No auto-popup at checkout:** Submitting checkout while logged out/unverified reveals `<CustomerAuthPanel compact />` inline while preserving cart and form state.

---

## 3. Admin Authentication Architecture
- **Flow:** `Email + Password (scrypt)` → `CSPRNG 6-digit OTP` → `Email Delivery (Resend/SMTP)` → `OTP Verification (5 min TTL, 5 max attempts, 60s resend cooldown, single-use)` → `HMAC-SHA256 HttpOnly Cookie (avezqario_admin_session)` → Optional Firebase Custom Token Bridge (`POST /api/admin/auth/firebase-token`).
- **Fail-Closed Policy:** Express `/api/admin/auth/login` returns `HTTP 503` whenever `OTP_SECRET` (≥ 32 chars) or email delivery (Resend/SMTP) is missing. Plaintext OTPs are never returned or logged.
- **First-Time Provisioning:** `POST /api/admin/auth/setup` requires a constant-time verified `ADMIN_SETUP_TOKEN` (≥ 16 chars) and locks permanently once a password hash exists.
- **Firestore Authorization (`firestore.rules`):** Grants admin access to server-minted `request.auth.token.admin == true` custom claims **or** verified `shiventerprise.business@gmail.com` **or** `/admins/{uid}`. No `localStorage` flag is ever trusted.
- **Cloud Functions (`functions/index.js`):** Aligned with Firestore-backed brute-force lockout (`adminLoginAttempts`), `cross-site` CSRF check, and HTTPS-aware cookie flags.
