# COSMOS AI Research & Grounding Pipeline

## Execution Flow (`src/server/researchEngine.ts`)
1. **Strict Schema & Instruction Defense (`src/server/validation.ts`)**
   - Every `/api/ai/science`, `/api/ai/interpret`, and `/api/chat` payload uses `.strict()` Zod validation.
   - Forbidden keys (`systemInstruction`, `systemPrompt`, `tools`, `model`, `apiKey`, `role`, `uid`, `userId`) are rejected immediately with HTTP `400`.
   - User questions, dataset snippets, and retrieved fragments are wrapped with delimiter sanitization (`wrapUntrustedData`, `sanitizeKnowledgeFragment`) and separated from the server-controlled `system_instruction`.
2. **Quota, Concurrency & Coalescing Guards (`src/server/quotaMonitor.ts`)**
   - Per-route RPM limits apply via Express rate limiters backed by `UpstashRestRateLimitStore` when configured or bounded memory fallback.
   - Simultaneous duplicate queries from the same user share a single upstream execution (`coalesceInFlight`).
   - Per-user concurrency and daily quota checks block excess load with HTTP `429` + `Retry-After`.
3. **Curated Corpus Retrieval (`src/server/knowledgeBase/retrieval.ts`)**
   - Selects top `public_curated` documents matching the question, discipline, and mode.
4. **Authoritative Feed & Dataset Hydration (`src/server/datasetGrounder.ts`)**
   - When `providerId` or `datasetRef` is supplied, COSMOS re-fetches verified series/records via its normalized backend engine, applies date/aggregation/unit transforms, and computes descriptive statistics (`n`, `min`, `max`, `mean`, `median`, OLS slope, $R^2$, anomalies).
   - For climate, CO₂, solar storms, NEOs, or exoplanet questions without an explicit dataset, relevant live agency snapshots (NOAA GML CO₂, NASA GISTEMP v4, NOAA SWPC, DONKI, NeoWs, Exoplanet Archive) are fetched opportunistically.
5. **Model & Live Google Search Execution (`@google/genai`)**
   - Invokes `ai.interactions.create` with `model: "gemini-helium"` and top-level `system_instruction`.
   - Enables `tools: [{ type: "google_search" }]` in `research` mode or when live-search intent is explicitly requested.
   - Extracts verified `https://` `url_citation` annotations from `model_output` / `google_search_result` interaction steps.
   - If live search fails cleanly or hits upstream availability limits, retries transparently using COSMOS's curated knowledge base and live API snapshots and flags `liveSearchUnavailableReason` (`researchStatus: "live_search_unavailable"`).
6. **Epistemic Date Separation**
   - System instructions enforce reporting **event occurrence date** separately from **publication or retrieval date** whenever citing current science or space/Earth events.
