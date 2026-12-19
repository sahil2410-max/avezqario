# AVEZQARIO — Original Firestore Database Recovery & Verification Report

> **Date:** 2026-12-19 | **Mode:** Strictly **read-only** (no collections, documents, or rules were modified or deleted).

---

## 1. Firebase Project & Configuration Verification

| Setting | Value Verified in Repo | File |
| :--- | :--- | :--- |
| **Firebase Project ID** | `gen-lang-client-0270011987` | `.firebaserc`, `firebase-applet-config.json` |
| **Firestore Database ID** | `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` *(named Enterprise DB — NOT `(default)`)* | `firebase-applet-config.json`, `functions/index.js` |
| **Auth Domain** | `gen-lang-client-0270011987.firebaseapp.com` | `firebase-applet-config.json` |
| **App Init** | `getFirestore(app, firebaseConfig.firestoreDatabaseId)` | `src/lib/firebase.ts` |
| **Rules File** | `firestore.rules` | `firebase.json` |

All configuration files consistently point to the original project (`gen-lang-client-0270011987`) and the original named Firestore database (`ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`).

---

## 2. Safe Read-Only Connectivity Probes (Unauthenticated Firestore REST API)

All 15 collections referenced by AVEZQARIO were probed with **read-only `GET`** requests against:
`https://firestore.googleapis.com/v1/projects/gen-lang-client-0270011987/databases/ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f/documents/{collection}?pageSize=50`

| Collection | Local `firestore.rules` Expects | Live Unauthenticated Result |
| :--- | :--- | :---: |
| `categories` | Public `get, list` | **`HTTP 403`** |
| `products` | Public `get, list` | **`HTTP 403`** |
| `siteSettings` | Public `get` | **`HTTP 403`** |
| `navigation` | Public `get` | **`HTTP 403`** |
| `pdpFaqConfig` | Public `get` | **`HTTP 403`** |
| `globalSellingConfig` | Public `get` | **`HTTP 403`** |
| `productReviews` | Public `get, list` (published) | **`HTTP 403`** |
| `discounts` | Public `get` | **`HTTP 403`** |
| `users` | Verified owner / admin only | **`HTTP 403`** *(expected)* |
| `orders` | Verified owner / admin only | **`HTTP 403`** *(expected)* |
| `subscribers` | Admin only | **`HTTP 403`** *(expected)* |
| `admins` | Verified owner / admin only | **`HTTP 403`** *(expected)* |
| `inventoryLogs` | Admin only | **`HTTP 403`** *(expected)* |
| `analyticsSessions` | Admin only | **`HTTP 403`** *(expected)* |
| `reviewContacts` | Admin only | **`HTTP 403`** *(expected)* |

---

## 3. Existing Data Status
- **Not readable unauthenticated** because the remote Firestore database returned `HTTP 403` for all collections.
- **No data was deleted, recreated, migrated, or seeded.**
- Existing document counts, structures, and database region/location **must be inspected inside Firebase Console** (or with an authenticated `firebase` CLI / service account session).

---

## 4. Key Findings & Issues Requiring Owner Attention
1. **Remote Rules Mismatch (High):** Public storefront collections (`categories`, `products`, `siteSettings`, `navigation`, `pdpFaqConfig`, `globalSellingConfig`, `productReviews`) returned `HTTP 403` unauthenticated, indicating the **remotely deployed rules** on `ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f` are either stricter/default-deny or the database is not currently accessible without auth/IAM.
2. **Backend Catalog/Config Fallback Impact:** `server/globalCommerce.ts` relies on unauthenticated Firestore REST reads for `products` and `globalSellingConfig/main`. Until remote rules allow public reads (or `FIREBASE_SERVICE_ACCOUNT_JSON` is configured), the server falls back to `SEED_PRODUCTS` and `DEFAULT_GLOBAL_SELLING_CONFIG`.
3. **No Local Firebase Admin Credentials:** `GOOGLE_APPLICATION_CREDENTIALS` and `FIREBASE_SERVICE_ACCOUNT_JSON` are unset in this workspace.

---

## 5. Recommended Next Steps (Safe Recovery Order)
1. **Open Firebase Console** → Project `gen-lang-client-0270011987` → **Firestore Database** → select database **`ai-studio-2bc65bb0-ae32-4907-8842-1bcebfef980f`**.
2. Confirm existing collections (`products`, `categories`, `users`, `orders`, etc.) and **record the database region/location**.
3. **Export a backup** (Firestore Import/Export to GCS) before deploying any rule changes.
4. **Compare the currently deployed Rules tab** with the local hardened [firestore.rules](file:///d:/avezqario/firestore.rules).
5. Once reviewed, deploy the verified rules targeting the named database (`firebase deploy --only firestore:rules`).
6. Configure Firebase Authentication (**Email/Password**, **Google**, **Authorized domains**) and re-test customer profile, product/category, and order reads using a dedicated test account.
