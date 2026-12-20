# COSMOS — API Error Codes

All `/api/*` error responses return a consistent JSON envelope:

```json
{
  "success": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Human-readable safe message.",
    "requestId": "uuid-correlation-id",
    "retryable": false
  }
}
```

Optional fields inside `error`:
- `provider`: External service name (when applicable).
- `retryAfterSeconds`: Seconds to wait before retrying (`429` / retryable errors).
- `retryable`: Boolean hint for client retry controls.

No stack traces, internal file paths, database credentials, API keys, or raw provider exception text are returned to clients.

| Code | HTTP | Retryable | Meaning |
| --- | --- | --- | --- |
| `INVALID_REQUEST` | `400` | `false` | Request body, query params, or path params failed Zod validation. |
| `INVALID_JSON` | `400` | `false` | Request body contained malformed JSON. |
| `FORBIDDEN_INPUT_FIELD` | `400` | `false` | Client supplied a restricted field (`systemInstruction`, `tools`, `model`, `uid`, `role`, etc.). |
| `AUTH_REQUIRED` | `401` | `false` | Missing or empty `Authorization: Bearer` token on a protected route. |
| `AUTH_INVALID` | `401` | `false` | Malformed JWT or Firebase ID token failed signature/claim verification. |
| `AUTH_EXPIRED` | `401` | `false` | Verified token expired (`auth/id-token-expired`). Client retries once with a forced refresh. |
| `APP_CHECK_REQUIRED` | `401` | `false` | Missing `X-Firebase-AppCheck` header (only when `APP_CHECK_ENFORCE="true"`). |
| `APP_CHECK_INVALID` | `401` | `false` | Invalid `X-Firebase-AppCheck` token (only when `APP_CHECK_ENFORCE="true"`). |
| `CORS_DENIED` | `403` | `false` | Request `Origin` is not on the exact CORS allowlist. |
| `FORBIDDEN` | `403` | `false` | Authenticated user does not own the requested resource. |
| `NOT_FOUND` | `404` | `false` | Resource or `/api/*` endpoint does not exist. |
| `PAYLOAD_TOO_LARGE` | `413` | `false` | Request payload exceeded the route-scoped JSON body size limit. |
| `APP_RATE_LIMIT` | `429` | `true` | COSMOS endpoint rate limit exceeded (`Retry-After` header included). |
| `GEMINI_RATE_LIMIT` | `429` | `true` | Upstream Gemini per-minute rate limit hit. |
| `GEMINI_QUOTA_EXHAUSTED` | `429` | `false` | Upstream Gemini daily/billing quota exhausted. |
| `EXTERNAL_RATE_LIMIT` | `429` | varies | External scientific provider (NASA, NOAA, Open-Meteo, USGS) returned `429`. |
| `FIREBASE_RESOURCE_EXHAUSTED` | `429` | varies | Account backend quota temporarily saturated. |
| `PROVIDER_AUTH_ERROR` | `502` | `false` | Upstream AI service authentication failed (generic message only). |
| `NASA_AUTH_ERROR` | `502` | `false` | Upstream NASA endpoint authentication failed. |
| `GEMINI_MODEL_UNSUPPORTED` | `502` | `false` | Configured Gemini model is unavailable for this credential/endpoint. |
| `NETWORK_ERROR` | `502` | `true` | Upstream transport/DNS/connection error. |
| `EXTERNAL_UNAVAILABLE` | `502` / `503` | varies | Upstream AI or scientific provider returned an error or invalid/empty response. |
| `TIMEOUT` | `504` | `true` | Upstream request exceeded the configured timeout. |
| `INTERNAL_SERVER_ERROR` | `500` | `true` | Unhandled server or database error; details logged server-side with `requestId`. |
