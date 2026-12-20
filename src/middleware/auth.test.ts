import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  createAppCheckMonitor,
  createOptionalAuth,
  createRequireAuth,
  hashTokenForCache,
  type AuthRequest,
} from './auth.ts';
import { AuthorizationError, NotFoundError } from '../db/users.ts';

function makeToken(seed: string): string {
  const b64 = (v: string) => Buffer.from(v).toString('base64url');
  return `${b64('{"alg":"RS256","typ":"JWT"}')}.${b64(JSON.stringify({ sub: seed }))}.${b64(`sig-${seed}`)}`;
}

function makeDecoded(uid: string, expOffsetSec = 3600): DecodedIdToken {
  const nowSec = Math.floor(Date.now() / 1000);
  return {
    uid,
    aud: 'diesel-camera-l0bnn',
    auth_time: nowSec,
    exp: nowSec + expOffsetSec,
    iat: nowSec,
    iss: 'https://securetoken.google.com/diesel-camera-l0bnn',
    sub: uid,
    firebase: { identities: {}, sign_in_provider: 'google.com' },
  } as DecodedIdToken;
}

interface MockRes {
  statusCode: number;
  body: Record<string, any> | null;
  headers: Record<string, string>;
  res: Response;
}

function makeMockRes(): MockRes {
  const state: MockRes = {
    statusCode: 200,
    body: null,
    headers: {},
    res: null as unknown as Response,
  };
  state.res = {
    status(code: number) {
      state.statusCode = code;
      return state.res;
    },
    json(payload: Record<string, any>) {
      state.body = payload;
      return state.res;
    },
    setHeader(name: string, value: string) {
      state.headers[name.toLowerCase()] = value;
      return state.res;
    },
  } as unknown as Response;
  return state;
}

function makeMockReq(opts: {
  auth?: string;
  appCheck?: string;
  body?: Record<string, unknown>;
  path?: string;
} = {}): AuthRequest {
  const headers: Record<string, string> = {};
  if (opts.auth !== undefined) headers.authorization = opts.auth;
  if (opts.appCheck !== undefined) headers['x-firebase-appcheck'] = opts.appCheck;

  return {
    headers,
    body: opts.body ?? {},
    path: opts.path ?? '/user/progress',
    requestId: 'req-test-123',
    header(name: string) {
      return headers[name.toLowerCase()];
    },
  } as unknown as AuthRequest;
}

let passed = 0;
let failed = 0;

