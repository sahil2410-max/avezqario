# AVEZQARIO — Frontend API URL Wiring Report

> **Branch:** `deployment/free-pilot-preparation`
> **Baseline Commit:** `a54ad1ff5e068e228159a6cfa3a84dde7e206c63`
> **Date:** 2026-12-19

---

## 1. Summary

All internal Express backend API calls in `src/` now route through the shared helper [src/lib/apiBase.ts](file:///d:/avezqario/src/lib/apiBase.ts) (`apiUrl()` / `getApiBaseUrl()`):

- **Local development:** `VITE_API_BASE_URL` unset/empty → same-origin relative paths (`/api/...`).
- **Production (Vercel → Render):** `VITE_API_BASE_URL=https://YOUR-RENDER-SERVICE.onrender.com` → prefixed absolute URLs (`https://YOUR-RENDER-SERVICE.onrender.com/api/...`).
- **Hardcoded URLs remaining in `src/`:** `0` (`fetch('/api...')`, `fetch("/api...")`, `localhost:3000`, `axios`).

---

## 2. Files Changed & Requests Updated

### Shared Helpers
1. **[src/lib/apiBase.ts](file:///d:/avezqario/src/lib/apiBase.ts)** — Hardened `apiUrl()` and `getApiBaseUrl()`:
   - Strips trailing slashes (`https://host///` → `https://host`).
   - Prepends leading `/` when omitted.
   - Prevents duplicated `/api` prefix when `VITE_API_BASE_URL` ends with `/api` or `/api/`.
   - Passes already-absolute `http://` / `https://` URLs through unchanged.
   - Added optional override parameters (`rawOverride` / `baseOverride`) for deterministic unit testing without altering runtime behavior.
2. **[src/lib/firebase.ts](file:///d:/avezqario/src/lib/firebase.ts)** — Wrapped `input` with `apiUrl(input)` in both:
   - `authFetch()` — covers **3** customer authenticated endpoints (`/api/payments/create-order`, `/api/payments/verify`, `/api/emails/order-confirmation`).
   - `adminFetch()` — covers **21** admin/protected endpoints across `AdminAuthView.tsx`, `AiToolsView.tsx`, `GlobalSellingView.tsx`, `NavigationManagerView.tsx`, `OrderDetailModal.tsx`, `PdpFaqManagerView.tsx`, `ProductEditor.tsx`, and `App.tsx`.

### Direct `fetch('/api/...')` Calls Updated (13 requests)
3. **[src/App.tsx](file:///d:/avezqario/src/App.tsx)** — 3 calls: `/api/admin/auth/session`, `/api/global/config`, `/api/global/detect-country`.
4. **[src/components/CustomerAuthPanel.tsx](file:///d:/avezqario/src/components/CustomerAuthPanel.tsx)** — 3 calls: `/api/auth/register/send-otp`, `/api/auth/register/verify-otp`, `/api/auth/register/resend-otp`.
5. **[src/components/CheckoutView.tsx](file:///d:/avezqario/src/components/CheckoutView.tsx)** — 2 calls: `/api/payments/config`, `/api/shipping/quote`.
6. **[src/components/admin/GlobalSellingView.tsx](file:///d:/avezqario/src/components/admin/GlobalSellingView.tsx)** — 2 calls: `/api/payments/config`, `/api/global/rates?force=1`.
7. **[src/components/admin/PaymentMethodsView.tsx](file:///d:/avezqario/src/components/admin/PaymentMethodsView.tsx)** — 1 call: `/api/payments/config` (user-facing error message string left unchanged).
8. **[src/components/EditorialPages.tsx](file:///d:/avezqario/src/components/EditorialPages.tsx)** — 1 call: `/api/contact`.
9. **[src/components/ProductReviewsSection.tsx](file:///d:/avezqario/src/components/ProductReviewsSection.tsx)** — 1 call: `/api/reviews/upload`.

### New Tests
10. **[src/lib/apiBase.test.ts](file:///d:/avezqario/src/lib/apiBase.test.ts)** — 5 unit tests covering local fallback, trailing slash normalization, leading slash normalization, duplicate `/api` prevention, and absolute URL passthrough.

**Total Express API call sites covered:** **37** (`13` direct `fetch` + `3` `authFetch` + `21` `adminFetch`).

---

## 3. Authentication & CORS Considerations

- **Customer Authentication:** Uses Firebase Auth (`signInWithEmailAndPassword`, `signInWithPopup`/`signInWithRedirect`, `signInWithCustomToken`, `sendPasswordResetEmail`) directly against Firebase. Protected customer API calls use `authFetch()` with `Authorization: Bearer <idToken>` (no cookies required).
- **Admin Authentication:** Uses `adminFetch()` with `credentials: 'include'` and `X-Requested-With: AVEZQARIO-Admin` header. Cross-origin cookie support requires `APP_URL` / `ALLOWED_FRONTEND_ORIGINS` / `ALLOWED_ADMIN_ORIGINS` on Render to include the exact Vercel origin (already configured in `server.ts` CORS middleware).
- **No security weakened:** No wildcard CORS, no auth bypass, no secrets placed in `VITE_*` variables.

---

## 4. Verification Results

| Check | Command | Result |
| :--- | :--- | :--- |
| Hardcoded API URL scan | `Select-String "fetch\(['\"\`]/api\|localhost:3000"` in `src/` | **0 remaining** |
| TypeScript check | `npm run lint` (`tsc --noEmit`) | **PASS (exit 0)** |
| Production build | `npm run build` (`vite build`) | **PASS (465ms)** |
| Unit & security tests | `npx tsx --test src/lib/apiBase.test.ts server/customerOtp.test.ts server/adminAuth.test.ts server/globalCommerce.test.ts src/utils/customerAuth.test.ts` | **27 / 27 PASS** |

---

## 5. Production Environment Variable Requirements

On **Vercel** (frontend):
- `VITE_API_BASE_URL=https://YOUR-RENDER-SERVICE.onrender.com` (public URL only; never include secrets or private keys)

On **Render** (backend):
- `APP_URL=https://YOUR-VERCEL-DOMAIN.vercel.app` (and/or `ALLOWED_FRONTEND_ORIGINS` / `ALLOWED_ADMIN_ORIGINS`)
- No Render URL was invented or hardcoded in the repository.
