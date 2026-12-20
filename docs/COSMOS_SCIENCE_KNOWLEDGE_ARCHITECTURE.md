# COSMOS Scientific Knowledge Architecture

## Overview
COSMOS combines a curated, versioned internal scientific knowledge corpus with live external scientific data adapters and search-grounded AI reasoning. All knowledge retrieval, prompt assembly, dataset re-verification, and upstream model invocation occur strictly on the Express/TypeScript backend (`server.ts`, `src/server/knowledgeBase/`, `src/server/researchEngine.ts`).

## Layered Architecture
1. **Authoritative Source Registry (`src/server/knowledgeBase/sourceRegistry.ts`)**
   - 17 vetted scientific source definitions spanning NASA, NOAA (GML, SWPC), IPCC, WMO, USGS, ESA, JPL/CNEOS, Caltech IPAC, and IAU.
   - Each record tracks `id`, `organization`, `officialUrl` (`https://`), `license`, `updateCadence`, `lastVerifiedDate`, and scientific domains.
2. **Curated Scientific Knowledge Corpus (`climateDocs.ts`, `spaceDocs.ts`, `crossDisciplinaryDocs.ts`)**
   - Covers 15 normalized categories across Climate & Earth Science (10 docs), Space & Astronomy (10 docs), and Cross-Disciplinary reasoning (4 docs).
   - Every document defines multi-level summaries (`beginner`, `intermediate`, `advanced`), mechanisms, governing equations, key empirical values, uncertainties, and misconceptions to refute.
   - All corpus records carry `accessScope: "public_curated"`. Private user accounts, Cloud SQL rows, or uploaded files are never indexed into shared retrieval.
3. **Knowledge Manager & Chunking (`src/server/knowledgeBase/manager.ts`)**
   - Deterministic SHA-256 content hashing (`hashKnowledgeContent`) deduplicates identical updates.
   - Semantic chunking (`chunkKnowledgeDocument`) segments curated documents for bounded retrieval.
   - Supports version upgrades, explicit deprecation (`deprecateDocument`), and age auditing (`findStaleDocuments`).
4. **Grounded Retrieval (`src/server/knowledgeBase/retrieval.ts`)**
   - Executes lexical scoring over titles, tags, equations, and bodies, plus optional `gemini-embedding-2` semantic reranking (`ai.models.embedContent`) when enabled.
   - Sanitizes retrieved excerpts (`sanitizeKnowledgeFragment`) to strip control tags before insertion inside `<knowledge_context>` prompt delimiters.
5. **Server Dataset Grounding (`src/server/datasetGrounder.ts`)**
   - Re-hydrates canonical datasets (`nasa-giss-gistemp-v4`, `noaa-gml-co2`, `open-meteo-era5`, `nasa-power-daily`, `open-meteo-cmip6`, `noaa-swpc-space-weather`, `nasa-donki-space-weather`, `nasa-neo-feed`, `nasa-exoplanet-archive`, `nasa-apod`, `usgs-earthquakes`, `nasa-eonet-events`) directly on the server.
   - Local browser CSV/JSON uploads (`upload-*`) remain explicitly labeled unverified.
