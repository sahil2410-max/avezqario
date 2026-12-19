# AVEZQARIO — Technical Inspection, Execution & Authentication Audit Report

> **Audit Scope:** Full-stack inspection, local execution verification, authentication/OAuth audit, bug classification, and security review performed **without modifying any existing source code**.
>
> **Audit Date:** 2026-12-19 | **Project Root:** `d:\avezqario`

---

## 1. Project Overview

| Attribute | Verified Value |
| :--- | :--- |
| **Project Name** | **AVEZQARIO** (`react-example` in root `package.json`; `avezqario-functions` in `functions/package.json`) |
| **Tagline** | *BUILT DIFFERENT. WORN DIFFERENT.* |
| **Type** | Full-stack Direct-to-Consumer (D2C) Streetwear E-Commerce Platform |
| **Intended Users** | Domestic (India) & international streetwear shoppers (6 markets: `IN`, `US`, `GB`, `CA`, `AU`, `AE`) and store administrators |
| **Origin** | Originally exported from Google AI Studio (contains `.aistudio/`, `firebase-applet-config.json`, `public/assets/aistudio/`, and Gemini AI Copilot integration) |
| **Primary Firebase Project** | Configured in `.firebaserc` and `firebase-applet-config.json` (named Firestore database ID configured) |

---

## 2. Project Purpose and Functionality

AVEZQARIO is a luxury Indian streetwear storefront and operations console featuring:

- **Storefront (Customer-Facing)**
  - Editorial homepage with hero banner, marquee, brand story, featured collections, and Inner Circle newsletter signup (`subscribers`).
  - Product catalog (`shop` and `collections` views) with category, size, max-price, search, and sort filters.
  - Product Detail Pages (PDP) with variant selection (size/color), stock checks, customizable FAQ accordions (`pdpFaqConfig`), and customer reviews with photo/video uploads (`productReviews`, `reviewContacts`).
  - Multi-country selling & currency conversion (`IN`/`INR`, `US`/`USD`, `GB`/`GBP`, `CA`/`CAD`, `AU`/`AUD`, `AE`/`AED`) with IP/header country detection, manual per-country pricing overrides, and DDU/DDP duty breakdowns.
  - Persistent shopping bag (`localStorage`), full cart page, and checkout with Razorpay order creation & HMAC-SHA256 verification.
  - Customer Account portal with Profile editing, Saved Addresses, Order History & Cancellation, and Wishlist.
  - Editorial & legal pages (`blogs`, `about`, `contact`, `faq`, `store-location`, `size-guide`, policies).
  - Analytics session heartbeat (`analyticsSessions`) with UTM/referrer channel attribution.
- **Admin Studio (`/admin`)**
  - Protected console with custom cookie-based login (plus first-time password setup & password reset flow).
  - Product & Collection CRUD, batch international pricing editor, Inventory adjustment & audit logs (`inventoryLogs`).
  - Order management modal, tracking/AWB updates, Shiprocket X international shipment booking, and email confirmation retries.
  - Customer directory, Newsletter subscribers manager, Discount codes manager, Reviews moderation.
  - Storefront CMS: Site settings, multi-level Navigation manager (`navigation/main`), PDP FAQ manager (`pdpFaqConfig/main`), Global Selling & FX rates manager (`globalSellingConfig/main`), Payment methods status.
  - AI Tools (`AiToolsView.tsx`) powered by Google Gemini (`@google/genai`) with Search Grounding for SEO keyword research and an Admin Copilot.
- **Dual Backend Surface**
  - Primary runtime: Express server (`server.ts`) mounting Vite middleware in dev and serving `dist/` in production.
  - Secondary / deployment target: Firebase Cloud Functions v2 (`functions/index.js`) mirroring admin OTP auth, global quote/FX, Razorpay, and Shiprocket endpoints.

---

## 3. Technology Stack

| Layer | Technology | Version (Installed / Declared) |
| :--- | :--- | :--- |
| **Frontend Framework** | React | `19.3.1` (`^19.0.1` declared) |
| **Language** | TypeScript | `7.0.2` (`^7.0.2` declared) |
| **Build Tool / Dev Server** | Vite | `8.4.2` (`^8.3.0` declared) |
| **Styling** | Tailwind CSS v4 (`@tailwindcss/vite`) | `4.3.5` |
| **Icons / Motion** | `lucide-react`, `motion` | `0.546.0`, `12.43.0` |
| **Backend Server** | Node.js + Express (`tsx` runtime) | Node `v26.2.0`, Express `4.22.3`, `tsx 4.23.15` |
| **Cloud Functions** | Firebase Functions v2 (Node 20 engine) | `firebase-functions ^6.2.0`, `firebase-admin ^13.0.2` |
| **Database** | Firebase Cloud Firestore (named DB) | Client SDK `firebase 13.5.0`, Admin SDK `14.6.0` |
| **Authentication (Customer)** | Firebase Authentication (Google Popup) | `firebase/auth` (`13.5.0`) |
| **Authentication (Admin)** | Custom HMAC-SHA256 cookie session + `scrypt` password hashing | `node:crypto` (`server/adminAuth.ts`) |
| **Payments** | Razorpay REST API + Checkout JS | Direct HTTPS (`api.razorpay.com/v1`) |
| **Email Delivery** | Nodemailer (SMTP) or Resend REST API | `nodemailer 10.6.7`, `api.resend.com` |
| **File Uploads** | Multer (local disk `/uploads`) | `multer 2.5.0` |
| **Shipping** | Shiprocket X REST API (optional) | `apiv2.shiprocket.in` |
| **AI Integration** | Google Gemini API (`@google/genai`) | `2.32.0` (model: `gemini-4-hydrogen`) |
| **FX Rates** | ExchangeRate-API | `open.er-api.com/v6/latest/INR` |
| **Package Manager** | Bun (`bun.lock` present) / npm | Bun `1.4.4`, npm `10.9.9` |
| **Linting** | TypeScript (`tsc --noEmit`), ESLint (Firestore rules only) | ESLint `10.17.0` |

> **Note:** No SQL/PostgreSQL/MongoDB database exists in this project. As documented in `README.md`, Cloud SQL was unavailable so the project uses Firebase Firestore.

---

## 4. Complete Folder Structure

