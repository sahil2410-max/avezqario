# AVEZQARIO — Firebase Admin SDK Readiness Report (Read-Only)

> **Date:** 2026-12-19 | **Mode:** Strictly read-only (no files edited, no secrets printed, no deployments).

## 1. Verification Summary

| Check | Verified Status | Evidence |
| :--- | :---: | :--- |
| **Firebase Admin Initialization (`server.ts`)** | **Code Ready / Uncredentialed** | `initAdminApp()` supports `FIREBASE_SERVICE_ACCOUNT_JSON` (`cert()`) or `GOOGLE_APPLICATION_CREDENTIALS`; otherwise falls back to `initializeApp({ projectId })` only (`hasFirebaseAdminCredentials = false`). |
| **Service Account Configuration** | **MISSING** | `.env` exists: `False`; `FIREBASE_SERVICE_ACCOUNT_JSON` set: `False`; `GOOGLE_APPLICATION_CREDENTIALS` set: `False`; live `/api/admin/auth/session` reports `firebaseBridgeConfigured: false`. |
| **Project ID Verification** | **PASS** | Matches `gen-lang-client-0270011987` across `.firebaserc`, `firebase-applet-config.json`, and `server.ts`. |
| **Named Firestore DB Verification** | **PASS** | `server.ts` calls `getFirestore(adminApp, firebaseConfig.firestoreDatabaseId)` → `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` (`asia-southeast1`), **not** `(default)`. |
| **OTP Collections Access (Firestore)** | **Not Initialized** | `adminDb` is `null` without service account credentials; Customer OTP currently uses single-instance `.data/customer-otp.json`. |
| **Firebase Auth Admin Status** | **Verify-Token Only** | `adminAuth.verifyIdToken()` works via public keys without IAM, but **`createUser()`, `getUserByEmail()`, and `createCustomToken()` cannot work** without service account credentials. |
| **Safe Handling of Missing Credentials** | **PASS** | `server.ts` fails closed with `HTTP 503` on `/api/auth/register/send-otp`, `/api/auth/register/verify-otp`, and `/api/admin/auth/firebase-token` (never fakes success). |

## 2. Missing Environment Variables (Names Only)
- `FIREBASE_SERVICE_ACCOUNT_JSON` *(or `GOOGLE_APPLICATION_CREDENTIALS`)*
- `OTP_SECRET`
- `ADMIN_SETUP_TOKEN` *(or `ADMIN_PASSWORD_HASH`)*
- `RESEND_API_KEY` + `EMAIL_FROM` *(or `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`)*

## 3. GO / NO-GO Verdict for Live Authentication Testing
### **NO-GO**
Live customer OTP signup, Firebase user creation, custom token minting, Admin OTP login, and server-side `'paid'` order updates cannot execute until the missing environment variables above are configured in `.env`.