async function run(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

async function main() {
  const validTokenA = makeToken('user-a');
  const validTokenB = makeToken('user-b');

  await run('requireAuth rejects missing Authorization header with 401 AUTH_REQUIRED', async () => {
    const mw = createRequireAuth(async () => makeDecoded('user-a'));
    const req = makeMockReq();
    const mock = makeMockRes();
    let nextCalled = false;
    await mw(req, mock.res, (() => {
      nextCalled = true;
    }) as NextFunction);

    assert.equal(nextCalled, false);
    assert.equal(mock.statusCode, 401);
    assert.equal(mock.body?.success, false);
    assert.equal(mock.body?.error?.code, 'AUTH_REQUIRED');
  });

  await run('requireAuth rejects empty Bearer token with 401 AUTH_REQUIRED', async () => {
    const mw = createRequireAuth(async () => makeDecoded('user-a'));
    const req = makeMockReq({ auth: 'Bearer   ' });
    const mock = makeMockRes();
    let nextCalled = false;
    await mw(req, mock.res, (() => {
      nextCalled = true;
    }) as NextFunction);

    assert.equal(nextCalled, false);
    assert.equal(mock.statusCode, 401);
    assert.equal(mock.body?.success, false);
    assert.equal(mock.body?.error?.code, 'AUTH_REQUIRED');
  });

  await run('requireAuth rejects malformed non-JWT token before invoking verifier', async () => {
    let verifierCalled = false;
    const mw = createRequireAuth(async () => {
      verifierCalled = true;
      return makeDecoded('user-a');
    });
    const req = makeMockReq({ auth: 'Bearer not-a-jwt' });
    const mock = makeMockRes();
    await mw(req, mock.res, (() => {}) as NextFunction);

    assert.equal(verifierCalled, false);
    assert.equal(mock.statusCode, 401);
    assert.equal(mock.body?.error?.code, 'AUTH_INVALID');
  });

  await run('requireAuth rejects invalid signature error with 401 AUTH_INVALID', async () => {
    const mw = createRequireAuth(async () => {
      const err = new Error('Decoding failed') as Error & { code?: string };
      err.code = 'auth/argument-error';
      throw err;
    });
    const req = makeMockReq({ auth: `Bearer ${validTokenA}` });
    const mock = makeMockRes();
    await mw(req, mock.res, (() => {}) as NextFunction);

    assert.equal(mock.statusCode, 401);
    assert.equal(mock.body?.error?.code, 'AUTH_INVALID');
  });

  await run('requireAuth rejects expired token with 401 AUTH_EXPIRED', async () => {
    const mw = createRequireAuth(async () => {
      const err = new Error('Expired') as Error & { code?: string };
      err.code = 'auth/id-token-expired';
      throw err;
    });
    const req = makeMockReq({ auth: `Bearer ${validTokenA}` });
    const mock = makeMockRes();
    await mw(req, mock.res, (() => {}) as NextFunction);

    assert.equal(mock.statusCode, 401);
    assert.equal(mock.body?.error?.code, 'AUTH_EXPIRED');
  });

  await run('requireAuth rejects decoded token missing uid with 401 AUTH_INVALID', async () => {
    const mw = createRequireAuth(async () => ({ ...makeDecoded('x'), uid: '' }));
    const req = makeMockReq({ auth: `Bearer ${validTokenA}` });
    const mock = makeMockRes();
    await mw(req, mock.res, (() => {}) as NextFunction);

    assert.equal(mock.statusCode, 401);
    assert.equal(mock.body?.error?.code, 'AUTH_INVALID');
  });

  await run('requireAuth sets req.user from verified token ignoring spoofed body uid/role', async () => {
    const mw = createRequireAuth(async (token) =>
      token === validTokenA ? makeDecoded('verified-uid-a') : makeDecoded('verified-uid-b'),
    );
    const req = makeMockReq({
      auth: `Bearer ${validTokenA}`,
      body: { uid: 'victim-uid', userId: 'victim-uid', role: 'admin', isAdmin: true },
    });
    const mock = makeMockRes();
    let nextCalled = false;
    await mw(req, mock.res, (() => {
      nextCalled = true;
    }) as NextFunction);

    assert.equal(nextCalled, true);
    assert.equal(req.user?.uid, 'verified-uid-a');
    assert.equal((req.user as { role?: string })?.role, undefined);
  });

  await run('optionalAuth caches verified tokens using SHA-256 digest and avoids re-verifying', async () => {
    let calls = 0;
    const mw = createOptionalAuth(async () => {
      calls += 1;
      return makeDecoded('user-a');
    });

    const req1 = makeMockReq({ auth: `Bearer ${validTokenA}` });
    const req2 = makeMockReq({ auth: `Bearer ${validTokenA}` });
    await mw(req1, makeMockRes().res, (() => {}) as NextFunction);
    await mw(req2, makeMockRes().res, (() => {}) as NextFunction);

    assert.equal(calls, 1);
    assert.equal(req1.user?.uid, 'user-a');
    assert.equal(req2.user?.uid, 'user-a');

    const digest = hashTokenForCache(validTokenA);
    assert.match(digest, /^[0-9a-f]{64}$/);
    assert.notEqual(digest, validTokenA);
  });

  await run('optionalAuth isolates distinct users and silently skips invalid tokens', async () => {
    const mw = createOptionalAuth(async (token) => {
      if (token === validTokenA) return makeDecoded('user-a');
      if (token === validTokenB) return makeDecoded('user-b');
      throw new Error('invalid');
    });

    const reqA = makeMockReq({ auth: `Bearer ${validTokenA}` });
    const reqB = makeMockReq({ auth: `Bearer ${validTokenB}` });
    const reqBad = makeMockReq({ auth: `Bearer ${makeToken('bad')}` });
    let badNextCalled = false;

    await mw(reqA, makeMockRes().res, (() => {}) as NextFunction);
    await mw(reqB, makeMockRes().res, (() => {}) as NextFunction);
    await mw(reqBad, makeMockRes().res, (() => {
      badNextCalled = true;
    }) as NextFunction);

    assert.equal(reqA.user?.uid, 'user-a');
    assert.equal(reqB.user?.uid, 'user-b');
    assert.equal(reqBad.user, undefined);
    assert.equal(badNextCalled, true);
  });

  await run('appCheckMonitor in monitoring mode logs status without blocking', async () => {
    const mw = createAppCheckMonitor(
      async (token) => {
        if (token === validTokenA) return { appId: 'app-1' };
        throw new Error('bad app check');
      },
      { enforce: false },
    );

    const reqMissing = makeMockReq();
    const reqValid = makeMockReq({ appCheck: validTokenA });
    const reqInvalid = makeMockReq({ appCheck: validTokenB });
    const reqMalformed = makeMockReq({ appCheck: 'bad' });

    let nextCount = 0;
    const next = (() => {
      nextCount += 1;
    }) as NextFunction;

    await mw(reqMissing, makeMockRes().res, next);
    await mw(reqValid, makeMockRes().res, next);
    await mw(reqInvalid, makeMockRes().res, next);
    await mw(reqMalformed, makeMockRes().res, next);

    assert.equal(nextCount, 4);
    assert.equal(reqMissing.appCheckStatus, 'missing');
    assert.equal(reqValid.appCheckStatus, 'valid');
    assert.equal(reqInvalid.appCheckStatus, 'invalid');
    assert.equal(reqMalformed.appCheckStatus, 'invalid');
  });

  await run('appCheckMonitor in enforce mode blocks missing/invalid tokens and allows valid', async () => {
    const mw = createAppCheckMonitor(
      async (token) => {
        if (token === validTokenA) return { appId: 'app-1' };
        throw new Error('bad app check');
      },
      { enforce: true },
    );

    const resMissing = makeMockRes();
    await mw(makeMockReq(), resMissing.res, (() => {}) as NextFunction);
    assert.equal(resMissing.statusCode, 401);
    assert.equal(resMissing.body?.error?.code, 'APP_CHECK_REQUIRED');

    const resMalformed = makeMockRes();
    await mw(makeMockReq({ appCheck: 'bad' }), resMalformed.res, (() => {}) as NextFunction);
    assert.equal(resMalformed.statusCode, 401);
    assert.equal(resMalformed.body?.error?.code, 'APP_CHECK_INVALID');

    const resInvalid = makeMockRes();
    await mw(makeMockReq({ appCheck: validTokenB }), resInvalid.res, (() => {}) as NextFunction);
    assert.equal(resInvalid.statusCode, 401);
    assert.equal(resInvalid.body?.error?.code, 'APP_CHECK_INVALID');

    const reqValid = makeMockReq({ appCheck: validTokenA });
    const resValid = makeMockRes();
    let passedNext = false;
    await mw(reqValid, resValid.res, (() => {
      passedNext = true;
    }) as NextFunction);
    assert.equal(passedNext, true);
    assert.equal(reqValid.appCheckStatus, 'valid');
  });

  await run('AuthorizationError and NotFoundError expose expected HTTP statuses and codes', () => {
    const authErr = new AuthorizationError();
    assert.equal(authErr.status, 403);
    assert.equal(authErr.code, 'FORBIDDEN');

    const notFoundErr = new NotFoundError();
    assert.equal(notFoundErr.status, 404);
    assert.equal(notFoundErr.code, 'NOT_FOUND');
  });

  await run('Static audit: all /api/user/* routes requireAuth and derive uid only from req.user', () => {
    const serverSource = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    const userRouteMatches = [
      ...serverSource.matchAll(/app\.(get|post|put|patch|delete)\(\s*["'](\/api\/user[^"']*)["']([^)]*)\)/g),
    ];

    assert.ok(userRouteMatches.length >= 9, `Expected at least 9 /api/user/* routes, found ${userRouteMatches.length}`);

    for (const match of userRouteMatches) {
      const [full, method, routePath, args] = match;
      assert.ok(
        args.includes('requireAuth'),
        `Route ${method.toUpperCase()} ${routePath} is missing requireAuth: ${full}`,
      );
    }

    const userSectionStart = serverSource.indexOf('// Authenticated User Profile Sync');
    const userSectionEnd = serverSource.indexOf('// Explicit JSON 404 handler');
    assert.ok(userSectionStart > 0 && userSectionEnd > userSectionStart);
    const userSection = serverSource.slice(userSectionStart, userSectionEnd);

    assert.equal(/req\.(body|params|query)\?\.\s*(uid|userId|role|isAdmin)\b/.test(userSection), false);
    assert.equal(/req\.(body|params|query)\.\s*(uid|userId|role|isAdmin)\b/.test(userSection), false);
  });

  await run('Static audit: Firebase Admin SDK avoids IAM-gated deleteUser/getUser/revocation checks', () => {
    const authSrc = fs.readFileSync(path.resolve('src/middleware/auth.ts'), 'utf8');
    const adminSrc = fs.readFileSync(path.resolve('src/lib/firebase-admin.ts'), 'utf8');
    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');

    for (const [label, src] of [
      ['auth.ts', authSrc],
      ['firebase-admin.ts', adminSrc],
      ['server.ts', serverSrc],
    ] as const) {
      assert.equal(/adminAuth\.(deleteUser|getUser|revokeRefreshTokens)\b/.test(src), false, `${label} calls IAM-gated adminAuth method`);
      assert.equal(/verifyIdToken\([^,]+,\s*true\s*\)/.test(src), false, `${label} calls revocation-checked verifyIdToken(token, true)`);
    }
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
