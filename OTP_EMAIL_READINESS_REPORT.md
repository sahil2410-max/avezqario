# AVEZQARIO — Customer OTP Email Delivery Readiness Report (Read-Only)

> **Date:** 2026-12-19 | **Mode:** Strictly read-only (no existing files modified, no emails sent, no users created, no Firestore data modified, no secrets printed).

---

## 1. Required Environment Variable Names

### Option A — Resend (Preferred by implementation)
- `RESEND_API_KEY` — API key from Resend dashboard (use a sending-only key)
- `EMAIL_FROM` — Verified sender address (e.g., `AVEZQARIO <noreply@yourdomain.com>`)

### Option B — SMTP (Nodemailer; Express only)
*(Automatically ignored whenever both `RESEND_API_KEY` and `EMAIL_FROM` are set.)*
- `EMAIL_HOST` — SMTP server hostname
- `EMAIL_PORT` — SMTP port (defaults to `587`; `465` enables TLS `secure: true`)
- `EMAIL_USER` — SMTP username
- `EMAIL_PASSWORD` — SMTP password / app password
- `EMAIL_FROM` — Optional sender display string (defaults to `AVEZQARIO <${EMAIL_USER}>`)

### Required Alongside Either Email Provider
- `OTP_SECRET` — **Must be at least 32 characters** (`customerOtpManager.hasConfiguredSecret()` checks `secret.length >= 32`)
- `GOOGLE_APPLICATION_CREDENTIALS` — **Already configured (`True`)** and verified live against `gen-lang-client-0270011987` / `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`.

---

## 2. Currently Selected Provider & Live Status
- **Live provider selected:** **`none`** (`emailConfigured: false` verified on `GET /api/health` and `GET /api/admin/auth/session`).
- **Provider precedence in `server.ts` (`getEmailProviderConfig()`):** `resend` → `smtp` → `none`.
- **Current `.env` presence (booleans only):**
  - `GOOGLE_APPLICATION_CREDENTIALS`: **True** (verified live)
  - `OTP_SECRET`: **False**
  - `RESEND_API_KEY`: **False**
  - `EMAIL_FROM`: **False**
  - `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`: **False**
  - `ADMIN_SETUP_TOKEN`: **False**

---

## 3. Audit Question-by-Question (Implemented vs. Live-Verified)

| Question | Implemented in Code | Verified Live | Details |
| :--- | :---: | :---: | :--- |
| **Is OTP email delivery implemented end-to-end?** | **Yes** | **No** | `CustomerAuthPanel.tsx` → `POST /api/auth/register/send-otp` → `buildCustomerOtpEmailContent()` → `sendTransactionalEmail()` → `POST /api/auth/register/resend-otp` → `POST /api/auth/register/verify-otp` (with C2 `verifyCustomerPasswordScrypt`). Blocked on missing `OTP_SECRET` & email provider vars. |
| **Must the sender address be verified?** | — | — | **Yes for Resend** (sender domain must pass SPF/DKIM verification, or use Resend onboarding test domain restricted to your own account email). **For SMTP**, must match the authenticated mailbox/relay policy. |
| **Are provider errors handled safely?** | **Yes** | **Partial (unit/fail-closed)** | On delivery failure, `server.ts` calls `customerOtpManager.invalidateChallenge()`, logs server-side only, and returns generic `502`/`503` JSON without exposing API keys, SMTP passwords, or OTP values. |
| **Is `OTP_SECRET` validated for sufficient strength?** | **Yes** | **Yes (unit test)** | Rejects missing or `< 32` char values (`HTTP 503` on endpoints; throws inside `getSecret()`). |
| **Do resend and rate limits work?** | **Yes** | **Yes (unit tests)** | 60s resend cooldown (`429`), 5 sends / 15 min per IP and per email (`429`), 5 max verification attempts, 5-min TTL, single-use invalidation, persisted in `.data/customer-otp.json` (`0600`). |
| **Can an actual email delivery test run without creating a customer account?** | **Yes** | **Blocked (no email config)** | Calling `POST /api/auth/register/send-otp` sends the OTP email **before** creating any Firebase Auth user or Firestore document. Only after `POST /api/auth/register/verify-otp` succeeds is the account created. |

---

## 4. Exact Next Steps to Enable Live OTP Email Delivery
1. Generate `OTP_SECRET` locally:
   ```powershell
   node -e "console.log('OTP_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Add `OTP_SECRET` plus either **Resend** (`RESEND_API_KEY`, `EMAIL_FROM`) or **SMTP** (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`) to `D:\avezqario\.env`.
3. Restart `npm run dev` and confirm `GET /api/health` returns `"emailConfigured": true`.
4. Send one test request to `POST /api/auth/register/send-otp` (does not create a user until verified) and confirm the 6-digit AVEZQARIO email arrives in the inbox.
