# AVEZQARIO — Final Integration Report

| Integration | Code Status | Local Verification | External Verification | Missing Credentials / Action |
| :--- | :---: | :---: | :---: | :--- |
| **Firebase Auth (Email/Password)** | Complete | Unit-tested + Chromium UI validation | **Blocked** | Enable Email/Password in Firebase Console |
| **Firebase Auth (Google OAuth)** | Complete | Error mapping + redirect wiring | **Blocked** | Confirm Authorized Domains & OAuth consent screen |
| **Cloud Firestore (Named DB)** | Complete | Rules ESLint PASS | **Blocked** | Deploy updated `firestore.rules` |
| **Firebase Admin SDK Bridge** | Complete | Endpoint `401` unauth verified | **Blocked** | Set `FIREBASE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS` |
| **Express Admin OTP** | Complete | Unit tests + restart persistence + `403`/`503` probes | **Blocked** | Set `OTP_SECRET` + `ADMIN_SETUP_TOKEN` + Resend/SMTP |
| **Resend / SMTP Email** | Complete | Fail-closed `503` verified | **Blocked** | Set `RESEND_API_KEY` + `EMAIL_FROM` (or SMTP vars) |
| **Razorpay Payments** | Complete | HMAC/ownership/replay (`400`/`403`/`409`) tested | **Blocked** | Set Test-Mode `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` |
| **ExchangeRate-API (FX Rates)** | Complete | **PASS (`fxSource: live_api`)** | **PASS** | None (public endpoint) |
| **Shiprocket X** | Complete | Fallback verified (`shiprocketConfigured: false`) | **Blocked** | Optional: `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` |
| **Google Gemini AI Tools** | Complete | Unit tests PASS (`aiAssistant.test.ts`) | **Blocked** | Optional: `GEMINI_API_KEY` |
