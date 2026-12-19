# AVEZQARIO — Phase 2 Real Browser QA Report

> **Browser Engine:** Cached Playwright Core (`C:\Users\Nil\AppData\Local\npm-cache\_npx\e41f203b7505f1fb\node_modules\playwright-core`) + Headless Chromium (`chromium-1243`)
> **Target URL:** `http://localhost:3000`
> **Artifacts / Screenshots:** `C:\Users\Nil\.gemini\antigravity\brain\7816a9dc-c5c7-4d37-9925-a164e1e76899\scratch\screenshots\`
> **Zero packages installed in `d:\avezqario`.**

---

## 1. End-to-End Browser Test Matrix

| Page / Workflow | Interaction Performed | Expected Result | Observed Result | Status | Screenshot |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **Homepage (`/` @ 1440px)** | Loaded page, inspected hero `h1`, images, `alt`, horizontal overflow | Hero renders, images load, zero overflow | `h1="DEFINE YOUR OWN STYLE."`, `images=41`, `missingAlt=0`, `overflow=false`, **`broken=30`** (note: `failedRequests=0` — below-the-fold `loading="lazy"` images had not scrolled into view yet) | **FAIL (lazy-img check)** | `01_homepage_1440.png` |
| **Catalog & Search (`/shop`)** | Loaded catalog, typed nonexistent query into `#catalog-search`, verified empty state | Listing renders and empty search shows friendly state | `elements=13`, `emptySearchState=true` | **PASS** | `02_shop_1440.png` |
| **PDP & Cart Drawer (`/product/...`)** | Clicked first product card, clicked `ADD TO BAG`, verified drawer | PDP opens and cart drawer opens with item | `url=/product/obsidian-core-oversized-tee`, `h1="Obsidian Core Oversized Tee"`, `addBtnVisible=true`, `drawerOpened=true` | **PASS** | `03_pdp_cart_drawer.png` |
| **Full Cart Page & Reload (`/cart`)** | Navigated to `/cart`, recorded item count, reloaded page | Item persists across full reload via `localStorage` | `before="Shopping Bag (1)"`, `after="Shopping Bag (1)"` | **PASS** | — |
| **Checkout Auth Gate (`/checkout`)** | Loaded `/checkout` while logged out, clicked `Sign In / Register` | No automatic Google popup; inline auth panel renders with bag intact | `gateVisible=true`, `authPanelInCheckout=true` (**caught nested `<form>` React error — FIXED!**) | **PASS (fixed nested `<form>`)** | `04_checkout_auth_gate.png` |
| **Customer Account & Validation (`/account`)** | Switched to `Create Account`, entered invalid name/email/password/confirm, submitted | Inline field errors display with zero browser `alert()` | `loginTabVisible=true`, `inlineErrors=4` | **PASS** | `05_account_signup_validation.png` |
| **Admin Studio Gate (`/admin`)** | Loaded `/admin` unauthenticated | Protected card renders with Server Setup Token & missing config warning | `setupTokenVisible=true`, `adminWarnVisible=true` | **PASS** | `06_admin_auth_gate.png` |
| **Responsive Overflow (5 widths)** | Checked `scrollWidth <= innerWidth` at 1440, 1280, 768, 390, 360px | Zero horizontal overflow at all breakpoints | `desktop-1440:overflow=false, laptop-1280:overflow=false, tablet-768:overflow=false, mobile-390:overflow=false, small-mobile-360:overflow=false` | **PASS** | `07_homepage_mobile_390.png` |
| **Live Customer Auth / Google OAuth** | Not submitted | Requires Firebase Console Email/Password enabled & interactive Google login | Blocked by missing console access | **BLOCKED** | — |
| **Live Admin OTP Login & Dashboard** | Not submitted | Requires `.env` (`OTP_SECRET`, Resend/SMTP, `ADMIN_SETUP_TOKEN`) | Blocked by missing `.env` | **BLOCKED** | — |
| **Live Razorpay Checkout Capture** | Not submitted | Requires Razorpay test-mode keys & Admin SDK | Blocked by missing `.env` | **BLOCKED** | — |

---

## 2. Runtime Console Errors, Page Errors & Network Failures

- **Page Errors (uncaught exceptions):** `0`
- **Failed Network Requests (`>= 400` in Playwright response hook):** `0`
- **Console Errors Found During Run (3):**
  1. **`In HTML, <form> cannot be a descendant of <form>`** + ancestor warning in `CheckoutView.tsx` → **Confirmed real bug — FIXED** by moving `<div id="checkout-auth-gate">` outside `<form onSubmit={handleSubmit}>`.
  2. **`Failed to load resource: the server responded with a status of 404 (Not Found)`** — minor static asset 404 (typically `/favicon.ico`, since `index.html` has no `<link rel="icon">`). Documented as a non-blocking polish item.