```text
d:\avezqario\
├── .env.example                    # Environment variable template (no .env file present)
├── .firebaserc                     # Default Firebase project alias
├── .gitignore                      # Ignores node_modules, dist, .env*, .data, .firebase
├── bun.lock                        # Bun lockfile (428 packages installed)
├── eslint.config.js                # ESLint config (ONLY checks firestore.rules; ignores src/server)
├── firebase-applet-config.json     # Firebase client web config + named Firestore DB ID
├── firebase-blueprint.json         # JSON Schema blueprint for Firestore entities
├── firebase.json                   # Hosting (dist/), Firestore rules, Cloud Functions config
├── firestore.rules                 # 845-line Firestore Security Rules
├── index.html                      # SPA HTML shell, Google Fonts, Schema.org JSON-LD
├── metadata.json                   # AI Studio app metadata
├── package.json                    # Root scripts and dependencies
├── README.md                       # Project overview & setup notes (contains drift)
├── security_spec.md                # Security invariants & adversarial payload spec
├── server.ts                       # Main Express backend entry point (1,874 lines)
├── tsconfig.json                   # TypeScript compiler configuration
├── vite.config.ts                  # Vite config + copy-unbundled-src-assets plugin
├── .aistudio/artifacts/brain/      # AI Studio artifact directory
├── functions/                      # Firebase Cloud Functions v2 codebase (Node 20)
│   ├── package.json
│   ├── index.js                    # HTTP Cloud Functions (841 lines)
│   ├── otpService.js               # OTP, scrypt password, HMAC session helpers
│   ├── otpService.test.js          # Cloud Functions auth tests (3 tests)
│   ├── globalService.js            # Multi-currency quote & Razorpay HMAC helpers
│   └── globalService.test.js       # Cloud Functions global commerce tests (4 tests)
├── public/
│   └── assets/aistudio/            # ⚠️ 35 leftover backup/config files exposed via HTTP!
├── server/                         # Express backend modules
│   ├── adminAuth.ts                # AdminAuthManager (scrypt, OTP, sessions, CSRF)
│   ├── adminAuth.test.ts           # Unit tests for adminAuth (7 tests)
│   ├── aiAssistant.ts              # Gemini SEO keyword research & Admin Copilot
│   ├── aiAssistant.test.ts         # Unit tests for aiAssistant
│   ├── globalCommerce.ts           # FX sync, Firestore REST reads, quotes, Razorpay verify
│   ├── globalCommerce.test.ts      # Unit tests for globalCommerce
│   └── shiprocket.ts               # Shiprocket X auth, quotes, booking, tracking
└── src/                            # React 19 SPA frontend
    ├── main.tsx                    # React entry point
    ├── index.css                   # Tailwind v4 styles & custom fonts/tokens
    ├── types.ts                    # Shared TypeScript interfaces (648 lines)
    ├── App.tsx                     # Root state, routing, Firestore sync, handlers (2,711 lines)
    ├── assets/images/              # 6 bundled editorial/product JPG images
    ├── lib/
    │   ├── firebase.ts             # Firebase init, Google popup login, authFetch, adminFetch
    │   └── analytics.ts            # Session ID, UTM attribution, Firestore heartbeat
    ├── data/
    │   ├── defaultSettings.ts      # Default storefront settings
    │   ├── editorialContent.ts     # Blog articles & editorial content
    │   └── seedCatalog.ts          # Sample categories & products
    ├── utils/
    │   ├── commerce.ts (+ .test.ts)
    │   ├── globalSelling.ts (+ .test.ts)
    │   ├── navigation.ts (+ .test.ts)
    │   ├── pdpFaq.ts (+ .test.ts)
    │   └── reviews.ts (+ .test.ts)
    └── components/
        ├── AccountView.tsx         # Customer Google-only login & account portal
        ├── AdminDashboardView.tsx  # Main admin shell (2,485 lines)
        ├── CartDrawer.tsx / CartPageView.tsx
        ├── CatalogView.tsx / ProductCard.tsx / ProductDetailView.tsx
        ├── CheckoutView.tsx        # Multi-currency Razorpay checkout
        ├── CountrySelector.tsx / SizeGuideModal.tsx / SafeImage.tsx / ErrorBoundary.tsx
        ├── EditorialPageBanner.tsx / EditorialPages.tsx
        ├── Footer.tsx / Header.tsx / HomeView.tsx
        ├── PdpFaqAccordion.tsx / ProductReviewsSection.tsx
        └── admin/
            ├── AdminAuthView.tsx           # Admin setup / login / OTP / forgot-password UI
            ├── AiToolsView.tsx
            ├── AnalyticsView.tsx
            ├── CollectionEditor.tsx
            ├── CustomerDetailDrawer.tsx
            ├── GlobalSellingView.tsx
            ├── InternationalPricingView.tsx
            ├── NavigationManagerView.tsx
            ├── OrderDetailModal.tsx
            ├── PaymentMethodsView.tsx
            ├── PdpFaqManagerView.tsx
            ├── ProductEditor.tsx
            ├── ReportsView.tsx
            ├── ReviewsManagerView.tsx
            └── SettingsView.tsx
```

---

## 5. Architecture Explanation

AVEZQARIO uses a **hybrid SPA + Express API + Firebase BaaS** architecture with **two disconnected authentication planes**.

```mermaid
flowchart TB
    Browser["Browser (React 19 SPA)"]

    subgraph Express["Express Server (server.ts :3000)"]
        ViteMW["Vite Middleware (dev) / dist/ (prod)"]
        AdminAPI["/api/admin/auth/* (HMAC Cookie)"]
        AdminOps["/api/admin/ai/*, /uploads/image, /shipping/*"]
        PayAPI["/api/payments/* (Firebase ID Token)"]
        PubAPI["/api/health, /api/global/*, /api/contact, /api/reviews/upload"]
        FileStore[(".data/admin-auth.json & /uploads")]
        MemStore["In-Memory Maps (challenges, revocations, rate limits, intents)"]
    end

    subgraph Firebase["Firebase Cloud (gen-lang-client-0270011987)"]
        FBAuth["Firebase Auth (Google Sign-In Popup)"]
        Firestore["Cloud Firestore (Named DB + firestore.rules)"]
        CF["Cloud Functions v2 (functions/index.js — parallel impl)"]
    end

    subgraph External["External APIs"]
        Razorpay["Razorpay REST & Checkout"]
        Email["SMTP (Nodemailer) / Resend API"]
        Shiprocket["Shiprocket X API"]
        Gemini["Google Gemini API"]
        FX["open.er-api.com FX API"]
    end

    Browser -->|"Static / SPA HTML"| ViteMW
    Browser -->|"Google OAuth Popup"| FBAuth
    Browser -->|"Direct SDK read/write"| Firestore
    Browser -->|"Bearer ID Token"| PayAPI
    Browser -->|"HttpOnly Cookie (avezqario_admin_session)"| AdminAPI
    Browser -->|"HttpOnly Cookie"| AdminOps
    Browser -->|"Public requests"| PubAPI

    AdminAPI --> FileStore
    AdminAPI --> MemStore
    AdminAPI --> Email
    PayAPI -->|"verifyIdToken()"| FBAuth
    PayAPI --> Razorpay
    PubAPI -->|"Unauthenticated REST read"| Firestore
    PubAPI --> FX
    AdminOps --> Gemini
    AdminOps --> Shiprocket
    CF --> Firestore
```

### Main Entry Points
- **Frontend:** `index.html` → `src/main.tsx` → `src/App.tsx`
- **Backend (Primary):** `server.ts` (imports `server/adminAuth.ts`, `server/globalCommerce.ts`, `server/aiAssistant.ts`, `server/shiprocket.ts`)
- **Backend (Cloud Functions):** `functions/index.js`

---

## 6. Frontend Architecture

- **State & Routing:** No React Router or Redux/Zustand. `src/App.tsx` (2,711 lines) acts as a monolithic state container and client-side router using `window.history.pushState`, `popstate`, and `resolveNavigationUrlToRoute()` from `src/utils/navigation.ts`.
- **Persistence:**
  - `localStorage`: cart (`avezqario_cart_v1`), wishlist (`avezqario_wishlist_v1`), navigation cache, PDP FAQ cache, selected country, global config cache.
  - `sessionStorage`: analytics session ID, start timestamp, and UTM attribution (`src/lib/analytics.ts`).
  - Firestore direct SDK: catalog (`categories`, `products`), `siteSettings/storefront`, `navigation/main`, `pdpFaqConfig/main`, `globalSellingConfig/main`, `productReviews`, `users`, `orders`, `subscribers`, `discounts`, `inventoryLogs`, `analyticsSessions`.
