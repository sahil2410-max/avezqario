# AVEZQARIO — Login & Signup Owner Actions Required

To move customer Login, Signup, Email Verification, Password Reset, and Google OAuth from **code-verified** to **live-verified**, the Firebase project owner (`gen-lang-client-0270011987`) must complete:

1. **Enable Email/Password Sign-In:**
   - Firebase Console → **Build → Authentication → Sign-in method** → enable **Email/Password** (Save).
2. **Verify Google Sign-In Provider:**
   - Confirm **Google** is enabled with public-facing name `AVEZQARIO` and a valid support email.
3. **Add Authorized Domains:**
   - Firebase Console → **Authentication → Settings → Authorized domains** → add `localhost`, `127.0.0.1` (if used), any staging domain, and your production domain.
4. **Verify Google OAuth Consent Screen & Client Origins:**
   - Google Cloud Console → **APIs & Services → OAuth consent screen** → publish from *Testing* to *Production* (or add QA test users).
   - **Credentials → OAuth 2.0 Client IDs** → confirm JavaScript origins and `https://<authDomain>/__/auth/handler`.
5. **Deploy Updated Firestore Rules:**
   - Run `firebase deploy --only firestore:rules` from `D:\avezqario` so the hardened `/orders` rule and `{ admin: true }` custom claim support are live.
6. **Live Smoke Test Checklist (After Steps 1–4):**
   - Sign up with a dedicated test email → receive verification email → click link → click *"I've Verified — Refresh"* → confirm profile/orders load.
   - Sign out → sign in with email/password → refresh page → confirm session persists.
   - Test wrong password error, duplicate signup error, Forgot Password email, and Google Sign-In.
