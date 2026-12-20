import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../../middleware/auth.ts";
import { logDiagnostic } from "../diagnostics.ts";
import { buildErrorEnvelope } from "../security.ts";

function getConfiguredAdminEmails(): Set<string> {
  const raw = process.env.COSMOS_ADMIN_EMAILS ?? "";
  const emails = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return new Set(emails);
}

/**
 * Server-side administrator authorization guard.
 * Requires a verified Firebase ID token (via `requireAuth` upstream) AND either:
 *  - Custom claim `admin === true` or `role === "admin"`, OR
 *  - Verified email (`email_verified === true`) listed in `COSMOS_ADMIN_EMAILS`.
 */
export function requireKnowledgeAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  const user = req.user;
  if (!user || !user.uid) {
    res.status(401).json(
      buildErrorEnvelope({
        code: "AUTH_REQUIRED",
        message: "Please sign in with an administrator account.",
        retryable: false,
        requestId: req.requestId,
      }),
    );
    return;
  }

  const hasAdminClaim = user.admin === true || (user as { role?: unknown }).role === "admin";
  const allowlist = getConfiguredAdminEmails();
  const normalizedEmail = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
  const isAllowlistedEmail =
    Boolean(normalizedEmail) && user.email_verified === true && allowlist.has(normalizedEmail);

  if (!hasAdminClaim && !isAllowlistedEmail) {
    logDiagnostic({
      level: "warn",
      event: "admin_access_denied",
      requestId: req.requestId,
      endpoint: req.path,
      httpStatus: 403,
      errorCode: "FORBIDDEN",
    });
    res.status(403).json(
      buildErrorEnvelope({
        code: "FORBIDDEN",
        message: "Administrator authorization is required to modify the COSMOS knowledge base.",
        retryable: false,
        requestId: req.requestId,
      }),
    );
    return;
  }

  next();
}