- **HTTP Helpers (`src/lib/firebase.ts`):**
  - `authFetch(url, init)`: awaits `auth.authStateReady()`, injects `Authorization: Bearer <Firebase ID Token>`. Used for `/api/payments/create-order`, `/api/payments/verify`, and `/api/emails/order-confirmation`.
  - `adminFetch(url, init)`: sends `credentials: 'include'` and header `X-Requested-With: AVEZQARIO-Admin` (for the HttpOnly cookie session). Used for `/api/admin/*`, `/api/uploads/image`, and `/api/shipping/track`.
- **Admin UI Split:** `App.tsx` renders `<AdminAuthView />` when `/admin` is accessed without a valid Express cookie session, and `<AdminDashboardView />` once authenticated. However, Firestore writes inside `<AdminDashboardView />` still require a separate Google Firebase Auth login (`firestoreAdminLinked`).

---

## 7. Backend Architecture

### Express (`server.ts`)
- Binds to `0.0.0.0:3000` (configurable via `PORT`).
- `app.set('trust proxy', 1)`, `app.disable('x-powered-by')`, JSON body limit `1mb`.
- Initializes `firebase-admin` with `{ projectId }` only — **no service account credentials**, so it can call `adminAuth.verifyIdToken()` (public keys) but **cannot** use Admin Firestore SDK.
- Reads public Firestore documents (`products`, `globalSellingConfig/main`) via **unauthenticated REST calls** in `server/globalCommerce.ts` (`fetchPublicFirestoreDoc`, `fetchPublicFirestoreCollection`).
- Stores uploaded product images in `uploads/` (5 MB limit, MIME-checked) and review media in `uploads/reviews/` (8 MB limit, unauthenticated).
- Stores admin password hash & `sessionVersion` in `.data/admin-auth.json` (gitignored, `0600`).
- **Stores volatile security state in memory (`Map`/`Set`):** OTP challenges, password reset tokens, login failure counters/lockouts, revoked JWT/session tokens, pending Razorpay orders, verified payment IDs, emailed order IDs, and rate-limit buckets.

### Cloud Functions v2 (`functions/index.js`)
- Parallel implementation targeting Node 20 with Firebase Secret Manager (`defineSecret`).
- Uses Firestore collections (`adminSecurity/config`, `adminOtpChallenges`, `adminResetTokens`, `adminRevokedSessions`, `fxRatesCache/latest`, `paymentIntents`) instead of local disk/memory.
- Supports **Resend only** (not SMTP).
- Does **not** include brute-force lockout, CSRF checks, CORS headers, or `publishNavigation` (contrary to `README.md`).

---

## 8. Database Architecture (Firestore)

Database ID: configured named Firestore database in `firebase-applet-config.json` (not `(default)`).

| Collection / Path | Access Pattern (`firestore.rules`) | Purpose |
| :--- | :--- | :--- |
| `/test/connection` | `get`: public | Startup connectivity probe |
| `/users/{userId}` | `get`: owner/admin; `list`: admin; `create/update`: verified owner/admin; `delete`: admin | Customer profiles (`uid`, `name`, `email`, `phone`) |
| `/users/{userId}/addresses/{id}` | `get/list/delete`: owner/admin; `create/update`: verified owner | Saved domestic/intl shipping addresses |
| `/users/{userId}/cart/{itemId}` | Verified owner only | Defined in rules (currently unused; frontend uses `localStorage`) |
| `/users/{userId}/wishlist/{prodId}` | Verified owner only | Defined in rules (currently unused; frontend uses `localStorage`) |
| `/categories/{id}` | Read: public; Write: admin | Product collections |
| `/products/{id}` | Read: public; Write: admin | Catalog items, stock inventory, manual `countryPricing`, `customFaq` |
| `/discounts/{id}` | `get`: public; `list/write`: admin | Promo codes |
| `/orders/{orderId}` | `get/list`: owner/admin; `create`: verified signed-in; `update`: admin or owner (cancel / emailStatus); `delete`: admin | Orders with shipping, currency, Razorpay IDs, attribution |
| `/orders/{orderId}/items/{itemId}` | `get/list/create`: parent order owner/admin; `update/delete`: admin | Order line items |
| `/subscribers/{id}` | `create`: public; `get/list/update/delete`: admin | Inner Circle newsletter signups |
| `/siteSettings/{id}` | `get`: public; `list/write`: admin | Storefront CMS & SEO config |
| `/navigation/{id}` | `get`: public; `list/write`: admin | Dynamic multi-level header menu |
| `/pdpFaqConfig/{id}` | `get`: public; `list/write`: admin | PDP FAQ accordion config & style |
| `/globalSellingConfig/{id}` | `get`: public; `list/write`: admin | Markets, FX margin, rounding, DDU/DDP |
| `/admins/{userId}` | `get`: owner/admin; `list/create/delete`: admin | Secondary admin UID allowlist |
| `/analyticsSessions/{id}` | `create/update`: public; `get/list/delete`: admin | Live storefront traffic telemetry |
| `/inventoryLogs/{id}` | Admin only | Stock adjustment audit trail |
| `/productReviews/{id}` | Read: published or admin; `create`: public; `update`: admin or helpfulCount +1; `delete`: admin | Product reviews & ratings |
| `/reviewContacts/{id}` | `create`: public (must pair with review); `get/list/delete`: admin | Reviewer emails (PII separated from public reviews) |

**No user password hashes or auth credentials exist in Firestore** (except `adminSecurity/config` used exclusively by Cloud Functions).

---

## 9. API Endpoints Documentation

### Express Server (`server.ts`)

