# AVEZQARIO — Final Setup Guide (Local & Production)

> **No credentials or secrets are included in this file.** Follow each section to take AVEZQARIO from local verification to live production operation.

## 1. Local Development Quickstart
```bash
bun install --frozen-lockfile
cp .env.example .env
# Populate required variables below, then:
npm run dev
# App URL: http://localhost:3000
```

## 2. Generate Local/Server Secrets
```bash
node -e "console.log('OTP_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('ADMIN_SETUP_TOKEN=' + require('crypto').randomBytes(24).toString('hex'))"
```

## 3. Required `.env` Variables (Names Only)
- **Admin Auth & OTP:** `OTP_SECRET` (min 32 chars), `ADMIN_EMAIL` (optional override), `ADMIN_SETUP_TOKEN` (min 16 chars; remove after setup) *or* `ADMIN_PASSWORD_HASH` (`scrypt$salt$hash`), `APP_URL=http://localhost:3000`, `ALLOWED_ADMIN_ORIGINS` (optional).
- **Email Delivery (choose one):**
  - Resend (recommended; works with Express & Cloud Functions): `RESEND_API_KEY`, `EMAIL_FROM`.
  - SMTP (Express only): `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`, `EMAIL_FROM` (optional).
- **Firebase Admin SDK (enables server-side `'paid'` order updates & custom token bridge):** `FIREBASE_SERVICE_ACCOUNT_JSON` *or* `GOOGLE_APPLICATION_CREDENTIALS`.
- **Payments (test mode recommended locally):** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_INTERNATIONAL_APPROVED=false`, `RAZORPAY_APPROVED_CURRENCIES`.
- **Optional Integrations:** `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`, `GEMINI_API_KEY`, `ADMIN_NOTIFICATION_EMAIL`.

## 4. Firebase Console Actions (Project Owner)
1. **Authentication → Sign-in method:** Enable **Email/Password** and confirm **Google** is enabled.
2. **Authentication → Settings → Authorized domains:** Add `localhost`, `127.0.0.1` (if used), staging URL, and production domain.
3. **Authentication → Templates:** Customize verification & password reset templates.
4. **Google Cloud Console → OAuth consent screen & Credentials:** Verify publishing status (Production vs Testing) and allowed JS origins / redirect URIs.
5. **Deploy hardened Firestore Rules:**
   ```bash
   firebase deploy --only firestore:rules
   ```
6. **Optional Cloud Functions Deployment:** Configure Firebase Secret Manager secrets (`OTP_SECRET`, `RESEND_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`) and run:
   ```bash
   firebase deploy --only functions
   ```
7. **Admin Provisioning:** Create the admin account in Firebase Auth (verified email) or seed `/admins/{uid}` in the named Firestore database.

## 5. Production Run Commands
```bash
npm run build
NODE_ENV=production npm start
```
On PowerShell:
```powershell
npm run build
$env:NODE_ENV='production'; npm start
```

See also [AUTHENTICATION_SETUP_REQUIRED.md](file:///d:/avezqario/AUTHENTICATION_SETUP_REQUIRED.md) for extended background details.
