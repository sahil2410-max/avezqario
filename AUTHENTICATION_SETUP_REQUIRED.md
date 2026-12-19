# AVEZQARIO — External Authentication & Environment Setup Required

> **Important:** The application code is ready, but the steps below require access to the **Firebase Console**, **Google Cloud Console**, an **email provider**, and (for live payments) **Razorpay**. No fake credentials, tokens, or authentication bypasses have been added to the codebase.

---

## 1. Firebase Console Settings (Project Owner Required)

Project configured in `.firebaserc` and `firebase-applet-config.json` (`gen-lang-client-0270011987`).

1. Open **Firebase Console → Build → Authentication → Sign-in method**.
2. Enable **Email/Password** provider (leave "Email link (passwordless)" off unless explicitly desired).
   - Required for: customer registration, email/password login, email verification, and password reset.
3. Verify **Google** provider is enabled and a **Public-facing name** (`AVEZQARIO`) and **Support email** are configured.
4. Go to **Authentication → Settings → Authorized domains** and add:
   - `localhost` (local dev)
   - `127.0.0.1` (if used locally)
   - Any preview / staging hostname
   - Your production domain (e.g., `avezqario.com`, `www.avezqario.com`)
5. Go to **Authentication → Templates** and review:
   - **Email address verification** template (sender name, subject, reply-to).
   - **Password reset** template.
