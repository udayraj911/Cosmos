import crypto from 'node:crypto';
import type { Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAppCheck, adminAuth } from '../lib/firebase-admin.ts';
import { logDiagnostic, type DiagnosticRequest } from '../server/diagnostics.ts';
import { buildErrorEnvelope } from '../server/security.ts';

export interface AuthRequest extends DiagnosticRequest {
  user?: DecodedIdToken;
  appCheckStatus?: 'missing' | 'valid' | 'invalid';
}

export type TokenVerifier = (token: string) => Promise<DecodedIdToken>;
export type AppCheckVerifier = (token: string) => Promise<{ appId: string }>;

const MAX_TOKEN_LENGTH = 8192;

function isPlausibleJwt(token: string): boolean {
  if (!token || token.length < 20 || token.length > MAX_TOKEN_LENGTH) return false;
  const parts = token.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0 && /^[A-Za-z0-9_-]+$/.test(p));
}

export function hashTokenForCache(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createRequireAuth(verifier: TokenVerifier) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json(
        buildErrorEnvelope({
          code: 'AUTH_REQUIRED',
          message: 'Please sign in to access this resource.',
          retryable: false,
          requestId: req.requestId,
        }),
      );
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json(
        buildErrorEnvelope({
          code: 'AUTH_REQUIRED',
          message: 'Please sign in to access this resource.',
          retryable: false,
          requestId: req.requestId,
        }),
      );
      return;
    }

    if (!isPlausibleJwt(token)) {
      res.status(401).json(
        buildErrorEnvelope({
          code: 'AUTH_INVALID',
          message: 'Authentication token is invalid. Please sign in again.',
          retryable: false,
          requestId: req.requestId,
        }),
      );
      return;
    }

    try {
      const decoded = await verifier(token);
      if (!decoded?.uid || typeof decoded.uid !== 'string') {
        res.status(401).json(
          buildErrorEnvelope({
            code: 'AUTH_INVALID',
            message: 'Authentication token is invalid. Please sign in again.',
            retryable: false,
            requestId: req.requestId,
          }),
        );
        return;
      }
      req.user = decoded;
      next();
    } catch (error: unknown) {
      const errCode = (error as { code?: string })?.code;
      const code = errCode === 'auth/id-token-expired' ? 'AUTH_EXPIRED' : 'AUTH_INVALID';
      const message =
        code === 'AUTH_EXPIRED'
          ? 'Your session has expired. Please sign in again.'
          : 'Authentication token is invalid. Please sign in again.';
      logDiagnostic({
        level: 'warn',
        event: 'auth_rejected',
        requestId: req.requestId,
        endpoint: req.path,
        httpStatus: 401,
        errorCode: code,
      });
      res.status(401).json(
        buildErrorEnvelope({
          code,
          message,
          retryable: false,
          requestId: req.requestId,
        }),
      );
    }
  };
}

export const requireAuth = createRequireAuth((token) => adminAuth.verifyIdToken(token));

// Best-effort token verification for public routes so authenticated users are
// rate-limited by verified Firebase UID instead of sharing an IP bucket.
// Cache keys are SHA-256 digests so raw bearer ID tokens are never stored in memory.
export function createOptionalAuth(verifier: TokenVerifier) {
  const tokenCache = new Map<string, { decoded: DecodedIdToken; expiresAt: number }>();

  return async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next();
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!isPlausibleJwt(token)) {
      next();
      return;
    }

    const cacheKey = hashTokenForCache(token);
    const now = Date.now();
    const cached = tokenCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      req.user = cached.decoded;
      next();
      return;
    }

    try {
      const decoded = await verifier(token);
      if (decoded?.uid) {
        const tokenExpMs = decoded.exp ? decoded.exp * 1000 : now + 60_000;
        const ttl = Math.min(tokenExpMs - now, 60_000);
        if (ttl > 1000) {
          if (tokenCache.size > 500) {
            const oldest = tokenCache.keys().next().value;
            if (oldest) tokenCache.delete(oldest);
          }
          tokenCache.set(cacheKey, { decoded, expiresAt: now + ttl });
        }
        req.user = decoded;
      }
    } catch {
      // Opportunistic auth must never fail public requests; rate limiter falls back to IP.
    }
    next();
  };
}

export const optionalAuth = createOptionalAuth((token) => adminAuth.verifyIdToken(token));

// Firebase App Check monitoring middleware.
// Starts in monitoring mode (logs status without blocking) until APP_CHECK_ENFORCE="true"
// and a real reCAPTCHA site key is configured in firebase-applet-config.json.
// Never replaces authentication, authorization, or rate limiting.
export function createAppCheckMonitor(
  verifier: AppCheckVerifier,
  options: { enforce?: boolean } = {},
) {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    const enforce = options.enforce ?? process.env.APP_CHECK_ENFORCE === 'true';
    const rawToken = req.header('X-Firebase-AppCheck')?.trim() ?? '';

    if (!rawToken) {
      req.appCheckStatus = 'missing';
      if (enforce) {
        logDiagnostic({
          level: 'warn',
          event: 'app_check_denied',
          requestId: req.requestId,
          endpoint: req.path,
          httpStatus: 401,
          errorCode: 'APP_CHECK_REQUIRED',
        });
        res.status(401).json(
          buildErrorEnvelope({
            code: 'APP_CHECK_REQUIRED',
            message: 'Client attestation token is required.',
            retryable: false,
            requestId: req.requestId,
          }),
        );
        return;
      }
      next();
      return;
    }

    if (!isPlausibleJwt(rawToken)) {
      req.appCheckStatus = 'invalid';
      if (enforce) {
        res.status(401).json(
          buildErrorEnvelope({
            code: 'APP_CHECK_INVALID',
            message: 'Client attestation token is invalid.',
            retryable: false,
            requestId: req.requestId,
          }),
        );
        return;
      }
      next();
      return;
    }

    try {
      await verifier(rawToken);
      req.appCheckStatus = 'valid';
      next();
    } catch {
      req.appCheckStatus = 'invalid';
      logDiagnostic({
        level: 'warn',
        event: enforce ? 'app_check_denied' : 'app_check_monitor_invalid',
        requestId: req.requestId,
        endpoint: req.path,
        httpStatus: enforce ? 401 : undefined,
        errorCode: 'APP_CHECK_INVALID',
      });
      if (enforce) {
        res.status(401).json(
          buildErrorEnvelope({
            code: 'APP_CHECK_INVALID',
            message: 'Client attestation token is invalid.',
            retryable: false,
            requestId: req.requestId,
          }),
        );
        return;
      }
      next();
    }
  };
}

export const appCheckMonitor = createAppCheckMonitor((token) =>
  adminAppCheck.verifyToken(token),
);
