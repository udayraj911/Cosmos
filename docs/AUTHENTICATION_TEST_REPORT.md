# COSMOS — Authentication & Security Test Report

**Test Date:** 2026-12-19  
**Environment:** Local Express + Vite dev server (`http://127.0.0.1:3000`) & automated `tsx` test suites.

## 1. Automated Unit & Static-Audit Tests

### `npx tsx src/middleware/auth.test.ts` — **14 passed, 0 failed**
- `requireAuth` rejects missing `Authorization` header with `401 AUTH_REQUIRED`.
- `requireAuth` rejects empty `Bearer` token with `401 AUTH_REQUIRED`.
- `requireAuth` rejects malformed non-JWT token before calling the verifier (`401 AUTH_INVALID`).
- `requireAuth` rejects invalid signature error with `401 AUTH_INVALID`.
- `requireAuth` rejects expired token (`auth/id-token-expired`) with `401 AUTH_EXPIRED`.
- `requireAuth` rejects decoded token missing `uid` with `401 AUTH_INVALID`.
- `requireAuth` sets `req.user.uid` strictly from the verified token and ignores spoofed `req.body.uid`, `userId`, `role`, and `isAdmin`.
- `optionalAuth` caches verified tokens by SHA-256 digest (not raw token) and avoids duplicate verifier calls.
- `optionalAuth` isolates distinct users and silently lets invalid tokens fall through on public routes.
- `appCheckMonitor` in monitoring mode (`enforce: false`) tags `missing` / `valid` / `invalid` without blocking requests.
- `appCheckMonitor` in enforce mode (`enforce: true`) returns `401 APP_CHECK_REQUIRED` / `APP_CHECK_INVALID` and allows valid tokens.
- `AuthorizationError` exposes `403 FORBIDDEN`; `NotFoundError` exposes `404 NOT_FOUND`.
- Static audit: all `/api/user/*` routes in `server.ts` require `requireAuth` and never read `uid`, `userId`, `role`, or `isAdmin` from `req.body`, `req.params`, or `req.query`.
- Static audit: `auth.ts`, `firebase-admin.ts`, and `server.ts` do not call IAM-gated `adminAuth.deleteUser`, `adminAuth.getUser`, `adminAuth.revokeRefreshTokens`, or revocation-checked `verifyIdToken(token, true)`.

### Regression Suites
- `npx tsx src/components/ConfirmModal.test.ts` — **9 passed, 0 failed**
- `npx tsx src/utils/safeSvg.test.ts` — **12 passed, 0 failed**

## 2. Live HTTP Endpoint Checks (`http://127.0.0.1:3000`)

Executed after restarting the dev server with the hardened `server.ts`:

| Case | Method & Path | HTTP Status | Returned Code | Result |
| --- | --- | --- | --- | --- |
| Health check | `GET /api/health` | `200` | — | PASS |
| Unauthenticated | `GET /api/user/progress` | `401` | `AUTH_REQUIRED` | PASS |
| Unauthenticated | `POST /api/user/progress` | `401` | `AUTH_REQUIRED` | PASS |
| Unauthenticated | `GET /api/user/cosmoses` | `401` | `AUTH_REQUIRED` | PASS |
| Unauthenticated | `POST /api/user/cosmoses` | `401` | `AUTH_REQUIRED` | PASS |
| Unauthenticated | `DELETE /api/user/cosmoses/test-sys` | `401` | `AUTH_REQUIRED` | PASS |
| Unauthenticated | `POST /api/user/sync` | `401` | `AUTH_REQUIRED` | PASS |
| Unauthenticated | `POST /api/user/bio` | `401` | `AUTH_REQUIRED` | PASS |
| Unauthenticated | `GET /api/user/export` | `401` | `AUTH_REQUIRED` | PASS |
| Unauthenticated | `DELETE /api/user/account` | `401` | `AUTH_REQUIRED` | PASS |
| Malformed token (`Bearer not-a-jwt`) | `GET /api/user/progress` | `401` | `AUTH_INVALID` | PASS |
| Malformed token (`Bearer not-a-jwt`) | `GET /api/user/export` | `401` | `AUTH_INVALID` | PASS |
| Malformed token (`Bearer not-a-jwt`) | `DELETE /api/user/account` | `401` | `AUTH_INVALID` | PASS |
| Forged JWT signature | `GET /api/user/progress` | `401` | `AUTH_INVALID` | PASS |
| Forged JWT signature | `GET /api/user/export` | `401` | `AUTH_INVALID` | PASS |
| Forged JWT signature | `DELETE /api/user/account` | `401` | `AUTH_INVALID` | PASS |
| Forged JWT signature | `POST /api/user/sync` | `401` | `AUTH_INVALID` | PASS |

## 3. Tests Requiring Real Browser / Two Signed-In Accounts (Not Executed Here)

Because this environment does not have a headless browser or private signing keys for live Firebase Auth accounts, the following end-to-end tests were **not** executed live against Cloud SQL:

- Real Google Sign-In popup flow, session persistence across page reload, and live silent ID-token refresh after expiration.
- Cross-user live DB test (User A creates `systemId`, User B receives `403 FORBIDDEN` on `POST /api/user/cosmoses` and `DELETE /api/user/cosmoses/:systemId`).
- Live `GET /api/user/export` response verification with a real signed-in account.
- Live `DELETE /api/user/account` transactional DB deletion followed by client `deleteUser(user)` (including `auth/requires-recent-login` handling).
- Email/password registration, email verification, and password reset (provider is not enabled in Firebase Console).
- Firestore Emulator rules tests (not applicable — Cloud Firestore is not used in application code).
