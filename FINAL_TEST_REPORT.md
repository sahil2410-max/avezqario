# AVEZQARIO — Final Test Report

> **Test Date:** 2026-12-19 | **Environment:** Windows, Node.js `v26.2.0`, Bun `1.4.4`, npm `10.9.9`

---

## 1. Automated Test & Build Results

| Suite / Command | Passed | Failed | Skipped | Exit Code | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| TypeScript (`npm run lint` / `tsc --noEmit`) | PASS | 0 | 0 | `0` | Zero errors |
| ESLint (`npx eslint firestore.rules`) | PASS | 0 | 0 | `0` | Zero rule warnings/errors |
| Root Unit & Security Tests (`npx tsx --test server/*.test.ts src/utils/*.test.ts`) | **60** | **0** | **0** | `0` | Ran in `850.5ms` |
| Cloud Functions Unit Tests (`node --test functions/*.test.js`) | **7** | **0** | **0** | `0` | Ran in `163.2ms` |
| Vite Production Build (`npm run build`) | PASS | 0 | 0 | `0` | Built in `514ms` (1 pre-existing chunk size warning: `1,604.34 kB`) |

**Total Automated Unit Tests:** **67 passed, 0 failed, 0 skipped.**

---

## 2. Live HTTP & Security Probe Results (`http://localhost:3000`)

| Probe | Status | Observed Result |
| :--- | :---: | :--- |
| `GET /api/health` | **PASS** | `HTTP 200` (`ok: true`, `razorpayConfigured: false`, `emailConfigured: false`) |
| `GET /api/admin/auth/session` | **PASS** | `HTTP 200` (`authenticated: false`, `setupRequired: true`, `setupTokenConfigured: false`, `otpSecretConfigured: false`, `emailConfigured: false`, `firebaseBridgeConfigured: false`) |
| `GET /api/payments/config` | **PASS** | `HTTP 200` (`configured: false`, `internationalConfigured: false`, `currency: INR`) |
| `GET /api/global/config` | **PASS** | `HTTP 200` (`fxSource: live_api`, `payments.configured: false`, `shipping.shiprocketConfigured: false`) |
| `POST /api/admin/auth/login` (missing CSRF header) | **PASS** | `HTTP 403` |
| `POST /api/admin/auth/login` (CSRF + missing `OTP_SECRET`) | **PASS** | `HTTP 503` (fail closed) |
| `POST /api/admin/auth/setup` (missing `ADMIN_SETUP_TOKEN`) | **PASS** | `HTTP 403` |
| `POST /api/admin/auth/firebase-token` (unauthenticated) | **PASS** | `HTTP 401` |
| `POST /api/payments/create-order` (unauthenticated) | **PASS** | `HTTP 401` |
| `POST /api/payments/verify` (unauthenticated) | **PASS** | `HTTP 401` |
| `POST /api/emails/order-confirmation` (unauthenticated) | **PASS** | `HTTP 401` |
| `POST /api/uploads/image` (unauthenticated) | **PASS** | `HTTP 401` |
| `GET /assets/aistudio/firebase-applet-config_2db7a218.json` | **PASS** | Returns SPA `text/html` fallback (`apiKey=False`) |
| `GET /assets/aistudio/firestore_74c38a2d.rules` | **PASS** | Returns SPA `text/html` fallback (`rules_version=False`) |

---

## 3. Not Tested / Blocked by Environment or External Credentials

| Scenario | Classification | Reason |
| :--- | :--- | :--- |
| Interactive browser DOM, clicks, & console checks | **Not Tested (Environment Blocker)** | Chrome remote debugging unavailable (`DevToolsActivePort` not found at `C:\Users\Nil\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`) |
| Live Firebase Email/Password signup, login, verification, reset | **Blocked (External Config)** | Requires Firebase Console Email/Password provider enabled |
| Live Google OAuth popup & redirect login | **Blocked (External Config)** | Requires Authorized Domains & interactive browser login |
| Live Admin 6-digit OTP & password reset emails | **Blocked (Missing `.env`)** | `OTP_SECRET` and Resend/SMTP credentials not configured |
| Live Razorpay order creation, payment capture, & server order `paid` update | **Blocked (Missing `.env`)** | Razorpay test keys & Firebase Admin service account not configured |
| Live Firestore rule deployment | **Blocked (Console/CLI Auth)** | Must be deployed by project owner (`firebase deploy --only firestore:rules`) |