| Method | Endpoint | Auth | CSRF | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | No | Returns `{ ok, brand, razorpayConfigured, emailConfigured }` |
| `GET` | `/api/admin/auth/session` | Public | No | Returns session state, `setupRequired`, `otpSecretConfigured`, `emailConfigured` |
| `POST` | `/api/admin/auth/setup` | Public (if unconfigured) | Yes | Sets initial admin password in `.data/admin-auth.json` |
| `POST` | `/api/admin/auth/login` | Public | Yes | **Issues session cookie directly — skips OTP!** |
| `POST` | `/api/admin/auth/resend-otp` | Public | Yes | Dead in current login flow; active for reset flow |
| `POST` | `/api/admin/auth/verify-otp` | Public | Yes | Dead in current login flow (never called because `/login` skips OTP) |
| `POST` | `/api/admin/auth/forgot-password` | Public | Yes | Sends 6-digit reset OTP via SMTP/Resend (returns decoy ID for non-admins) |
| `POST` | `/api/admin/auth/verify-reset-otp` | Public | Yes | Verifies reset OTP, returns `resetToken` |
| `POST` | `/api/admin/auth/reset-password` | Public (with `resetToken`) | Yes | Updates password hash, bumps `sessionVersion` |
| `POST` | `/api/admin/auth/logout` | Public | Yes | Adds token to in-memory revocation map, clears cookie |
| `GET` | `/api/admin/protected-check` | Admin Cookie | No | Verifies active admin session |
| `GET` | `/api/admin/ai/status` | Admin Cookie | No | Gemini configuration status |
| `POST` | `/api/admin/ai/seo-research` | Admin Cookie | Yes | Gemini SEO research with search grounding |
| `POST` | `/api/admin/ai/manage` | Admin Cookie | Yes | Gemini Admin Copilot |
| `POST` | `/api/admin/navigation/validate` | Admin Cookie | Yes | Validates navigation tree JSON |
| `POST` | `/api/admin/pdp-faq/validate` | Admin Cookie | Yes | Validates PDP FAQ items & styles |
| `POST` | `/api/admin/global/verify-razorpay` | Admin Cookie | Yes | Probes Razorpay credentials & currency support |
| `POST` | `/api/admin/global/test-shiprocket` | Admin Cookie | Yes | Tests Shiprocket X login & pickup locations |
| `POST` | `/api/admin/shipping/book-international` | Admin Cookie | Yes | Books Shiprocket X export order |
| `GET` | `/api/global/config` | Public | No | Global config + FX sync + capability flags |
| `GET` | `/api/global/detect-country` | Public | No | Detects country from proxy/CDN headers |
| `GET` | `/api/global/rates` | Public | No | Cached/live FX rates (`?force=1` refreshes) |
| `POST` | `/api/global/quote` | Public | No | Authoritative server-calculated order quote |
| `POST` | `/api/shipping/quote` | Public | No | Shipping options + order quote breakdown |
| `GET` | `/api/shipping/track` | Admin Cookie **or** Firebase ID Token | No | Tracks AWB via Shiprocket |
| `GET` | `/api/payments/config` | Public | No | Razorpay public key & capability status |
| `POST` | `/api/payments/create-order` | Firebase ID Token (`email_verified`) | No | Creates server-calculated Razorpay order |
| `POST` | `/api/payments/verify` | Firebase ID Token (`email_verified`) | No | HMAC-SHA256 + Razorpay API amount/currency verification |
| `GET` | `/api/emails/status` | Admin Cookie | No | Email provider config status |
| `POST` | `/api/emails/order-confirmation` | Admin Cookie **or** Firebase ID Token | No | Sends confirmation email (no order ownership check for customers!) |
| `POST` | `/api/contact` | Public (IP rate-limited) | No | Sends contact form inquiry email |
| `POST` | `/api/uploads/image` | Admin Cookie | No | Admin image upload (5 MB max) to `/uploads` |
| `POST` | `/api/reviews/upload` | Public (IP rate-limited) | No | Customer review media upload (8 MB max) to `/uploads/reviews` |
| `GET` | `/uploads/*` | Public | No | Serves uploaded files statically (`dotfiles: 'deny'`) |

### Cloud Functions v2 (`functions/index.js`)
Exports: `adminLogin`, `verifyAdminOtp`, `resendAdminOtp`, `forgotAdminPassword`, `verifyResetOtp`, `resetAdminPassword`, `verifyAdminSession`, `adminLogout`, `getFxRates`, `detectVisitorCountry`, `calculateGlobalQuote`, `createPaymentOrder`, `verifyPayment`, `shiprocketTrack`.

*(Missing despite being referenced in `README.md`: `publishNavigation`.)*

---

## 10. Authentication Architecture

This application actually contains **three separate auth concerns** (two implemented, one missing):

1. **Customer Authentication (`src/lib/firebase.ts`, `src/components/AccountView.tsx`, `src/App.tsx`)**
   - Uses **Firebase Authentication** with **Google Sign-In Popup ONLY**.
   - **Email/password registration, email/password login, email verification UI, and customer password reset do NOT exist.**
   - Checkout (`CheckoutView.tsx`) requires `user` (Firebase Auth) and calls `authFetch` (`Authorization: Bearer <ID token>`).
   - `App.tsx` gates profile/address/order loading on `currentUser.emailVerified === true`.
2. **Admin Panel Authentication (`server.ts`, `server/adminAuth.ts`, `src/components/admin/AdminAuthView.tsx`)**
   - Uses custom email + `scrypt` password verification stored in `.data/admin-auth.json` (or `ADMIN_PASSWORD` / `ADMIN_PASSWORD_HASH` env vars).
   - Issues an HMAC-SHA256 signed token (`base64url(payload).base64url(sig)`) stored in an HttpOnly cookie (`avezqario_admin_session`).
   - **Requires `OTP_SECRET` (≥ 32 chars)** even though `/api/admin/auth/login` currently skips OTP!
   - Password reset *does* send a 6-digit OTP email (requires SMTP or Resend).
3. **Admin Firestore Authorization (`firestore.rules` + `App.tsx`)**
   - Completely disconnected from #2!
   - Requires the admin to **also** sign in with Google via Firebase Auth using the hardcoded admin email (or have a doc in `/admins/{uid}`) for Firestore writes to succeed (`firestoreAdminLinked`).

---

## 11. Login Flow Explanation

### A. Customer Normal Login (Email/Password)
**Status: NOT IMPLEMENTED.**
- `src/components/AccountView.tsx` has no email/password form, no validation, and no login handler.
- `src/lib/firebase.ts` does not import or export `signInWithEmailAndPassword` or `sendPasswordResetEmail`.
- `server.ts` has no customer login endpoint.

### B. Admin Email/Password Login (`/admin`)
```mermaid
sequenceDiagram
    actor Admin
    participant UI as AdminAuthView.tsx
    participant API as Express server.ts
    participant Mgr as AdminAuthManager

    Admin->>UI: Enters email + password + Remember Me
    UI->>API: POST /api/admin/auth/login (adminFetch)
    API->>API: verifyAdminCsrf(req)
    API->>Mgr: hasConfiguredSecret() [OTP_SECRET >= 32 chars?]
    alt OTP_SECRET missing
        API-->>UI: 503 OTP_SECRET is not configured
    else OTP_SECRET configured
        API->>Mgr: checkLoginCredentials(email, password, rateKey)
        alt First run (no password set)
            API-->>UI: 409 Initial admin password setup required
        else Invalid email/password
            API-->>UI: 401 Invalid credentials (5 fails => 429 lockout 15m)
        else Valid credentials
            Note over API,UI: BUG: Express skips OTP challenge & email!
            API->>Mgr: issueSessionToken(email, rememberMe)
            API-->>UI: 200 { authenticated: true } + Set-Cookie: avezqario_admin_session
            UI->>UI: Unlocks AdminDashboardView (without Firestore link!)
        end
    end
```

---

## 12. Signup Flow Explanation

**Status: NOT IMPLEMENTED.**
- No customer signup/registration form exists anywhere in `src/`.
- `src/lib/firebase.ts` does not import `createUserWithEmailAndPassword` or `sendEmailVerification`.
- No duplicate-email handling, password strength validation, or customer email verification UI exists.
- The only way a new customer profile document (`/users/{uid}`) is ever created is automatically inside `onAuthStateChanged` (`src/App.tsx:737-754`) on first successful **Google Sign-In**.
- Note: **Admin first-time password setup** exists at `/api/admin/auth/setup`, which is a one-time bootstrap for the pre-authorized admin email — **not** user registration.

---

## 13. Google OAuth Flow Explanation

