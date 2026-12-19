# AVEZQARIO — Zero-Cost Pilot Implementation Report

> **Branch:** `deployment/free-pilot-preparation` (created from `main` @ `a54ad1ff5e068e228159a6cfa3a84dde7e206c63`)
> **Date:** 2026-12-19 | **No cloud deployments, no push to `main`, no Firebase billing/rules changes made.**

---

## 1. Files Created / Modified
- **Created:** [vercel.json](file:///d:/avezqario/vercel.json) — SPA rewrites for Vercel Hobby frontend (no serverless API entry point).
- **Created:** [render.yaml](file:///d:/avezqario/render.yaml) — Render Free Node.js Web Service Blueprint (`healthCheckPath: /api/health`, `DISABLE_FILE_UPLOADS=true`, all secrets marked `sync: false`).
- **Created:** [src/lib/apiBase.ts](file:///d:/avezqario/src/lib/apiBase.ts) — `getApiBaseUrl()` / `apiUrl(path)` reading `VITE_API_BASE_URL` (falls back to same-origin `/api/...` locally).
- **Modified:** [server.ts](file:///d:/avezqario/server.ts):
  - Added strict origin-allowlisted CORS middleware for `/api/*` (`APP_URL`, `ALLOWED_FRONTEND_ORIGINS`, `ALLOWED_ADMIN_ORIGINS`; never wildcard `*` with credentials; rejects disallowed preflight `OPTIONS` with `403`).
  - Added `DISABLE_FILE_UPLOADS=true` pilot toggle on `/api/uploads/image` and `/api/reviews/upload` (returns `HTTP 503` with `code: 'UPLOADS_DISABLED'` instead of writing to Render's ephemeral filesystem).
  - Added graceful shutdown (`SIGTERM` / `SIGINT`) with 10s forced-exit timeout.
  - Preserved existing `app.listen(PORT, HOST)` behavior and lightweight `/api/health` endpoint (no secrets exposed).

## 2. Firestore Free-Tier Eligibility (`UNVERIFIED`)
- Project ID: `gen-lang-client-0270011987`
- Named Database ID: `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` (`asia-southeast1`, Enterprise / Firestore Native)
- **Observed from owner's Console snippet:** Billing plan is **Spark (No-cost, $0/month)** with *"AI shared quota limits"*.
- **Unverified:** Whether this database is the first/free-quota database or whether production pilot traffic will require Blaze billing. Owner must verify in Firebase Console → Usage & Billing before launch. No billing settings or databases were modified.

## 3. Persistent Storage Status
- Existing `.data/customer-otp.json`, `.data/admin-auth.json`, and `.data/payment-intents.json` were **preserved** (not deleted) so local single-instance development and existing tests continue passing cleanly.
- **Note for Render Free:** Because Render Free spins down and uses an ephemeral filesystem, migrating these 3 stores to transactional server-only Firestore collections (`customerOtpChallenges`, `customerOtpRateLimits`, `adminAuthChallenges`, `paymentIntents`) in `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` is recommended before relying on persistent OTP/session state across cold restarts.

## 4. Verification Results
- `npm run lint` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm run build` (Vite 8): **PASS** (`578ms`, `AdminDashboardView` code-split `339.75 kB`)
- Unit & security tests (`customerOtp.test.ts`, `adminAuth.test.ts`, `globalCommerce.test.ts`, `customerAuth.test.ts`): **22 / 22 PASS**
- Live Render/Vercel deployment, email delivery, and Razorpay test payments: **NOT EXECUTED** (awaiting owner approval & credentials).

## 5. Required Environment Variables

### Render Free Backend (`avezqario-api`)
- `NODE_ENV=production`
- `DISABLE_FILE_UPLOADS=true`
- `APP_URL=https://<your-vercel-domain>`
- `ALLOWED_FRONTEND_ORIGINS=https://<your-vercel-domain>`
- `FIREBASE_SERVICE_ACCOUNT_JSON` (minified single-line JSON — **never** use local Windows path)
- `OTP_SECRET` (32+ random chars)
- `ADMIN_SETUP_TOKEN` (16+ random chars; remove after setup or use `ADMIN_PASSWORD_HASH`)
- `RESEND_API_KEY` + `EMAIL_FROM` *(use Resend HTTP API — Render Free blocks outbound SMTP ports)*
- `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` (Test Mode only for pilot)

### Vercel Hobby Frontend
- `VITE_API_BASE_URL=https://<your-render-service>.onrender.com`

## 6. Estimated Pilot Cost Breakdown
- **Vercel Hobby:** `$0/month` *(verified free tier for **non-commercial prototype/personal** use only)*
- **Render Free Web Service:** `$0/month` *(verified free tier; sleeps after ~15 min inactivity, ~30–60s cold start, ephemeral disk, outbound SMTP blocked)*
- **Firebase Spark / Firestore (`ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`):** **`$0/month` currently on Spark plan (AI shared quota)** — *UNVERIFIED whether commercial pilot traffic will stay inside free limits*
- **Resend Free Tier:** `$0/month` *(limited daily/monthly emails; sender domain verification required for non-owner recipients)*
- **Razorpay Test Mode:** `$0/month` *(no real charges; live mode incurs per-transaction fees)*

## 7. Known Limitations of Free Hosting
- Render Free cold starts (~30–60s after inactivity) and ephemeral filesystem (`.data/` resets on redeploy/sleep).
- File uploads disabled (`HTTP 503`) until Firebase Storage/Cloudinary is approved and configured.
- Vercel Hobby is strictly for non-commercial prototypes; upgrade before taking real customer revenue.
