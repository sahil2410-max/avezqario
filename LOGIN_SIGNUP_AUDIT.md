# AVEZQARIO — Customer Login & Signup Audit

> **Project:** `D:\avezqario` | **Local URL:** `http://localhost:3000` | **Firebase Project:** `gen-lang-client-0270011987`

## 1. Current Implementation Inspected
- **Auth Service:** [src/lib/firebase.ts](file:///d:/avezqario/src/lib/firebase.ts) — exports `configureAuthPersistence`, `registerWithEmail`, `signInWithEmail`, `signInWithGoogle` (`prompt: 'select_account'`), `signInWithGoogleRedirect`, `handleGoogleRedirectResult`, `sendVerificationEmail`, `resendVerificationEmail`, `reloadCurrentUser`, `resetCustomerPassword`, `signOutUser` (`logOut` alias).
- **Validation & Error Mapping:** [src/utils/customerAuth.ts](file:///d:/avezqario/src/utils/customerAuth.ts) — `normalizeEmailAddress`, `isValidEmailAddress`, `getCustomerPasswordChecks`, `validateCustomerPasswordStrength`, `validateRegistrationInput`, `validateLoginInput`, `getFriendlyAuthError`.
- **Reusable UI:** [src/components/CustomerAuthPanel.tsx](file:///d:/avezqario/src/components/CustomerAuthPanel.tsx) — Sign In, Create Account, Forgot Password, Email Verification-Required screen (with 60s resend cooldown + refresh), and Google Sign-In (popup + redirect fallback).
- **Integration Points:** [src/components/AccountView.tsx](file:///d:/avezqario/src/components/AccountView.tsx), [src/components/CheckoutView.tsx](file:///d:/avezqario/src/components/CheckoutView.tsx), [src/App.tsx](file:///d:/avezqario/src/App.tsx).

## 2. Original Root Causes Identified (Now Fixed)
1. **No Email/Password Login or Signup existed:** Originally only Google `signInWithPopup` was implemented.
2. **Unverified Users Silently Cleared:** `onAuthStateChanged` previously dropped unverified users with no verification screen or resend control.
3. **Incomplete Post-Verification Hydration:** `handleRefreshVerification` originally only fetched `/users/{uid}`, skipping `addresses`, `orders`, and admin collections.
4. **Checkout Auto-Popup & Nested `<form>` Bug:** Checkout previously triggered Google popup directly on submit; after adding the inline auth panel, it briefly lived inside `<form>` causing a React nesting error.
5. **Async Profile Form State:** `AccountView` did not sync fetched Firestore `profile` fields into controlled inputs.

## 3. Security Audit Findings
- **No passwords stored** in `localStorage` or Firestore (`firestore.rules` uses strict `hasOnly()` allowlists).
- **No privilege escalation** via customer profile fields (`users/{userId}` allows only `uid`, `name`, `email`, `phone`, `createdAt`, `updatedAt`).
- **Email verification enforced** in both React UI and `firestore.rules` (`request.auth.token.email_verified == true`).
- **No unsafe auto-account linking**; `auth/account-exists-with-different-credential` guides users to sign in with their original method.
