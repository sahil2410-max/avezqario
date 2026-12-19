# AVEZQARIO — Premium Streetwear E-Commerce Platform

> **BUILT DIFFERENT. WORN DIFFERENT.**  
> Luxury Indian streetwear storefront built with React, Vite, Tailwind CSS, Express, Firebase Firestore/Auth, and server-verified Razorpay checkout.

## Stack & Architecture Note
- **Frontend:** React 19, Vite, Tailwind CSS v4, TypeScript
- **Backend:** Node.js + Express (`server.ts`)
- **Database & Auth:** Firebase Firestore (Enterprise) & Firebase Authentication (Google Sign-In) — connected via `firebase-applet-config.json`. *Note: Cloud SQL/PostgreSQL was unavailable on this workspace's project, so the project uses Firebase Firestore with hardened `firestore.rules`.*
- **Payments:** Razorpay REST API (`/api/payments/create-order` and HMAC-SHA256 verification at `/api/payments/verify`). No mock or simulated payments are performed.
- **Image Uploads:** Admin-protected Express endpoint (`/api/uploads/image`) using `multer` with strict MIME type checks, 5 MB limit, and path confinement inside `/uploads`.

## Local Setup & Installation
```bash
npm install
npm run dev
```
The Express server mounts Vite middleware and listens on `http://localhost:3000`.

## Environment Variables
Configure the following variables in AI Studio Secrets or `.env` (see `.env.example`):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `RAZORPAY_KEY_ID` | For live payments | Your Razorpay Key ID (public key passed to Razorpay Checkout modal) |
| `RAZORPAY_KEY_SECRET` | For live payments | Server-side Razorpay Key Secret (never exposed to browser) |
| `APP_URL` | Runtime | Public URL of the deployed application |

## Database & Security Rules
- Schema blueprint: `firebase-blueprint.json`
- Security specification & adversarial payloads: `security_spec.md`
- Production security rules: `firestore.rules` (deployed to project `gen-lang-client-0270011987`)

To populate Firestore with the initial AVEZQARIO sample catalog:
1. Sign in with the admin Google account (`shiventerprise.business@gmail.com`).
2. Open **Admin** in the top navigation.
3. Click **Sync Sample Catalog to Firestore**.

## Scripts
- `npm run dev` — Start Express + Vite dev server on port 3000
- `npm run build` — Build frontend bundle to `dist/`
- `npm start` — Run production Express server
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npx --yes tsx --test src/utils/commerce.test.ts` — Run commerce unit tests

## Navigation Management
- Open **Admin Dashboard → Online Store → Navigation Management** to edit, reorder, nest, enable/disable, and publish the storefront menu.
- Published menu data is stored at `navigation/main`. Visitors can read only the published configuration; client writes are denied by `firestore.rules`.
- Publishing calls the `publishNavigation` Firebase callable, which verifies a verified authorized administrator and validates the complete menu tree and URLs before writing with the Admin SDK.
- Deploy the callable and updated rules to the configured Firebase project with `firebase deploy --only functions:publishNavigation,firestore:rules` from the project root. The project must have Firebase Functions enabled and the CLI authenticated.
- The menu supports up to 250 items, 40 items under a parent, and 4 nesting levels to stay within practical Firestore document and interface limits.
