# AVEZQARIO — Changed & Created Files

## New Files Created

| File Path | Purpose |
| :--- | :--- |
| [src/utils/customerAuth.ts](file:///d:/avezqario/src/utils/customerAuth.ts) | Pure customer authentication validation helpers, password strength rules, and Firebase error-code mapper (`FriendlyAuthError`). |
| [src/utils/customerAuth.test.ts](file:///d:/avezqario/src/utils/customerAuth.test.ts) | Unit tests for email/password validation, registration rules, and Firebase error handling. |
| [src/components/CustomerAuthPanel.tsx](file:///d:/avezqario/src/components/CustomerAuthPanel.tsx) | Reusable AVEZQARIO-styled auth component supporting Sign In, Create Account, Forgot Password, Email Verification (refresh + resend cooldown), and Google Sign-In (popup + redirect fallback). |
| [AUTHENTICATION_IMPLEMENTATION_REPORT.md](file:///d:/avezqario/AUTHENTICATION_IMPLEMENTATION_REPORT.md) | Complete engineering summary of customer/admin authentication architecture and implementation. |
| [AUTHENTICATION_SETUP_REQUIRED.md](file:///d:/avezqario/AUTHENTICATION_SETUP_REQUIRED.md) | Project-owner setup checklist for Firebase Console, Google OAuth, email provider, Admin SDK, and env vars. |
| [SECURITY_FIXES_REPORT.md](file:///d:/avezqario/SECURITY_FIXES_REPORT.md) | Detailed log of security vulnerabilities fixed and remaining external items. |
| [TEST_RESULTS.md](file:///d:/avezqario/TEST_RESULTS.md) | Verified output of TypeScript, ESLint, unit tests, Vite build, and live HTTP security probes. |
| [CHANGED_FILES.md](file:///d:/avezqario/CHANGED_FILES.md) | This inventory. |

## Existing Files Modified

| File Path | Key Changes |
| :--- | :--- |
| [src/lib/firebase.ts](file:///d:/avezqario/src/lib/firebase.ts) | Added `configureAuthPersistence`, `registerWithEmail`, `signInWithEmail`, `signInWithGoogle`, `signInWithGoogleRedirect`, `handleGoogleRedirectResult`, `sendVerificationEmail`, `resendVerificationEmail`, `reloadCurrentUser`, `resetCustomerPassword`, `signOutUser` (`logOut` alias); configured `prompt: 'select_account'` on `GoogleAuthProvider`. |
| [src/components/AccountView.tsx](file:///d:/avezqario/src/components/AccountView.tsx) | Replaced Google-only view with `<CustomerAuthPanel />` for both unauthenticated and unverified-email users; added `useEffect` syncing async Firestore `profile` into form inputs. |
| [src/components/CheckoutView.tsx](file:///d:/avezqario/src/components/CheckoutView.tsx) | Added consent-based auth gate embedding `<CustomerAuthPanel compact />` (no automatic Google popup); preserved bag and form state across auth; forwarded `serverVerifiedOrderId`. |
| [src/App.tsx](file:///d:/avezqario/src/App.tsx) | Added `handleGoogleRedirectResult()` effect, full customer auth callbacks, verification-required preservation in `onAuthStateChanged`, `handleBuyNow` URL navigation fix, `handleRefreshAnalytics` dependency fix, honest error rejection for unlinked admin Firestore writes, and `paymentStatus: 'pending'` on client order writes. |
| [src/components/admin/AdminAuthView.tsx](file:///d:/avezqario/src/components/admin/AdminAuthView.tsx) | Added `setupToken` field and `setupTokenConfigured` notice; updated missing-config warning banner to cover mandatory OTP email delivery. |
| [server/adminAuth.ts](file:///d:/avezqario/server/adminAuth.ts) | Added persistent atomic `.data/admin-auth.json` storage for hashed `revokedTokens`, `loginFailures`, hashed `challenges`, and hashed `resetTokens`; required `ADMIN_SETUP_TOKEN` (16+ chars) on `claimInitialPassword`; tightened `isAllowedAdminCsrfRequest` with `requireCustomHeader` and `isProduction` strict origin checks. |
| [server/adminAuth.test.ts](file:///d:/avezqario/server/adminAuth.test.ts) | Added tests for `ADMIN_SETUP_TOKEN`, strict CSRF checks, and persistence of revocations/lockouts/OTP challenges across restarts. |
| [server/globalCommerce.ts](file:///d:/avezqario/server/globalCommerce.ts) | Persisted `pendingRazorpayOrders` and `verifiedPaymentIds` to `.data/payment-intents.json` (`0600`); changed duplicate payment verification response to `HTTP 409` (`verified: false`); exported `isPaymentIdVerified` and `markPaymentIdVerified`. |
| [server/globalCommerce.test.ts](file:///d:/avezqario/server/globalCommerce.test.ts) | Added test verifying invalid HMAC (`400`), cross-user order (`403`), and replay/duplicate payment (`409`). |
| [server.ts](file:///d:/avezqario/server.ts) | Restored mandatory 6-digit email OTP on `/api/admin/auth/login` (fail-closed `503` without `OTP_SECRET`/email); enforced `ADMIN_SETUP_TOKEN` on `/api/admin/auth/setup`; added optional Firebase Admin service account init + `POST /api/admin/auth/firebase-token` bridge; added `verifyCustomerOrderOwnership` on `/api/emails/order-confirmation`; persisted verified payments when Admin DB is configured; added magic-byte verification & tighter rate limits on uploads; added CSRF header enforcement & HTTP security headers. |
| [functions/index.js](file:///d:/avezqario/functions/index.js) | Added Firestore-backed brute-force lockout (`adminLoginAttempts`), `sec-fetch-site: cross-site` rejection, and HTTPS-aware cookie flags. |
| [firestore.rules](file:///d:/avezqario/firestore.rules) | Tightened `/orders/{orderId}` `allow create` from `paymentStatus in ['paid', 'pending']` to `paymentStatus == 'pending'`. |
| [.env.example](file:///d:/avezqario/.env.example) | Documented `ADMIN_SETUP_TOKEN`, `ADMIN_PASSWORD_HASH`, `ALLOWED_ADMIN_ORIGINS`, `FIREBASE_SERVICE_ACCOUNT_JSON`, and `ADMIN_NOTIFICATION_EMAIL` (names & descriptions only). |

## Files Moved (Not Deleted)

| Original Location | New Location | Reason |
| :--- | :--- | :--- |
| `public/assets/aistudio/*` (35 files) | `.aistudio/legacy_public_backup/*` | Prevent public HTTP exposure of backup Firebase config, Firestore rules, lockfiles, and specs through Vite/dist. |
