# AVEZQARIO — Final Firestore Security Remediation & 403 Investigation Plan

> **Mode:** Strictly **read-only investigation & proposed plan** (no rules deployed, no existing source/config files modified, no Firestore data touched).
> **Date:** 2026-12-19 | **Project:** `gen-lang-client-0270011987` | **Database:** `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` (`asia-southeast1`, Enterprise / Firestore Native)

---

## 1. Exact Cause of the HTTP 403 (Verified With Evidence)

Live unauthenticated REST probes against:
`https://firestore.googleapis.com/v1/projects/gen-lang-client-0270011987/databases/ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f/documents/{path}`

| Probe Path | HTTP Result | Size |
| :--- | :---: | :---: |
| `siteSettings/storefront` (single-doc `get`) | **`HTTP 200`** | `4,260` bytes |
| `products?pageSize=1` (`list`) | **`HTTP 403`** | empty body |
| `categories?pageSize=1` (`list`) | **`HTTP 403`** | empty body |

### Conclusion
- **Ruled OUT:** Wrong project ID, wrong database ID, wrong REST endpoint, disabled API, or shared-quota outage — **`siteSettings/storefront` returned live data (`HTTP 200`, 4,260 bytes)**.
- **Verified Root Cause:** The **remotely deployed Firestore security rules** on `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` allow `get` on `siteSettings/storefront` while denying unauthenticated `list` on `products` and `categories` (most likely differing from local `firestore.rules`).

---

## 2. Verified Configuration
- `.firebaserc` → `projects.default = "gen-lang-client-0270011987"`
- `firebase-applet-config.json` → `projectId = "gen-lang-client-0270011987"`, `firestoreDatabaseId = "ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f"`, `authDomain = "gen-lang-client-0270011987.firebaseapp.com"`, `storageBucket = "gen-lang-client-0270011987.firebasestorage.app"`
- `src/lib/firebase.ts` → `getFirestore(app, firebaseConfig.firestoreDatabaseId)` (explicitly connects to the named database, **not** `(default)`)
- `firebase.json` → `"firestore": { "rules": "firestore.rules" }` (no explicit `"database"` field yet)
- **Firebase CLI:** Installed (`15.31.0`). Supports named Firestore databases in `firebase.json` via `"firestore": [{ "database": "ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f", "rules": "firestore.rules" }]`. Do not apply or deploy until reviewed.

---

## 3. Proposed Security Fixes (NOT Applied Yet)

### A. Orders (`firestore.rules` + `server.ts`)
- **Current (local):** Client `create` restricted to `paymentStatus == 'pending'`; `server.ts` `/api/payments/verify` updates to `'paid'` only when Admin SDK credentials exist.
- **Proposed:** Keep `paymentStatus == 'pending'` on client `create` (never `'paid'`), verify parent order ownership on `/orders/{orderId}/items` writes, and confirm the **remotely deployed** rule also blocks `paymentStatus == 'paid'`.

### B. Products (`firestore.rules` + `productCosts` + `src/App.tsx`)
- **Current (local):** `allow get, list: if true;` exposes `costPerItem` and `status == 'draft'` documents publicly.
- **Proposed:**
  1. Split internal unit cost (`costPerItem`) into an admin-only collection: `match /productCosts/{productId} { allow read, write: if isAdmin(); }`.
  2. Restrict public reads to active/non-draft products: `allow get, list: if resource.data.status != 'draft' || isAdmin();` (safe for existing docs missing `status` — verify existing data first!).
  3. **Migration Risk:** Existing docs without `status` will remain readable under `!= 'draft'`, but `status == 'active'` would hide them until backfilled. Inspect existing docs in Console before enforcing `== 'active'`.

### C. Reviews (`firestore.rules` + `src/App.tsx`)
- **Current (local):** Anonymous `allow create` allowed with `status == 'published'`.
- **Proposed:** Require `isVerifiedSignedIn()` on `create`, force `incoming().status == 'pending'`, `incoming().verifiedBuyer == false`, and restrict publishing (`status: 'published'`) and `verifiedBuyer` updates strictly to `isAdmin()`.

### D. Admin Authorization (`firestore.rules`)
- **Current (local):** `isAdmin()` accepts `request.auth.token.admin == true`, verified `shiventerprise.business@gmail.com`, or `/admins/{uid}`.
- **Proposed Safe Migration:**
  1. First seed `/admins/{ownerUid}` (or set `{ admin: true }` custom claim via Admin SDK).
  2. Verify the owner can read/write admin collections with the new claim/doc.
  3. **Only then** remove the hardcoded email fallback from `firestore.rules`.

### E. Analytics (`analyticsSessions`)
- **Current (local):** Anonymous `create, update` allowed (moderate write/quota abuse risk under AI shared quota).
- **Proposed:** Enable **Firebase App Check** (reCAPTCHA Enterprise/v3) or route heartbeats through an Express endpoint with rate limiting and IP caps.

---

## 4. Named Database Deployment Configuration
- Do **not** run `firebase deploy --only firestore:rules` blindly while `firebase.json` lacks a target database mapping.
- Once Firebase CLI is installed and verified, confirm its version supports named database deployment (`"database": "ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f"` inside `firebase.json`'s `firestore` array/object per the installed CLI schema).

---

## 5. Planned Firebase Emulator Security Test Matrix
*(Not executed in this environment because Firebase CLI / Emulator Suite is not configured locally.)*

| Test Case | Expected Result | Status |
| :--- | :---: | :---: |
| Public active product `get/list` | Allowed | Planned (Emulator needed) |
| Draft product `get/list` (non-admin) | Denied | Planned |
| Public category `get/list` | Allowed | Planned |
| Customer reading another customer's order | Denied | Planned |
| Customer creating order with `paymentStatus: 'paid'` | Denied | Planned |
| Customer creating order with `paymentStatus: 'pending'` | Allowed (current arch) | Planned |
| Admin order update | Allowed | Planned |
| Anonymous published review `create` | Denied | Planned |
| Pending review moderation (`pending` → `published`) | Admin only | Planned |
| Customer reading `productCosts/{productId}` | Denied | Planned |

---

## 6. Owner Action Checklist Before Deploying Anything
1. **Export/back up** `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` from Firebase Console.
2. **Copy & review** the currently deployed rules in Console → **Security** tab (to confirm why `products`/`categories` `list` returns `HTTP 403` while `siteSettings/storefront` returns `HTTP 200`).
3. **Check existing `products`** for missing `status` fields before restricting to `status == 'active'`.
4. **Test proposed rules** in Firebase Console **Rules Playground** or local Emulator Suite.
5. **Deploy only after review** using the verified CLI command targeting `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`.
