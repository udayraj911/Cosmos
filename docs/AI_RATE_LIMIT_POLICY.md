# COSMOS AI & Data Provider Rate-Limit Policy

## Configurable Environment Policy (`.env.example` & `src/server/quotaMonitor.ts`)
| Environment Variable | Default | Purpose |
|---|---|---|
| `AI_CHAT_RPM` | `6` | `/api/chat` J.A.R.V.I.S. / conversational requests per minute per subject |
| `AI_SCIENCE_RPM` | `6` | `/api/ai/science` general educational/analysis RPM |
| `AI_RESEARCH_RPM` | `2` | `/api/ai/science` live-search `research` mode RPM |
| `AI_INTERPRET_RPM` | `10` | `/api/ai/interpret` structured dataset interpretation RPM |
| `AI_MAX_CONCURRENT_PER_USER` | `1` | Simultaneous in-flight AI requests allowed per authenticated UID or IP |
| `AI_GLOBAL_MAX_CONCURRENT` | `12` | Process-wide simultaneous upstream Gemini requests |
| `AI_RESEARCH_DAILY_LIMIT` | `30` | Daily `research` (web-grounded) allowance per subject |
| `AI_DAILY_REQUEST_LIMIT` | `120` | Total daily AI requests per subject across chat/science/interpret |
| `AI_DAILY_TOKEN_BUDGET` | `120000` | Daily approximate token envelope per subject |
| `AI_MAX_INPUT_LENGTH` | `4000` | Maximum characters accepted in user prompts/messages |
| `AI_MAX_OUTPUT_TOKENS` | `1400` | Hard `max_output_tokens` cap passed to `gemini-helium` |

## Identity & Store Selection
- **Authenticated Users**: Identified by verified Firebase `uid` (via optional Firebase Bearer token check) with per-UID quota/RPM buckets.
- **Anonymous Requests**: Identified by normalized `req.ip` honoring Express `trust proxy` configuration rather than blindly trusting raw headers.
- **Shared Production Store**: Uses atomic Redis REST operations via `UpstashRestRateLimitStore` whenever `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are provisioned, falling back safely to bounded in-memory sliding windows in single-process dev environments.

## Graceful Degraded & Upstream Protections
- **In-Flight Deduplication**: `coalesceInFlight` collapses rapid double-clicks / duplicate concurrent calls for identical keys.
- **Upstream Agency Queueing (`src/server/providerQueue.ts`)**: Per-provider bounded concurrency + inter-request pacing protects NASA POWER, NASA NeoWs, Exoplanet Archive, DONKI, Open-Meteo, NOAA GML, NOAA SWPC, and NASA GISS.
- **No Blind Retry on Quota Exhaustion**: `GEMINI_QUOTA_EXHAUSTED` or `DAILY_QUOTA_EXCEEDED` immediately returns HTTP `429` without hammering upstream APIs; transient RPM/concurrency limits include `Retry-After` headers.
- **Safe Monitoring (`GET /api/ai/status`)**: Exposes aggregate counters (`activeConcurrent`, `totalRequests`, `total429s`, daily remaining allowances for the requester) without exposing raw user prompts, emails, or credentials.