```mermaid
sequenceDiagram
    actor User
    participant UI as AccountView / CheckoutView / AdminDashboard
    participant FB as src/lib/firebase.ts
    participant Google as Firebase Auth / Google OAuth Popup
    participant App as App.tsx (onAuthStateChanged)
    participant DB as Firestore
    participant API as Express server.ts

    User->>UI: Clicks "CONTINUE WITH GOOGLE"
    UI->>FB: signInWithGoogle() -> signInWithPopup(auth, googleAuthProvider)
    FB->>Google: Opens OAuth popup (authDomain: *.firebaseapp.com)
    alt Hostname not in Firebase Authorized Domains
        Google-->>UI: auth/unauthorized-domain error
    else Popup blocked by browser/webview
        Google-->>UI: auth/popup-blocked error
    else User completes Google sign-in
        Google-->>FB: UserCredential + Firebase ID Token
        FB-->>App: onAuthStateChanged(currentUser)
        App->>App: Checks currentUser.emailVerified
        App->>DB: getDoc/setDoc(/users/{uid})
        App->>DB: Queries addresses & orders
        opt Email == hardcoded ADMIN_EMAIL
            App->>DB: Loads all admin collections
        end
        User->>API: Protected call via authFetch() (Authorization: Bearer ID Token)
        API->>Google: adminAuth.verifyIdToken(token)
        API-->>User: Verifies email_verified == true -> Allows request
    end
```

### Exact Audit Observations on Google OAuth
- **Implementation:** Firebase Authentication client SDK (`signInWithPopup` with default `new GoogleAuthProvider()`). **Not** Passport.js, **not** Google Identity Services One Tap, **not** server-side authorization-code OAuth callback.
- **Client ID Configuration:** `firebase-applet-config.json` contains `apiKey`, `authDomain`, `projectId`, `appId`, `firestoreDatabaseId`, and `oAuthClientId` (actual values intentionally omitted here). `oAuthClientId` is never directly referenced in application code; Firebase Auth manages OAuth internally using `authDomain`.
- **Redirect URIs / Authorized Origins:** Managed in Firebase Console → Authentication → Settings → Authorized domains (and Google Cloud Console OAuth 2.0 Client). Not configurable via `.env`.
- **Missing / Incomplete Pieces:**
  1. **No `signInWithRedirect` fallback** when popups are blocked (`auth/popup-blocked`) or in mobile in-app browsers.
  2. **No `prompt: 'select_account'`** custom parameter (users with multiple Google accounts cannot easily switch accounts).
  3. **No backend OAuth token exchange / session cookie** — Express trusts Firebase ID tokens via `Bearer` header for payments/emails, while `/admin` ignores Firebase Auth entirely.
  4. **No account linking** (`linkWithCredential` / `fetchSignInMethodsForEmail`) because no second auth provider (email/password) exists yet.
  5. **Local execution limitation:** We cannot verify live Google OAuth sign-in end-to-end without interactively authenticating in a browser and confirming that `localhost` is listed under Firebase Authorized Domains.

---

## 14. Environment Variables Required (Names & Descriptions Only)

No `.env` file exists in the workspace. Below are all environment variables referenced in `.env.example`, `server.ts`, `server/*.ts`, and `functions/index.js`:

| Variable Name | Scope | Required? | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | Express | Optional | HTTP port (defaults to `3000`) |
| `NODE_ENV` | Express | Optional | `production` serves `dist/`; otherwise mounts Vite dev middleware |
| `APP_URL` | Express | Recommended | Public base URL of deployed app (used by CSRF origin allowlist) |
| `ALLOWED_ADMIN_ORIGINS` | Express | Optional | Comma-separated extra origins allowed by `verifyAdminCsrf()` |
| `ADMIN_EMAIL` | Express & CF | Optional | Comma-separated admin email allowlist (falls back to hardcoded email) |
| `ADMIN_PASSWORD` | Express | Optional | Plaintext initial admin password alternative to setup claim |
| `ADMIN_PASSWORD_HASH` | Express | Optional | `scrypt$salt$hash` admin password alternative |
| `ADMIN_NOTIFICATION_EMAIL` | Express | Optional | Recipient for order/contact notification emails |
| `OTP_SECRET` | Express & CF | **Yes (Admin)** | Min 32-char random secret for HMAC OTP & session cookie signing |
| `EMAIL_HOST` | Express | Optional (SMTP) | SMTP server hostname (ignored if Resend is configured) |
| `EMAIL_PORT` | Express | Optional (SMTP) | SMTP port (defaults to `587`; `465` enables TLS) |
| `EMAIL_USER` | Express | Optional (SMTP) | SMTP username |
| `EMAIL_PASSWORD` | Express | Optional (SMTP) | SMTP password / app password |
| `RESEND_API_KEY` | Express & CF | Optional (Email) | Resend API key (required for OTP emails in Cloud Functions) |
| `EMAIL_FROM` | Express & CF | Optional (Email) | Verified sender email address (e.g., `AVEZQARIO <noreply@domain>`) |
| `RAZORPAY_KEY_ID` | Express & CF | For payments | Razorpay public key ID |
| `RAZORPAY_KEY_SECRET` | Express & CF | For payments | Razorpay server secret key |
| `RAZORPAY_INTERNATIONAL_APPROVED` | Express & CF | Optional | Set `true` only after Razorpay approves foreign currencies |
| `RAZORPAY_APPROVED_CURRENCIES` | Express | Optional | Comma-separated approved foreign currency codes |
| `SHIPROCKET_EMAIL` | Express & CF | Optional | Shiprocket X account email |
| `SHIPROCKET_PASSWORD` | Express & CF | Optional | Shiprocket X account password |
| `SHIPROCKET_PICKUP_LOCATION` | Express | Optional | Pickup location name (defaults to `Primary`) |
| `GEMINI_API_KEY` | Express | For AI Tools | Google Gemini API key (`server/aiAssistant.ts`) |
| `DISABLE_HMR` | Vite | Optional | Disables HMR/file watching when set to `true` |

---

## 15. Installation Instructions

Prerequisites detected in workspace:
- Node.js `v26.2.0` (note: `functions/package.json` targets Node `20`)
- Bun `1.4.4` (matches existing `bun.lock`)
- npm `10.9.9`

Install root dependencies cleanly using the existing lockfile:

```bash
bun install --frozen-lockfile
```

*(Alternative with npm if Bun is unavailable: `npm install`, though this generates a `package-lock.json`.)*

*(Optional, only if deploying/developing Cloud Functions: `cd functions && npm install`.)*

---

## 16. Commands to Run the Project

