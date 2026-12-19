# AVEZQARIO — Final Deployment Guide

## 1. Local Execution
```bash
bun install --frozen-lockfile
cp .env.example .env   # populate secrets; never commit .env
npm run dev            # http://localhost:3000
```

## 2. Production Build & Start
```bash
npm run build
NODE_ENV=production npm start
```
*(PowerShell: `$env:NODE_ENV='production'; npm start`)*

## 3. Firebase Deployment (Project Owner)
```bash
firebase deploy --only firestore:rules
# Optional Cloud Functions (after setting Firebase Secret Manager secrets):
firebase deploy --only functions
```

## 4. Environment & Infrastructure Checklist
- Generate secrets: `OTP_SECRET` (32+ bytes hex) and `ADMIN_SETUP_TOKEN` (16+ bytes hex; remove after setup or use `ADMIN_PASSWORD_HASH`).
- Configure **Resend** (`RESEND_API_KEY` + `EMAIL_FROM`) or **SMTP** (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`).
- Configure **Firebase Admin SDK** (`FIREBASE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS`).
- Configure **Razorpay** test-mode keys for staging; live keys only after full verification + webhook handler.
- **Persistent storage warning:** `.data/admin-auth.json` and `.data/payment-intents.json` work on single-instance persistent disks only. Use Firestore (as in `functions/index.js`) or Redis before horizontally scaling.
- Set `NODE_ENV=production` and `APP_URL=https://yourdomain.com` behind HTTPS.
