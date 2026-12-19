# AVEZQARIO — Read-Only Firestore Rules & Query Security Audit

> **Mode:** Strictly read-only (no existing files modified, no rules deployed, no data touched).
> **Note on Deployed Rules:** The exact text of the remotely deployed Firestore rules from Firebase Console was **not included** in this request. Therefore, this report compares the **verified local `firestore.rules` (845 lines)** against the **verified live unauthenticated REST probe results** and **exact frontend/backend queries**. Once you paste the deployed Rules tab text, a line-by-line remote diff can be appended.

---

## 1. Project & Database Configuration (Verified)
- **Project ID:** `gen-lang-client-0270011987` (`.firebaserc`, `firebase-applet-config.json`)
- **Database ID:** `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` *(Enterprise / Firestore Native, `asia-southeast1`)*
- **`firebase.json` Note:** Lines 2–4 map `"firestore": { "rules": "firestore.rules" }` without an explicit `"database"` field. When deploying rules via Firebase CLI to a **named** database, confirm the CLI targets `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` rather than `(default)`.

---

## 2. Local `firestore.rules` vs Live Remote Behavior

| Collection | Local `firestore.rules` Access | Live Unauthenticated REST Result | Assessment |
| :--- | :--- | :---: | :--- |
| `categories` | `allow get, list: if true;` | **`HTTP 403`** | **Mismatch** — remote rules or DB IAM are blocking public reads |
| `products` | `allow get, list: if true;` | **`HTTP 403`** | **Mismatch** — remote rules or DB IAM are blocking public reads |
| `siteSettings` | `allow get: if true; allow list: if isAdmin();` | **`HTTP 403`** | **Mismatch** (for `list`); test single-doc `get` on `siteSettings/storefront` |
| `navigation` | `allow get: if true; allow list: if isAdmin();` | **`HTTP 403`** | **Mismatch** (for `list`); expected for `list` |
| `pdpFaqConfig` | `allow get: if true; allow list: if isAdmin();` | **`HTTP 403`** | **Mismatch** (for `list`); expected for `list` |
| `globalSellingConfig` | `allow get: if true; allow list: if isAdmin();` | **`HTTP 403`** | **Mismatch** (for `list`); expected for `list` |
| `productReviews` | `allow get, list: if resource.data.status == 'published' \|\| isAdmin();` | **`HTTP 403`** | **Expected** when querying without `where('status', '==', 'published')` |
| `discounts` | `allow get: if true; allow list: if isAdmin();` | **`HTTP 403`** | **Expected** for `list` |
| `users`, `orders`, `subscribers`, `admins`, `inventoryLogs`, `analyticsSessions`, `reviewContacts` | Owner/Admin or Admin only | **`HTTP 403`** | **Expected** |

### Why Public Product / Category Reads Returned HTTP 403
Three possible causes (need the deployed Rules text to confirm which):
1. Remote rules on `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` are currently set to **default-deny / `request.auth != null`**.
2. The `firebase.json` deploy targeted `(default)` instead of `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`.
3. Temporary **Enterprise / AI shared quota** or rules evaluation restriction (your Console screenshot shows *"This database is currently subject to AI shared quota limits"*).

---

## 3. Specific Security Audit Questions (Verified Against Local `firestore.rules`)

| Question | Finding | Severity | Reference |
| :--- | :--- | :---: | :--- |
| **Do `products` expose `costPerItem` or private fields?** | **Yes.** `products` allows `allow get, list: if true;` and `isValidProduct()` includes `costPerItem` (nullable number). Any visitor can read internal unit cost / margin data. | **High** | `firestore.rules` (`products` rule & `isValidProduct`) |
| **Are `draft` products publicly accessible?** | **Yes.** `products` uses `allow get, list: if true;` with **no check** for `resource.data.status != 'draft'`. Draft/unreleased products can be read publicly. | **Medium** | `firestore.rules` (`products` match) |
| **Can customers create orders marked `paid` without verified payment?** | **No (in local rules).** Local `firestore.rules` restricts `allow create` to `incoming().paymentStatus == 'pending'`. *(Not yet verified on remote deployed rules.)* | **Critical (if remote differs)** | `firestore.rules` (`orders` match) |
| **Can anonymous users publish fake reviews?** | **Yes.** `productReviews` `allow create` has **no `isSignedIn()` check** and allows `status == 'published'` immediately. Anyone can post unlimited published reviews. | **Medium** | `firestore.rules:799-810` |
| **Can anonymous users write `analyticsSessions`?** | **Yes (by design).** `analyticsSessions` allows public `create, update` with schema checks. Moderate spam/quota risk under AI shared quota limits. | **Low–Medium** | `firestore.rules` (`analyticsSessions`) |
| **Do customer queries comply with ownership rules?** | **Yes.** `src/App.tsx` queries `orders` with `where('userId', '==', currentUser.uid)` and `users/{uid}/addresses`, both matching `firestore.rules`. | **Pass** | `src/App.tsx` (`hydrateVerifiedUserData`) |
| **Does admin auth logic match rules?** | **Yes (in local rules).** `isAdmin()` accepts `request.auth.token.admin == true`, verified `shiventerprise.business@gmail.com`, or `/admins/{uid}` — matching `src/App.tsx` and `server.ts`. *(Confirm deployed remote rules match.)* | **Pass (local)** | `firestore.rules:40-47`, `src/App.tsx` |

---

## 4. Recommended Minimal Fixes (Do Not Apply Until Approved)
1. **Move `costPerItem` out of public `products` docs** into an admin-only collection (e.g., `productCosts/{productId}`), **or** strip it from public reads via a server-side catalog endpoint.
2. **Hide draft products from public reads:** Change `products` read rule to `allow get, list: if resource.data.status != 'draft' || isAdmin();` and ensure storefront queries filter `where('status', '==', 'active')` (or migrate docs missing `status`).
3. **Require moderation or auth for reviews:** Either default new `productReviews` to `status: 'pending'` (admin approves before publishing) or require `isVerifiedSignedIn()` on `create`.
4. **Target named DB in `firebase.json`:** Explicitly configure `"database": "ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f"` inside `firebase.json` `firestore` block before deploying rules.
5. **Confirm remote `orders` rule:** Deploy local `firestore.rules` only after backing up and diffing against the deployed Rules tab text.

---

## 5. Safe Testing & Deployment Sequence
1. **Export/back up** existing data in `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` from Firebase Console.
2. **Paste & diff** the currently deployed Rules tab text against local `firestore.rules`.
3. **Verify** `siteSettings/storefront` single-doc read and `products` read rules in Firebase Console **Rules Playground**.
4. **Deploy** verified rules explicitly to the named database (`ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`).
5. **Re-run** unauthenticated REST probe confirming `products` and `categories` return `HTTP 200` while `users`, `orders`, `subscribers`, `admins`, `inventoryLogs`, and `reviewContacts` stay `HTTP 403`.