| Task | Command | Notes |
| :--- | :--- | :--- |
| **Start Dev Server (Express + Vite)** | `npm run dev` | Serves frontend + API on `http://localhost:3000` |
| **Production Build** | `npm run build` | Builds frontend bundle to `dist/` |
| **Start Production Server** | `NODE_ENV=production npm start` | Serves `dist/` + API (on PowerShell: `$env:NODE_ENV='production'; npm start`) |
| **TypeScript Type Check** | `npm run lint` | Runs `tsc --noEmit` |
| **Firestore Rules Lint** | `npx eslint firestore.rules` | Uses `@firebase/eslint-plugin-security-rules` |
| **Server & Utils Unit Tests** | `npx tsx --test server/*.test.ts src/utils/*.test.ts` | Runs 53 unit tests |
| **Cloud Functions Unit Tests** | `node --test functions/otpService.test.js functions/globalService.test.js` | Runs 7 unit tests |
| **Generate `OTP_SECRET`** | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` | 64-char hex secret for `.env` |

---

## 17. Current Execution Status

All checks below were actually executed during this audit:

| Check | Status | Observed Result |
| :--- | :--- | :--- |
| Dependency install (`bun install --frozen-lockfile`) | **PASS** | 428 packages installed in 92.15s (warning: 3 blocked postinstall scripts) |
| TypeScript check (`npm run lint`) | **PASS** | Exit code `0`, zero type errors |
| ESLint (`npx eslint firestore.rules`) | **PASS** | Exit code `0`, zero rule violations |
| Unit tests (root `server/` + `src/utils/`) | **PASS** | `53 / 53` passed in 6.26s |
| Unit tests (`functions/`) | **PASS** | `7 / 7` passed in 0.24s |
| Production build (`npm run build`) | **PASS (with warnings)** | Built `dist/` in 20.61s; warnings: `__dirname` deprecation in `vite.config.ts:22`, JS chunk `1,562.55 kB` (> 500 kB) |
| Local dev server (`npm run dev`) | **RUNNING** | Listening on `http://0.0.0.0:3000` (`dotenv`: injected 0 env vars from missing `.env`) |
| `GET /` (SPA HTML) | **HTTP 200** | Serves React app shell |
| `GET /api/health` | **HTTP 200** | `{ ok: true, brand: "AVEZQARIO", razorpayConfigured: false, emailConfigured: false }` |
| `GET /api/admin/auth/session` | **HTTP 200** | `{ authenticated: false, setupRequired: true, otpSecretConfigured: false, emailConfigured: false, emailProvider: "none" }` |
| `GET /api/payments/config` | **HTTP 200** | `configured: false`, `internationalConfigured: false`, `shiprocketConfigured: false` |
| `GET /api/global/config` | **HTTP 200** | Loaded live FX rates (`fxSource: "live_api"`), payments/shipping unconfigured |
| `GET /assets/aistudio/firebase-applet-config_2db7a218.json` | **HTTP 200 (EXPOSURE)** | Confirms backup config files inside `public/` are publicly served |
| `GET /assets/aistudio/firestore_74c38a2d.rules` | **HTTP 200 (EXPOSURE)** | Confirms backup Firestore rules file inside `public/` is publicly served |
| `POST /api/admin/auth/login` (empty JSON, no `Origin`) | **HTTP 400** | Passed CSRF check without `Origin`/`Sec-Fetch-Site` header; failed body validation |
| Live Google Sign-In / Firestore write | **NOT TESTED** | Requires interactive browser login & Firebase Authorized Domain confirmation |

---

## 18. Identified Bugs and Errors

