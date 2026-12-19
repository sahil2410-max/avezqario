# AVEZQARIO — Authentication Owner Setup Guide

> **Project ID:** `gen-lang-client-0270011987`
> **Named Firestore DB:** `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` (`asia-southeast1`)
> **Never share personal passwords or commit `.env` / service-account JSON files.**

## 1. Required Environment Variables (`.env`)
Copy `.env.example` to `.env` in `D:\avezqario` and populate:
```bash
# Generate locally with:
# node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
OTP_SECRET=<64-hex-char-random-secret>
ADMIN_SETUP_TOKEN=<32-plus-char-random-secret>
APP_URL=http://localhost:3000

# Email provider (choose Resend OR SMTP — required for BOTH Admin & Customer 6-digit OTPs)
RESEND_API_KEY=<sending-only-resend-key>
EMAIL_FROM=AVEZQARIO <noreply@yourdomain.com>
# OR SMTP:
# EMAIL_HOST=smtp.gmail.com
# EMAIL_PORT=587
# EMAIL_USER=...
# EMAIL_PASSWORD=<app-password>

# Firebase Admin SDK (required for Customer OTP account activation, Admin custom token bridge & server-side paid order updates)
FIREBASE_SERVICE_ACCOUNT_JSON=<minified-service-account-json>
# OR: GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/service-account.json
```

## 2. Firebase Console Configuration
1. **Authentication → Sign-in method:** Enable **Email/Password** and confirm **Google** is enabled.
2. **Authentication → Settings → Authorized domains:** Add `localhost`, `127.0.0.1` (if used), staging URL, and production domain.
3. **Google Cloud Console → OAuth consent screen & Credentials:** Verify publishing status (Testing vs Production) and allowed JavaScript origins / redirect URIs (`https://<authDomain>/__/auth/handler`).
4. **Firestore Rules:** Review and deploy local `firestore.rules` explicitly to `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` (after exporting a backup).

## 3. End-to-End Smoke Test After Owner Config
1. Start `npm run dev` → open `http://localhost:3000/account`.
2. Test `POST /api/auth/register/send-otp` → receive 6-digit email → verify OTP → confirm Firebase Auth user created with `emailVerified: true` and `/users/{uid}` profile saved.
3. Test wrong OTP, expired OTP, reused OTP, duplicate email (`409`), and resend cooldown (`429`).
4. Test email/password login, password reset email, Google Sign-In, refresh persistence, and logout.
5. Test Admin login → 6-digit OTP email → session cookie → logout.
