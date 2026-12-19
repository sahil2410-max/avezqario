# AVEZQARIO — Final Test Results

| Check / Suite | Passed | Failed | Skipped | Exit Code | Details |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `npm run lint` (`tsc --noEmit`) | PASS | 0 | 0 | `0` | Zero TypeScript errors |
| `npx eslint firestore.rules` | PASS | 0 | 0 | `0` | Zero rules errors |
| `bun audit` | PASS | 0 | 0 | `0` | `0` vulnerabilities across `501` packages |
| Root unit & security tests (`npx tsx --test`) | **60** | 0 | 0 | `0` | `server/*.test.ts` + `src/utils/*.test.ts` |
| Cloud Functions tests (`node --test`) | **7** | 0 | 0 | `0` | `functions/otpService.test.js` + `globalService.test.js` |
| `npm run build` (Vite 8) | **PASS** | 0 | 0 | `0` | Built in `515ms`; `AdminDashboardView` code-split (`339.75 kB` / `67.38 kB` gzip); main bundle `1,267.91 kB` (`370.32 kB` gzip) |
| Live HTTP & security probes (`localhost:3000`) | **14** | 0 | 0 | `0` | `403` CSRF, `503` missing `OTP_SECRET`, `403` missing `ADMIN_SETUP_TOKEN`, `401` unauth protected endpoints, backup files non-exposed |
| Full-scroll Chromium QA (`qa_browser.mjs`) | **8** | 0 | 0 | `0` | `41/41` images loaded, `0` console errors, `0` page errors, `0` failed requests |

**Total Automated Unit Tests:** **67 passed, 0 failed, 0 skipped.**
**Blocked Live Tests:** Firebase Email/Password, Google OAuth, Admin Email OTP, Razorpay Test Mode, remote `firestore.rules` deploy.