### Critical
1. **No Customer Email/Password Login or Signup Exists**
   - **Files:** `src/lib/firebase.ts:1-25`, `src/components/AccountView.tsx:89-145`
   - **Issue:** Only `signInWithPopup` with `GoogleAuthProvider` exists. No login form, signup form, validation, or password reset for customers.
   - **Solution:** Add Firebase Auth `createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `sendEmailVerification`, and `sendPasswordResetEmail` helpers and clean tabbed Login/Signup/Forgot Password UI in `AccountView.tsx` (while preserving Google Sign-In).
2. **Express Admin Login Skips OTP Verification**
   - **Files:** `server.ts:616-652` (`POST /api/admin/auth/login`), `src/components/admin/AdminAuthView.tsx:113,149-162`, `server/adminAuth.test.ts:51-71`, `functions/index.js:98-167`
   - **Issue:** `/api/admin/auth/login` immediately calls `issueSessionToken()` and sets the session cookie after password check, bypassing the 6-digit OTP step that `AdminAuthView.tsx`, `functions/index.js`, and `adminAuth.test.ts` all expect.
   - **Solution:** Decide whether Express admin login should enforce OTP (requires SMTP/Resend in `.env`) or intentionally remain password-only, and align `server.ts`, `AdminAuthView.tsx`, and `functions/index.js`.
3. **Public Exposure of 35 Backup/Config Files in `public/assets/aistudio/`**
   - **Files:** `public/assets/aistudio/*` (copied into `dist/assets/aistudio/` during build)
   - **Issue:** Includes backup copies of `firebase-applet-config_2db7a218.json`, `firestore_74c38a2d.rules`, `firebase-blueprint_c690309e.json`, `bun_3c7f5b96.lock`, `package-lock_93deec61.json`, `README_c9d00ea2.md`. Confirmed live at HTTP `200`.
   - **Solution:** Remove `public/assets/aistudio/` from the web root (move outside `public/` or delete after backing up) and rebuild `dist/`.
4. **Disconnected Admin Auth vs. Firestore Admin Auth (`firestoreAdminLinked`)**
   - **Files:** `src/App.tsx:266,1168,1197,1277,1344,1656,1739,2248,2277`, `src/components/AdminDashboardView.tsx:764`
   - **Issue:** Signing into `/admin` with email/password does **not** authenticate the user with Firebase Auth. Several handlers silently fake success in local React state/`localStorage`, while others (`handleDeleteProduct`, `handleSaveCategory`, `handleSaveDiscount`, `handleUpdateOrder`, `handleAdjustStock`, `handleSeedCatalog`, etc.) fail with Firestore permission errors.
   - **Solution:** Either unify admin auth on Firebase Auth (recommended: Email/Password + Google + custom claims/allowlist + MFA) or issue Firebase custom tokens from `server.ts` using Firebase Admin SDK with service account credentials.
5. **Missing `.env` Blocks Admin Login & Password Reset**
   - **Files:** `server.ts:632-638`, `server.ts:765-780`
   - **Issue:** Without `OTP_SECRET` (≥ 32 chars), admin login returns HTTP `503`. Without SMTP or Resend credentials, password reset returns HTTP `503`.
   - **Solution:** Create local `.env` from `.env.example` with a generated `OTP_SECRET` and email provider credentials.

### High
6. **Unprotected First-Time Admin Setup Endpoint (`/api/admin/auth/setup`)**
   - **Files:** `server.ts:588-614`, `server/adminAuth.ts:261-277`
   - **Issue:** On a fresh instance where `setupRequired === true`, anyone who knows the hardcoded admin email (currently publicly readable in `public/assets/aistudio/firestore_74c38a2d.rules` and `README.md`) can set the admin password before the owner does.
   - **Solution:** Require an env-provided setup token or seed password via `ADMIN_PASSWORD_HASH` / Firebase Auth console instead of an unauthenticated web claim form.
7. **In-Memory Security State Resets on Restart**
   - **Files:** `server/adminAuth.ts:207-210`, `server/globalCommerce.ts:127-128`, `server.ts:163,361,1049`
   - **Issue:** Revoked admin tokens, OTP challenges, login lockouts, reset tokens, pending Razorpay intents, and rate-limit buckets are lost on restart and not shared across instances. Logged-out cookies become valid again after restart!
   - **Solution:** Persist revocations, challenges, lockouts, and payment intents in Firestore (matching `functions/index.js`) or Redis.
8. **Client-Side Order Creation Trusts Client Totals/Payment Status**
   - **Files:** `firestore.rules:664-671`, `src/App.tsx:1487-1610`
   - **Issue:** Any verified user can write an `/orders/{orderId}` doc directly to Firestore with `paymentStatus: 'paid'` and arbitrary amounts without backend verification.
   - **Solution:** Persist orders server-side inside `/api/payments/verify` using Firebase Admin SDK (after verifying Razorpay signature + amount), and restrict client `create` on `/orders`.
9. **Hardcoded Admin Email Across 5 Files**
   - **Files:** `src/lib/firebase.ts:15`, `server/adminAuth.ts:16`, `functions/otpService.js:12`, `firestore.rules:42`, `src/data/defaultSettings.ts:69` (plus hardcoded blocklist `sahil.ishitech@gmail.com` in `server/adminAuth.ts:65`).
   - **Solution:** Centralize admin authorization via Firebase custom claims (`admin: true`) or `/admins/{uid}` documents + environment config.
10. **Documentation Drift: Missing `publishNavigation` Cloud Function**
    - **Files:** `README.md:48-49`, `functions/index.js`, `src/App.tsx:1214`
    - **Issue:** `README.md` references a `publishNavigation` callable that does not exist anywhere in the codebase.
    - **Solution:** Update `README.md` or implement the callable function if server-side publishing is desired.
11. **Express Has No Admin Firestore Access**
    - **Files:** `server.ts:71-74`, `server/globalCommerce.ts:183-213`
    - **Issue:** `initializeApp({ projectId })` provides no IAM credentials, forcing `globalCommerce.ts` to call the unauthenticated Firestore REST API and blocking server-side order creation/admin management.
    - **Solution:** Configure Application Default Credentials / service account for server-side Firestore operations (only via env secret, never committed).
12. **CSRF Bypass When `Origin` and `Sec-Fetch-Site` Are Absent**
    - **Files:** `server/adminAuth.ts:575-641`
    - **Issue:** `isAllowedAdminCsrfRequest()` returns `true` when both headers are omitted (verified live on `/api/admin/auth/login`).
    - **Solution:** Require the custom header `X-Requested-With: AVEZQARIO-Admin` on state-changing admin routes or reject missing `Origin` in production.

### Medium
13. **Silent Failure for Unverified Email Users in `onAuthStateChanged`**
    - **Files:** `src/App.tsx:722-732`
    - **Issue:** Unverified users are silently dropped with `profile = null`, zero UI feedback, and no resend-verification button. Once email/password signup is added, new users will hit a blank account screen until verified!
14. **Cloud Functions Diverge From Express Auth**
    - **Files:** `functions/index.js:40,64-73,98-167`
    - **Issue:** Different password store (`adminSecurity/config` vs `.data/admin-auth.json`), no brute-force lockout, no CSRF/CORS headers, Resend-only email, hardcoded DB ID, always sets `Secure; SameSite=None` cookies (fails on HTTP localhost).
15. **`AccountView.tsx` Form State Doesn't Sync With Async `profile`**
    - **Files:** `src/components/AccountView.tsx:70-71,78`
    - **Issue:** `useState(profile?.name || ...)` runs once on mount; async Firestore load does not update controlled inputs.
16. **CheckoutView Triggers Google Popup Directly on Submit**
    - **Files:** `src/components/CheckoutView.tsx:341-343`
    - **Issue:** Submitting checkout while logged out silently launches Google popup with no choice for email/password login or clear sign-in prompt.
17. **Order Confirmation Email Endpoint Lacks Ownership Check**
    - **Files:** `server.ts:1375-1495`
    - **Issue:** Any verified customer can invoke `/api/emails/order-confirmation` with arbitrary recipient emails and order content.
18. **Unauthenticated Review Media Upload Endpoint**
    - **Files:** `server.ts:1771-1812`
    - **Issue:** Allows up to 8 MB uploads without authentication; relies only on in-memory IP rate limit (bypassable if `X-Forwarded-For` is spoofed).
19. **Missing `navigate('checkout')` Call in `handleBuyNow`**
    - **Files:** `src/App.tsx:1049-1055`
    - **Issue:** Calls `setView('checkout')` without updating URL history, so page refresh drops users back to the product page.
20. **Business Address Inconsistency**
    - **Files:** `src/data/defaultSettings.ts:48` (`Mumbai, Maharashtra, India`) vs. `server.ts:391,439` (`Surat, India` / `Surat, Gujarat, India`).
21. **Build Warnings, Bundle Size & `package.json` Hygiene**
    - **Files:** `vite.config.ts:22` (`__dirname` warning), `package.json` (dev tools `eslint`, `@types/*` in `dependencies`; Node 26 vs `functions/` Node 20; `firebase-admin` v14 vs v13), `dist/assets/index-BLk1hiTN.js` (`1,562.55 kB` single chunk).
22. **ESLint Ignores Entire Application Codebase**
    - **Files:** `eslint.config.js:5`
    - **Issue:** `ignores: ['src/**/*', '*.ts', '*.tsx', '*.js']` leaves all app code unlinted.

