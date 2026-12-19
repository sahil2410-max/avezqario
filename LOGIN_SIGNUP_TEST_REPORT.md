# AVEZQARIO — Customer Login & Signup Test Report

## 1. Automated Verification Matrix

| Test | Expected Result | Status | Evidence |
| :--- | :--- | :---: | :--- |
| Empty signup form | Validation errors | **PASS** | Chromium `auth_qa.mjs` verified inline errors (`>= 3`) |
| Invalid email | Validation error | **PASS** | `customerAuth.test.ts` + Chromium `auth_qa.mjs` |
| Weak password | Validation error | **PASS** | `customerAuth.test.ts` + Chromium `auth_qa.mjs` |
| Password mismatch | Validation error | **PASS** | `customerAuth.test.ts` + Chromium `auth_qa.mjs` |
| Valid signup | Firebase registration | **BLOCKED** | Requires Email/Password enabled in Firebase Console |
| Duplicate email | Clear error | **PASS (unit) / BLOCKED (live)** | `getFriendlyAuthError('auth/email-already-in-use')` unit-tested |
| Empty login | Validation errors | **PASS** | Chromium `auth_qa.mjs` verified inline errors (`>= 2`) |
| Login password toggle | Toggles `password` ↔ `text` | **PASS** | Chromium `auth_qa.mjs` |
| Incorrect password | Clear error | **PASS (unit) / BLOCKED (live)** | `getFriendlyAuthError('auth/invalid-credential')` unit-tested |
| Valid login | Successful authentication | **BLOCKED** | Requires Email/Password enabled in Firebase Console |
| Google login | Successful OAuth or documented blocker | **BLOCKED** | Button verified in DOM; live OAuth requires Authorized Domains & interactive browser login |
| Forgot password | Validation + reset request | **PASS (validation) / BLOCKED (live)** | Chromium verified Forgot Password view + invalid email error; live send requires Firebase Console |
| Mobile auth layout (390px) | Zero horizontal overflow | **PASS** | Chromium `auth_qa.mjs` |
| Page refresh | Session persists | **BLOCKED (live)** | SDK configured with `browserLocalPersistence` / `browserSessionPersistence` |
| Logout | Session cleared | **PASS (code)** | Calls Firebase `signOut(auth)` and clears `authError` & user-scoped state |
| Protected account page | Correct access control | **PASS** | Renders `<CustomerAuthPanel />` when `!user || !user.emailVerified`; `firestore.rules` enforces `email_verified == true` |

## 2. Build & Unit Test Status
- `npm run lint` (`tsc --noEmit`): **PASS** (`0` errors)
- `npx eslint firestore.rules`: **PASS** (`0` errors)
- Root unit tests (`npx tsx --test`): **60 / 60 PASS** (includes `customerAuth.test.ts`: 5/5)
- Cloud Functions unit tests: **7 / 7 PASS**
- `npm run build`: **PASS** (`515ms`, `AdminDashboardView` code-split)
