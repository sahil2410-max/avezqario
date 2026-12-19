# AVEZQARIO — Deployment Branch Read-Only Review Report

> **Mode:** Strictly **read-only Git and implementation audit** (no source files edited, nothing committed, pushed, merged, or deployed).
> **Date:** 2026-12-19 | **Project:** `D:\avezqario`

---

## 1. Git Verification

- **Current branch:** `deployment/free-pilot-preparation`
- **HEAD commit:** `a54ad1f` (`Initial commit: AVEZQARIO e-commerce platform with hardened auth & OTP`) — matches baseline `a54ad1ff5e068e228159a6cfa3a84dde7e206c63`.
- **Commit status:** **All changes are currently UNCOMMITTED.**

### Modified Tracked Files (9 files, `+105 / -16`)
| File | Diff | Purpose |
| :--- | :---: | :--- |
| `server.ts` | `+82 / -1` | Strict CORS allowlist, `DISABLE_FILE_UPLOADS=true` (`503`), graceful shutdown |
| `src/lib/firebase.ts` | `+3 / -2` | `apiUrl()` wrapper inside `authFetch()` and `adminFetch()` |
| `src/App.tsx` | `+4 / -3` | `apiUrl()` on 3 direct `fetch` calls |
| `src/components/CustomerAuthPanel.tsx` | `+4 / -3` | `apiUrl()` on 3 OTP registration `fetch` calls |
| `src/components/CheckoutView.tsx` | `+3 / -2` | `apiUrl()` on 2 direct `fetch` calls |
| `src/components/admin/GlobalSellingView.tsx` | `+3 / -2` | `apiUrl()` on 2 direct `fetch` calls |
| `src/components/admin/PaymentMethodsView.tsx` | `+2 / -1` | `apiUrl()` on 1 direct `fetch` call |
| `src/components/EditorialPages.tsx` | `+2 / -1` | `apiUrl()` on 1 direct `fetch` call |
| `src/components/ProductReviewsSection.tsx` | `+2 / -1` | `apiUrl()` on 1 direct `fetch` call |

### Untracked Files (8 files)
- Deployment config & helpers: `vercel.json`, `render.yaml`, `src/lib/apiBase.ts`, `src/lib/apiBase.test.ts`
- Audit/implementation reports: `FREE_PILOT_IMPLEMENTATION_REPORT.md`, `FRONTEND_API_WIRING_REPORT.md`, `GITHUB_PUSH_REPORT.md`, `VERCEL_DEPLOYMENT_READINESS_REPORT.md`

### Unrelated Modifications
- **None** in application source code. All tracked diffs belong exclusively to the free-pilot deployment preparation and frontend API URL wiring.

---

## 2. Implementation Review Findings

- **`src/lib/apiBase.ts`:** **PASS.**
  - Reads `import.meta.env.VITE_API_BASE_URL` safely with local fallback (`''` → relative `/api/...`).
  - Strips trailing slashes (`replace(/\/+$/, '')`).
  - Prepends leading `/` if omitted.
  - Prevents `/api/api` duplication when `VITE_API_BASE_URL` ends with `/api` or `/api/`.
  - Passes already-absolute `http(s)://` URLs through unchanged.
- **`src/lib/firebase.ts`:** **PASS.**
  - `authFetch()` wraps `input` with `apiUrl(input)` while preserving `Authorization: Bearer <idToken>`, headers, and `Content-Type`.
  - `adminFetch()` wraps `input` with `apiUrl(input)` while preserving `X-Requested-With: AVEZQARIO-Admin`, `credentials: 'include'`, and headers.
- **Hardcoded API URL scan:** **PASS.** `0` remaining `fetch('/api...')`, `fetch("/api...")`, or `localhost:3000` references in `src/`.
- **`vercel.json`:** **PASS.** Clean SPA rewrite excluding `assets/` and `favicon.ico`. No serverless API entry point.
- **`render.yaml`:** **PASS.** Render Free Node.js Web Service (`startCommand: npm run start`, `healthCheckPath: /api/health`, `NODE_ENV=production`, `DISABLE_FILE_UPLOADS=true`, all secrets `sync: false`).
- **CORS compatibility:** **PASS.** `server.ts` enforces origin allowlisting via `APP_URL`, `ALLOWED_FRONTEND_ORIGINS`, and `ALLOWED_ADMIN_ORIGINS` (no wildcard `*` with credentials).

---

## 3. Verification Results

| Check | Result |
| :--- | :--- |
| `npx tsc --noEmit` | **PASS** (`exit 0`) |
| `npm run build` | **PASS** (`465ms`; `AdminDashboardView` split `339.78 kB`; main `1,271.65 kB`) |
| Unit & security tests | **PASS** (`27 / 27` including `src/lib/apiBase.test.ts`) |

---

## 4. Remaining Deployment Blockers

1. **Uncommitted changes:** Commit the reviewed changes on `deployment/free-pilot-preparation` before connecting Render/Vercel.
2. **External environment variables (unset locally):** `OTP_SECRET`, `ADMIN_SETUP_TOKEN`, `RESEND_API_KEY`, `EMAIL_FROM`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, plus `FIREBASE_SERVICE_ACCOUNT_JSON` on Render.
3. **Cross-origin URL pairing:** Set `VITE_API_BASE_URL` on Vercel and `APP_URL` / `ALLOWED_FRONTEND_ORIGINS` on Render once services are provisioned.
4. **Firestore persistence & rules:** `.data/*.json` stores are not yet migrated to Firestore, and remotely deployed `firestore.rules` still return `403` on unauthenticated `products`/`categories` list probes.

---

## 5. Verdict

**GO (for committing `deployment/free-pilot-preparation` and proceeding to the next preparation phase).**
No code regressions, no `/api/api` duplication, and no remaining hardcoded internal API URLs were found. **Do not deploy to production** until the external env vars, Firestore rules, and persistence decisions in Section 4 are resolved.