### Low
23. **`handleRefreshAnalytics` Missing `addToast` Dependency** (`src/App.tsx:2063`)
24. **Startup `testConnection()` Reads Missing `/test/connection` Doc** (`src/lib/firebase.ts:76-84`)
25. **Missing Express Security Headers** (no `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP in `server.ts`)
26. **Public `GET /discounts/{id}`** (`firestore.rules:655` — enumerable if discount IDs are guessable)

---

## 19. Authentication Issues Summary

| Auth Component | Status | Root Problem |
| :--- | :--- | :--- |
| **Customer Login (Email/Password)** | Missing | Not implemented in `firebase.ts` or `AccountView.tsx` |
| **Customer Signup / Registration** | Missing | Not implemented; no form, validation, or email verification |
| **Customer Logout** | Working (Code Verified) | Calls `signOut(auth)` (`src/lib/firebase.ts:24`) |
| **Google OAuth (Firebase Popup)** | Partial / Unverified Live | Popup-only (no redirect fallback, no `select_account`); requires `localhost` & prod domains in Firebase Authorized Domains |
| **Admin Login (`/admin`)** | Blocked Locally + OTP Bypass | Blocked without `OTP_SECRET`; `server.ts` skips OTP step; disconnected from Firestore admin auth |
| **Admin Password Reset** | Blocked Locally | Requires `OTP_SECRET` + SMTP or Resend credentials |
| **Protected Routes** | Partial | Express cookie checks work on `/api/admin/*`; Firestore rules protect DB paths; client `/admin` UI disconnected from Firestore auth |
| **Session / Token Management** | Partial | In-memory revocation list resets on restart; Firebase ID token checked server-side only on `/api/payments/*` & `/api/emails/*` |

---

## 20. Security Audit Findings

1. **Publicly Served Backup Files (Critical):** `public/assets/aistudio/` exposes Firebase config, Firestore security rules, lockfiles, and specs at HTTP `200`.
2. **Client-Trusted Order Payments in Firestore (High):** `firestore.rules` permits verified clients to create `/orders` with `paymentStatus: 'paid'` and arbitrary totals.
3. **Admin Setup Claim Race (High):** `/api/admin/auth/setup` has no bootstrap secret guard on fresh installs.
4. **Revocation Loss on Restart (High):** Logging out of `/admin` only revokes tokens in memory (`revokedTokens` Map); restarting the server re-enables previously issued cookies until `exp`.
5. **Email Relay Abuse Vector (Medium):** `/api/emails/order-confirmation` allows any verified user to send HTML emails to arbitrary addresses with attacker-controlled fields (values are HTML-escaped, preventing XSS, but spam/phishing risk remains).
6. **Unauthenticated Upload Vector (Medium):** `/api/reviews/upload` accepts 8 MB uploads with only an in-memory per-IP cap.
7. **Positive Security Controls Observed:** `firestore.rules` has strong schema validation, `email_verified` enforcement, `hasOnly()` allowlists, terminal order locks, `timingSafeEqual` for password/HMAC/OTP checks, `scrypt` password hashing, strict MIME & path traversal checks on Multer uploads, HTML escaping in email templates, and zero XSS vectors in PDP FAQ AST parser.

---

## 21. Recommended Fixes (Prioritized)

1. **Immediate Hygiene (Zero Risk)**
   - Move/remove `public/assets/aistudio/` outside `public/` so internal files are never bundled or served.
   - Create `.env` locally (never commit) with `OTP_SECRET`, email provider, Razorpay test keys, and `APP_URL`.
2. **Customer Authentication (Email/Password + Verification + Reset)**
   - Extend `src/lib/firebase.ts` with `registerWithEmail`, `signInWithEmail`, `sendVerificationEmail`, `resetCustomerPassword`, and a `signInWithRedirect` fallback for Google OAuth (plus `getRedirectResult` handling on app load).
   - Add `prompt: 'select_account'` to `GoogleAuthProvider`.
   - Upgrade `src/components/AccountView.tsx` to provide clean tabs: **Sign In**, **Create Account**, **Forgot Password**, plus **Continue with Google**, proper field validation, friendly Firebase error mapping (`auth/email-already-in-use`, `auth/invalid-credential`, `auth/weak-password`, `auth/popup-blocked`, `auth/unauthorized-domain`, `auth/account-exists-with-different-credential`), and an **Unverified Email Banner** with a "Resend Verification Email" button.
   - Fix `AccountView.tsx` profile input sync with a `useEffect`.
   - Update `src/App.tsx` `onAuthStateChanged` to handle unverified email users cleanly (show verification UI instead of silent clearing) and handle Google account linking / redirect results.
   - Update `CheckoutView.tsx` so clicking Place Order while signed out opens/directs to clear Sign In / Create Account options (supporting both Email/Password and Google).
3. **Admin Authentication Unification & Hardening**
   - Decide on one canonical admin flow: either **(A)** keep Express email+password+OTP and align `server.ts` `/api/admin/auth/login` to enforce OTP again, or **(B)** unify admin login on Firebase Auth (recommended long-term so `/admin` and Firestore share one session with MFA).
   - Persist revocations, OTP challenges, and lockouts in Firestore (or Redis) instead of in-memory `Map`s.
   - Protect `/api/admin/auth/setup` with a server bootstrap secret or disable it in favor of env/Admin SDK setup.
4. **Checkout & Endpoint Security**
   - Move `/orders` persistence to the server inside `/api/payments/verify` (via Firebase Admin SDK) and lock down client `create` in `firestore.rules`.
   - Verify order ownership in `/api/emails/order-confirmation` and add auth/reCAPTCHA to `/api/reviews/upload`.
   - Tighten `isAllowedAdminCsrfRequest()` for missing `Origin` headers.

---

## 22. Files That Will Need Modification (When Fixes Are Authorized)

| File Path | Reason |
| :--- | :--- |
| `src/lib/firebase.ts` | Add email/password auth, email verification, password reset, `select_account` & redirect fallback for Google OAuth, friendly error mapping |
| `src/components/AccountView.tsx` | Add Login / Signup / Forgot Password forms, validation, verification banner, resend button, async profile sync fix |
| `src/components/CheckoutView.tsx` | Offer Email/Password + Google login prompt when unauthenticated |
| `src/App.tsx` | Handle unverified email state, redirect result on mount, `handleBuyNow` URL push, remove silent fake-success branches once admin auth is unified |
| `server.ts` | Re-enable OTP step on `/api/admin/auth/login` (if keeping 2FA), add order ownership check on `/api/emails/order-confirmation`, harden `/api/admin/auth/setup` |
| `server/adminAuth.ts` | Persist revocations/challenges/lockouts (optional Firestore adapter), tighten CSRF check for missing `Origin` |
| `src/components/admin/AdminAuthView.tsx` | Align messaging & flow with backend OTP decision |
| `firestore.rules` | Eventually restrict client `/orders` creation with `paymentStatus: 'paid'` once moved server-side; optionally migrate admin check off hardcoded email |
| `public/assets/aistudio/` | Remove from `public/` to prevent public HTTP exposure |
| `README.md` | Fix `publishNavigation` documentation drift and document new customer auth setup |
| `.env` (new, gitignored) | Local environment variables (created manually, never committed) |

---

## 23. External Services and Configuration Requirements

1. **Firebase Console (`gen-lang-client-0270011987`)**
   - **Authentication → Sign-in method:** Ensure **Google** AND **Email/Password** providers are enabled.
   - **Authentication → Settings → Authorized domains:** Add `localhost`, `127.0.0.1` (if used), preview domains, and production domain.
   - **Authentication → Templates:** Customize verification & password reset email templates (sender name, action URL).
   - **Firestore Database:** Confirm named database ID matches `firebase-applet-config.json` and deploy updated `firestore.rules` if changed.
2. **Google Cloud Console (OAuth 2.0)**
   - Verify OAuth consent screen status (Testing vs Production) and test users if in Testing mode.
   - Verify Authorized JavaScript origins & redirect URIs include the Firebase `authDomain` handler (`https://<authDomain>/__/auth/handler`) and local/prod origins.
3. **Email Provider (SMTP or Resend)**
   - Required for Admin OTP login/reset emails, order confirmations, and contact form.
   - Provide **either** `RESEND_API_KEY` + `EMAIL_FROM` (recommended; matches Cloud Functions) **or** `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASSWORD`.
4. **Razorpay** (optional for auth work; required for live checkout)
   - `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (use test-mode keys locally).
5. **Shiprocket X** (optional; falls back to manual weight rates)
   - `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_PICKUP_LOCATION`.
6. **Gemini API** (optional; required only for Admin AI Tools)
   - `GEMINI_API_KEY`.

---

## 24. Known Limitations and Missing Functionality

- **No customer email/password authentication** exists yet (this is the primary feature gap).
- **No account linking** between Google and Email/Password yet (must handle `auth/account-exists-with-different-credential` cleanly when adding email/password).
- **No cart/wishlist Firestore sync** (`users/{uid}/cart` and `users/{uid}/wishlist` exist in `firestore.rules` but frontend uses `localStorage` only).
- **No COD or Bank Transfer checkout submission flow** wired in `CheckoutView.tsx` (only Razorpay is wired, though flags exist in `SiteSettings.payments` and `/api/payments/config`).
- **No automated E2E / browser tests** (only unit tests exist).
- **No `publishNavigation` Cloud Function** despite `README.md` instructions.
- **Live Google OAuth & live Firestore writes** were not exercised interactively during this read-only audit.
