# COSMOS — Rate Limit Policy

## 1. Store Architecture

- **Production Multi-Instance / Serverless:** Configure `UPSTASH_REDIS_REST_URL` (`https://...`) and `UPSTASH_REDIS_REST_TOKEN`. The limiter executes a **single atomic Redis REST pipeline**:
  1. `INCR rl:<bucket>:<subject>`
  2. `PEXPIRE rl:<bucket>:<subject> <windowMs> NX`
  3. `PTTL rl:<bucket>:<subject>`
  This guarantees TTL assignment cannot be dropped between requests.
- **Development / Fallback:** When Redis env vars are unset (or if Redis is temporarily unreachable), COSMOS falls back to a bounded in-memory store (`max 10,000` keys with periodic cleanup) and emits a warning log in production mode.

## 2. Subject Identification & Proxy Trust

- **Authenticated users:** Keyed by verified Firebase UID (`uid:<decoded.uid>`) from `optionalAuth`/`requireAuth`. Never trusts client-supplied `uid` fields.
- **Unauthenticated users:** Keyed by Express-resolved `req.ip` (`ip:<ip>`).
- **Proxy configuration:** `app.set("trust proxy", parseTrustedProxyHops(process.env.TRUST_PROXY_HOPS, 1))` defaults to `1` hop (Cloud Run) and clamps values to integers `0..3`. It never uses `trust proxy: true`, preventing spoofed `X-Forwarded-For` bypasses.

## 3. Endpoint Policies (per 60-second window)

| Category | Bucket Prefix | Endpoints | Anonymous Limit | Authenticated Limit |
| --- | --- | --- | --- | --- |
| Health | `health` | `GET /api/health` | `180 / min` | `180 / min` |
| AI Chat | `ai-chat` | `POST /api/chat` | `20 / min` | `40 / min` |
| AI Scientific Research | `ai-research` | `POST /api/ai/science` | `15 / min` | `30 / min` |
| Expensive AI Computation | `ai-interpret` | `POST /api/ai/interpret` | `10 / min` | `25 / min` |
| Semantic Search / Embeddings | `search` | `POST /api/search/match`, `POST /api/search/compare` | `20 / min` | `40 / min` |
| Earth Observation Data | `earth-data` | `GET /api/data/earth/*` | `60 / min` | `100 / min` |
| Space Observation Data | `space-data` | `GET /api/data/space/*` | `60 / min` | `100 / min` |
| Account Operations | `user-api` | `POST /api/user/bio`, `GET/POST/DELETE /api/user/cosmoses`, `GET/POST /api/user/progress` | `60 / min`* | `90 / min` |
| Auth-Sensitive Account Ops | `auth-sensitive` | `POST /api/user/sync`, `GET /api/user/export`, `DELETE /api/user/account` | `10 / min`* | `20 / min` |
| Live Translation WebSocket | `ws-translate` | `WS /ws/translate` | `15 connections / min / IP` | `15 connections / min / IP` |

\* Protected `/api/user/*` endpoints also enforce `requireAuth` (`401 AUTH_REQUIRED` when unauthenticated).

## 4. Response Headers & 429 Payload

Every rate-limited HTTP response sets:
- `RateLimit-Policy: <limit>;w=60`
- `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`
- `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`

When exceeded, the server returns **HTTP `429`** with `Retry-After: <seconds>` and:

```json
{
  "success": false,
  "error": {
    "code": "APP_RATE_LIMIT",
    "message": "You've sent several chat messages quickly. Please pause a moment before sending another.",
    "requestId": "...",
    "provider": "cosmos-api",
    "retryAfterSeconds": 42,
    "retryable": true
  }
}
```
