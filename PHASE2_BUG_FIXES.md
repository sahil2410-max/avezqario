# AVEZQARIO — Phase 2 Bug Fixes Report

## Confirmed Defect Fixed in Phase 2

### 1. Invalid Nested `<form>` Inside `CheckoutView.tsx`
- **Severity:** High (Functional / HTML Validity / React Hydration Warning)
- **How Discovered:** Real headless Chromium QA (`qa_browser.mjs`) logged:
  - `In HTML, <form> cannot be a descendant of <form>.`
  - `<form> cannot contain a nested <form>.`
- **Root Cause:** `<div id="checkout-auth-gate">` (which renders `<CustomerAuthPanel compact />` containing its own `<form>` for Login / Create Account / Forgot Password) was placed **inside** `<form onSubmit={handleSubmit}>` in [CheckoutView.tsx](file:///d:/avezqario/src/components/CheckoutView.tsx).
- **Affected File:** [src/components/CheckoutView.tsx](file:///d:/avezqario/src/components/CheckoutView.tsx)
- **Fix Applied:** Wrapped the left column in a `<div className="lg:col-span-7 space-y-8">` and moved `<div id="checkout-auth-gate">` immediately **above** (outside) `<form onSubmit={handleSubmit}>`.
- **Verification:** `npm run lint` (`tsc --noEmit`) passed (`0`), all `67` unit tests passed (`60` root + `7` Cloud Functions), and `npm run build` succeeded in **454ms**.

---

## Remaining Known Issues (Non-Blocking / Deferred)
1. **Below-the-fold lazy images on Homepage:** Playwright reported `30/41` images incomplete before scrolling (with `0` HTTP >=400 failures). Scroll-into-view QA should be included in future Playwright E2E scripts.
2. **Benign 404 console error:** Likely `/favicon.ico` (no `<link rel="icon">` in `index.html`).
3. **Large single JS bundle:** `dist/assets/index-DNE2BeMm.js` is `1,604.39 kB` (`435.52 kB` gzip). Recommend `React.lazy()` code-splitting for Admin Studio.
4. **Documentation drift (pre-existing):** `README.md` references a non-existent `publishNavigation` Cloud Function.
5. **External credential blockers:** Documented in [FRIEND_ACCESS_REQUIREMENTS.md](file:///d:/avezqario/FRIEND_ACCESS_REQUIREMENTS.md).