6. Go to **Firestore Database → Rules** and deploy the updated [firestore.rules](file:///d:/avezqario/firestore.rules):
   ```bash
   firebase deploy --only firestore:rules
   ```
   *(The updated rule prevents client browsers from creating `/orders` documents with `paymentStatus: "paid"` directly.)*
7. **Note on Admin Authorization in Firestore:**
   - Currently, `firestore.rules` grants admin write access when `request.auth.token.email_verified == true` and either:
     - `request.auth.token.email == 'shiventerprise.business@gmail.com'`, **OR**
     - a document exists at `/admins/{uid}` in the named Firestore database.
   - To add another administrator safely without editing rules, create `/admins/{uid}` with `{ uid, email, grantedAt: <timestamp> }`.

---

## 2. Google OAuth Configuration (Project Owner Required)

1. Open **Google Cloud Console → APIs & Services → OAuth consent screen**.
   - Verify publishing status: if set to **Testing**, only listed test users can sign in. Publish to **Production** for public customer sign-in.
2. Open **APIs & Services → Credentials → OAuth 2.0 Client IDs**.
   - Confirm the Web Client ID used by Firebase includes:
     - **Authorized JavaScript origins:** `http://localhost:3000`, your staging URL, and your production origin (`https://avezqario.com`).
     - **Authorized redirect URIs:** `https://<authDomain>/__/auth/handler` (already managed by Firebase Auth).

---

## 3. Email Provider Configuration (Required for Admin OTP, Password Reset & Order Emails)

The Express server **fails closed** (`HTTP 503`) on `/api/admin/auth/login` and `/api/admin/auth/forgot-password` until a real email provider is configured. Choose **one** option:

### Option A — Resend (Recommended; works with both Express & Cloud Functions)
Set in `.env` (or production secret manager):
- `RESEND_API_KEY` — API key from Resend dashboard
- `EMAIL_FROM` — Verified sender address (e.g., `AVEZQARIO <noreply@yourdomain.com>`)

### Option B — SMTP (Express only; Nodemailer)
*(Ignored if `RESEND_API_KEY` and `EMAIL_FROM` are both set.)*
- `EMAIL_HOST` — e.g., `smtp.gmail.com` or your SMTP relay
- `EMAIL_PORT` — `587` (STARTTLS) or `465` (TLS)
- `EMAIL_USER` — SMTP account username
- `EMAIL_PASSWORD` — SMTP password / Gmail App Password
- `EMAIL_FROM` — optional sender display string

---

## 4. Firebase Admin SDK Configuration (Optional but Recommended for Full Production)

By default, `server.ts` initializes `firebase-admin` with `{ projectId }` only (sufficient for verifying Firebase ID tokens on `/api/payments/*` and `/api/emails/*`).

To enable:
- **Server-side verified payment persistence** (`verifiedPayments/{razorpayPaymentId}` in `server.ts`)
- **Admin Firebase Custom Token Bridge** (`POST /api/admin/auth/firebase-token`)

Provide **one** of:
- `FIREBASE_SERVICE_ACCOUNT_JSON` — Full JSON string of a Firebase Admin service account (via Secret Manager / env; **never commit to git**)
- `GOOGLE_APPLICATION_CREDENTIALS` — Absolute path to the service account JSON file on the server

---

## 5. Admin Initial Password Provisioning

The public unauthenticated `/api/admin/auth/setup` claim race has been **closed**. To provision the initial admin password safely:

- **Method 1 (Recommended — Pre-hashed):** Generate an `scrypt` hash on a trusted machine and set `ADMIN_PASSWORD_HASH` in server env (web setup stays permanently disabled).
- **Method 2 (Bootstrap Token):** Set `ADMIN_SETUP_TOKEN` (16+ random chars) in server env, complete first-time setup once at `/admin` using that token, and then remove `ADMIN_SETUP_TOKEN`.
- **Method 3 (Cloud Functions):** Provision `adminSecurity/config` in Firestore (`{ passwordHash, sessionVersion: 1, updatedAt }`).

Generate secrets with Node.js:
```bash
node -e "console.log('OTP_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('ADMIN_SETUP_TOKEN=' + require('crypto').randomBytes(24).toString('hex'))"
```

---

## 6. Required Environment Variable Names (Never Store Secrets in Git)

See [.env.example](file:///d:/avezqario/.env.example) for the complete template:

| Variable Name | Required For | Notes |
| :--- | :--- | :--- |
| `OTP_SECRET` | **Admin Auth (mandatory)** | Min 32 chars random secret |
| `ADMIN_EMAIL` | Optional | Comma-separated admin email allowlist |
| `ADMIN_SETUP_TOKEN` | First-time `/admin` web setup | Min 16 chars; remove after setup |
| `ADMIN_PASSWORD_HASH` | Optional | `scrypt$salt$hash` (skips web setup) |
| `ADMIN_PASSWORD` | Optional | Plaintext fallback (prefer hash) |
| `ADMIN_NOTIFICATION_EMAIL` | Optional | Order/contact notification inbox |
| `RESEND_API_KEY` + `EMAIL_FROM` | Admin OTP, Reset, Order emails | Preferred option |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD` | Admin OTP, Reset, Order emails | SMTP alternative (Express only) |
| `APP_URL` | CSRF origin matching | e.g., `http://localhost:3000` or prod URL |
| `ALLOWED_ADMIN_ORIGINS` | Optional | Extra comma-separated CSRF origins |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Optional (Admin SDK) | Service account JSON for privileged writes |
| `GOOGLE_APPLICATION_CREDENTIALS` | Optional (Admin SDK) | Alternative path to service account JSON |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Live/test checkout | Use Razorpay test-mode keys locally |
| `RAZORPAY_INTERNATIONAL_APPROVED` | Intl currency billing | `true` only after Razorpay export approval |
| `RAZORPAY_APPROVED_CURRENCIES` | Optional | Comma-separated approved currencies |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION` | Optional shipping API | Falls back to manual country rates |
| `GEMINI_API_KEY` | Optional AI Tools | Admin SEO & Copilot features |

---

## 7. Local Development Configuration

1. Copy `.env.example` to `.env` (already gitignored by `.gitignore`).
2. Fill in `OTP_SECRET`, email provider vars (Resend or SMTP), `ADMIN_SETUP_TOKEN`, and `APP_URL=http://localhost:3000`.
3. Optionally add Razorpay **test-mode** keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`).
4. Run `npm run dev` and open `http://localhost:3000`.

## 8. Production Deployment Configuration

- Set `NODE_ENV=production` so Express serves `dist/` and enforces strict `Origin` checks in `verifyAdminCsrf()` plus `HttpOnly; Secure; SameSite=None; Partitioned` admin cookies behind HTTPS.
- Set all required variables in your hosting secret manager (Cloud Run / Render / Railway / Firebase Secret Manager).
- Note on multi-instance scaling: Express persists admin security state and payment intents under `.data/` (single-instance safe). For multi-instance horizontal scaling, migrate `AdminAuthManager` storage to Firestore (matching `functions/index.js`) or Redis.
- Deploy updated Firestore rules (`firebase deploy --only firestore:rules`) and Cloud Functions (`firebase deploy --only functions`) after configuring Firebase Secret Manager secrets (`OTP_SECRET`, `RESEND_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`).
