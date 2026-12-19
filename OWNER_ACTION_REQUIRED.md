# AVEZQARIO — Owner Action Required

Full details and permission scoping are in [FRIEND_ACCESS_REQUIREMENTS.md](file:///d:/avezqario/FRIEND_ACCESS_REQUIREMENTS.md). Summary checklist:

1. **Firebase Console (`gen-lang-client-0270011987`):**
   - Enable **Email/Password** provider under Authentication → Sign-in method.
   - Verify **Google** provider and add `localhost` + staging/production domains under Authorized domains.
   - Deploy updated [firestore.rules](file:///d:/avezqario/firestore.rules): `firebase deploy --only firestore:rules`.
   - Provision admin Firebase Auth account or `/admins/{uid}` document.
2. **Google Cloud Console:**
   - Check OAuth consent screen publishing status (Testing vs Production) and authorized origins/redirect URIs.
3. **Email Provider (Resend or SMTP):**
   - Provide restricted sending-only `RESEND_API_KEY` + verified `EMAIL_FROM` (or SMTP app-password credentials).
4. **Razorpay:**
   - Provide **Test-Mode** `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` for staging checkout tests.
5. **Firebase Admin SDK (Recommended for Staging/Prod):**
   - Provide least-privilege service account via `FIREBASE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS` so server-side payment reconciliation (`'paid'`) and custom-token bridge work.
6. **Optional Integrations:**
   - `SHIPROCKET_EMAIL` / `SHIPROCKET_PASSWORD` (shipping API) and `GEMINI_API_KEY` (Admin AI tools).
