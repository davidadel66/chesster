# 01: Tracer bullet: the coach service, providers, tracing and the eval runner

**What to build:** `server/` with one working task end to end (the hint), two provider adapters behind one interface, Langfuse tracing with cost, the validator, the golden set and the eval runner. See the spec: "The harness stack", "Evaluation", "Implementation Decisions".

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] **Service:** `server/` (Node 22, TypeScript, Hono, `tsconfig.server.json`, covered by `npm run lint` and `npm run build`); `GET /health`; `POST /hint`; browser-id header and per-id/per-IP rate limits; Dockerfile with the Stockfish binary; `.env.local` keys `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`, `DATABASE_URL`, `LANGFUSE_*` (server-only; never `VITE_`).
- [ ] **Engine and explorer:** `server/` imports `scripts/stockfish.ts` (MultiPV 3, depth 18) and the cached explorer client; results cached by FEN in Postgres.
- [ ] **Facts pack** (`server/facts.ts`, pure, unit-tested) for the hint.
- [ ] **Providers:** `Provider` interface; `openrouter` adapter (JSON schema via `response_format`, usage and cost from the response); `anthropic` adapter (`@anthropic-ai/sdk`, `claude-opus-5-5`, `output_config.format`, `output_config.effort` per task, cached system block, `fallbacks: "default"`); `server/models.json` maps task → `provider:model`; recorded-response tests for both.
- [ ] **Hint prompt and validator:** `server/prompts/hint.md` (hash on the trace); `server/validate/hint.ts` (legal moves, no numbers, no leakage, length); one retry then fallback `{ fallback: true }`.
- [ ] **Tracing:** one Langfuse trace per call with task, model, prompt hash, facts, output, validator result, usage, cost, latency; `POST /feedback` attaches a score.
- [ ] **Hint cache** keyed by `(moveKey, level, promptHash, model)`.
- [ ] **Golden set and runner:** `evals/hint/cases.json` (80 cases with precomputed facts); `npm run eval -- --task hint --models …` runs the pipeline, the deterministic checks and the judge (`claude-opus-5-5` via the Anthropic adapter, rubric prompt versioned), writes `evals/results/<date>-hint.json` and a Markdown table; `--models fake` uses a canned provider and must reproduce a known pass rate (the runner's own test).
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`; the runner with `fake` passes.
