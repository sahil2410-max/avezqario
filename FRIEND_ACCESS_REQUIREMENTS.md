# AVEZQARIO — Friend / Project Owner Access Requirements

> **Purpose:** Specifies the exact external permissions, configuration changes, and verification steps required from the project owner (who holds access to Firebase Console, Google Cloud Console, Razorpay, and the email provider). **Never share personal account passwords or unrestricted Owner credentials.**

---

## 1. Firebase Console (`gen-lang-client-0270011987`)

| Requirement | Why Required | Suggested Permission / Action | Who Performs It | Required For |
| :--- | :--- | :--- | :--- | :--- |
| Enable **Email/Password** provider | Customer signup, email/password login, verification emails, and password reset | Firebase Console → Authentication → Sign-in method → Enable **Email/Password** | Project Owner (or Firebase Authentication Admin) | Local live auth, Staging, Production |
| Verify **Google** provider | Customer Google OAuth popup/redirect sign-in | Confirm **Google** provider is enabled with public name `AVEZQARIO` and support email | Project Owner | Local live auth, Staging, Production |
| Add **Authorized domains** | Prevents `auth/unauthorized-domain` errors on login | Add `localhost`, `127.0.0.1` (if used), staging domain, and production domain | Project Owner | Local, Staging, Production |
| Review **Email templates** | Branded verification & password reset emails | Authentication → Templates (verify sender & action link URL) | Project Owner | Staging, Production |
| Deploy hardened **`firestore.rules`** | Blocks client browsers from creating `/orders` with `paymentStatus: 'paid'` and accepts `{ admin: true }` custom claims | Run `firebase deploy --only firestore:rules` (using the local `firestore.rules`) | Project Owner / CI deploy role | Staging, Production |
| Provision **Admin identity** | Allows legitimate admin to manage Firestore & avoid relying solely on hardcoded email | Either create verified Firebase Auth user matching `ADMIN_EMAIL`, or create `/admins/{uid}` doc in the named Firestore database | Project Owner | Staging, Production |
| Provide **Firebase Admin SDK** service account (or Workload Identity) | Allows Express server to reconcile orders to `'paid'` in `/api/payments/verify` and mint custom tokens at `/api/admin/auth/firebase-token` | Generate dedicated least-privilege service account JSON (never commit to git); set `FIREBASE_SERVICE_ACCOUNT_JSON` or `GOOGLE_APPLICATION_CREDENTIALS` in hosting secret manager | Project Owner / DevOps | Staging, Production (optional for local UI demo) |

---

## 2. Google Cloud Console

| Requirement | Why Required | Suggested Permission / Action | Who Performs It | Required For |
| :--- | :--- | :--- | :--- | :--- |
| OAuth consent screen publishing status | In **Testing** mode only allowlisted test emails can sign in with Google | APIs & Services → OAuth consent screen → Publish to **Production** (or add QA test emails during staging) | Project Owner | Staging, Production |
| OAuth 2.0 Web Client origins/redirects | Ensures popup and redirect Google OAuth succeed | APIs & Services → Credentials → verify JavaScript origins (`http://localhost:3000`, staging, prod) and `https://<authDomain>/__/auth/handler` | Project Owner | Local, Staging, Production |
| Secret Manager / IAM (if deploying Cloud Functions) | Supplies runtime secrets to `functions/index.js` | Grant `Secret Manager Secret Accessor` only to the Cloud Functions runtime service account | Project Owner | Production (Cloud Functions) |

---

## 3. Razorpay Dashboard

| Requirement | Why Required | Suggested Permission / Action | Who Performs It | Required For |
| :--- | :--- | :--- | :--- | :--- |
| **Test-Mode API keys** | Safe end-to-end checkout, order creation, and HMAC verification without charging real money | Settings → API Keys → Generate **Test Mode** Key ID & Secret (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`); deliver via secure secret manager (never chat/git) | Project Owner | Local payment testing, Staging |
| **Live-Mode API keys** | Real customer payments | Generate only after staging verification completes; store exclusively in production secret manager | Project Owner | Production only |
| **International multi-currency approval** | Required before enabling `RAZORPAY_INTERNATIONAL_APPROVED=true` for USD/GBP/CAD/AUD/AED | Confirm approval in Razorpay merchant account (until then, foreign checkout safely settles in INR equivalent) | Project Owner | Production (optional) |
| **Webhook configuration (recommended)** | Recovers orders if customer closes browser right after paying before `/api/payments/verify` finishes | Add Razorpay webhook endpoint in future hardening pass (`payment.captured`, `order.paid`) | Project Owner + Backend Engineer | Production |

---

## 4. Email Provider (Resend or SMTP)

| Requirement | Why Required | Suggested Permission / Action | Who Performs It | Required For |
| :--- | :--- | :--- | :--- | :--- |
| **Resend API Key + Verified Sender** (Recommended) | Mandatory for Admin 6-digit login OTP, password reset OTP, order confirmations, and contact form | Create restricted **Sending-only** API key (`RESEND_API_KEY`) and verify sender domain (`EMAIL_FROM`) via SPF/DKIM DNS | Project Owner | Local OTP testing, Staging, Production |
| *Alternative:* **SMTP Relay Credentials** | Express-only alternative to Resend (ignored if Resend is set) | Provide `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD` (use an app password, never a personal mailbox password) | Project Owner | Local OTP testing, Staging, Production |
| **OTP Delivery Smoke Test** | Confirms OTP arrives in inbox (not spam) and unlocks `/admin` | Perform one live `/admin` login → OTP → logout test on staging before production launch | Project Owner + QA | Staging, Production |

---

## 5. Minimum Information Needed to Run Local Collaborator Testing

If your friend prefers **not** to grant console access, they can keep console ownership and simply configure:
1. Enable **Email/Password** + add `localhost` to Authorized domains in Firebase Console.
2. Share a **Test-Mode** Razorpay key pair, a **sending-only** Resend API key + verified `EMAIL_FROM`, and a **staging/test** `OTP_SECRET` via a password manager / encrypted secret channel (never committed to git).
