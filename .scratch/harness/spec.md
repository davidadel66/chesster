# Spec: The coaching harness: a backend where a model explains, the engine decides, and every call is measured

Status: ready-for-agent

Agreed with David on 2026-10-06 (no full grilling session; the decisions are recorded here). Builds on `.scratch/gamification/spec.md`, which gives the coach something real to talk about: slips, your games, punishes and bot games. Production deployment is a goal; a backend is in scope.

## Problem Statement

Engines made chess truth cheap and did nothing for learning. The app has the truth (Stockfish evals, the explorer's move shares, a tree per level) and static why-notes, but nobody turns a slip, a lost game or a week of practice into a lesson. Static notes can't react to the move you actually tried, a game debrief can't be precomputed, and "what should I work on this week" needs the learner's record. A language model can do the pedagogy: translate a line into a principle, notice you lose the same structure every week, pace what you study. It can't be trusted to calculate, and it must never be the source of a move or a number. Nothing of this can be shipped responsibly without knowing, per call and per model, whether it's correct, useful and affordable.

## Solution

A small backend ("the coach") with four jobs, each a code-orchestrated workflow around one or two model calls, never an open-ended agent:

1. **Socratic hint.** In Practice, Hint becomes a one-line nudge grounded in the note and the engine's threat, without naming the move. The square ring stays as "Show the square" (a second slip-free step is not added; a hint is still a slip).
2. **Game debrief.** After a bot game or an imported game: the engine finds the first deviation and the two largest mistakes, the explorer says what players at your level do there, and the model writes a three-sentence debrief with a drill to add. The drill becomes a move key in progress, so a lost game feeds spaced repetition.
3. **Weekly plan.** From your progress and games: one thing to fix this week, as a card on `#/progress`, refreshed weekly or on demand.
4. **Note writer and verifier.** At build time, the model drafts the missing why-notes from engine and explorer facts; a verifier checks every checkable claim with chess.js; David reviews the rest. Punish notes (gamification 03) come from the same pipeline.

Three rules hold everywhere:

- **The model explains; the engine decides.** Code assembles a facts pack (position, legal moves, engine top lines, explorer shares, the note, the taught move, the level). The model sees facts and writes prose plus structured fields. It never produces a move that wasn't in the facts, and never a number.
- **Every output is validated before a learner sees it.** Moves parsed with chess.js from the right position; no eval numbers in prose; a hint must not reveal the move. A failed validation gets one retry with the error, then a fallback that needs no model (the static note; an engine-only debrief). The learner is never blocked on the model.
- **Every call is measured.** Each call is a trace with the task, model, prompt version, facts, output, validator result, tokens, cost, latency and later the learner's thumbs. A golden set per task runs across models through OpenRouter; a model serves a task in production only when it passes the gates. We target the cheapest model that passes.

## User Stories

**Hints**
1. As a learner, when I press Hint, I want a one-line nudge ("What is attacking e5, and what else could defend it?") rather than the square, so that I do the recall myself.
2. As a learner, I want the nudge never to name the move, the piece plus its destination, or the eval, so that a hint stays a hint.
3. As a learner, I want "Show the square" under the nudge for when I'm stuck, so that the old help is one step away.
4. As a learner, I want the hint to arrive within about two seconds, or fall back to the square ring, so that Practice never stalls.
5. As a learner, I want a hint to count as a slip exactly as today, so that the schedule stays honest.

**Debriefs**
6. As a learner, after a bot game I want a debrief: where I left book or where the opponent did, my two costliest moves, and for each the better move with a reason in plain words, so that I learn from the game.
7. As a learner, I want the debrief to say what players at my level usually do at the key position, so that advice is realistic.
8. As a learner, I want each debrief to propose one drill (a position and the move to learn), with "Add to practice", so that the lesson enters my spaced repetition.
9. As a learner, I want debriefs for imported Lichess games too (the last ten unmatched games, on demand), so that real games teach me as well.
10. As a learner, I want the engine's numbers shown by the app (eval before and after, in a small table), never written into the prose, so that numbers come from the engine.
11. As a learner, when the model is unavailable, I want an engine-only debrief (the moves, the evals, the better moves) rather than an error, so that I still get something.
12. As a learner, I want a thumbs up or down on each debrief and hint, so that I can say when it helped.

**Weekly plan**
13. As a learner, I want a card on `#/progress`: one line to fix this week, why (my hotspot, due pile or losing opening), and a button that starts it, so that I know what to do.
14. As a learner, I want "New plan" to refresh it on demand (at most once an hour), so that I'm not stuck with a stale one.

**Notes**
15. As the maintainer, I want `npm run write-notes -- <id>` to draft every missing note from the facts pack, run the verifier, and write drafts to a review file, never straight into `notes.json`, so that I keep the last word.
16. As the maintainer, I want the verifier to reject a draft that names an illegal move, an unattacked square, a wrong piece or a number, so that only checkable notes reach me.

**Privacy and operation**
17. As a learner, I want nothing sent to the coach but what the task needs (the position, the moves, my level, and for the plan a summary of my progress), with no username, so that the backend knows little about me.
18. As a learner, I want a per-browser rate limit, so that the service stays up for everyone.
19. As the maintainer, I want every model call traced with cost, so that I can see what the coach spends per day and per model.
20. As the maintainer, I want to run the golden set for a task across a list of models and get a table (pass rate on the deterministic checks, judge score, cost, p95 latency), so that model choice is a measurement.
21. As the maintainer, I want the model for each task in config, so that switching is a config change with a trace field, not a code change.
22. As the maintainer, I want prompts versioned in the repo with their hash on every trace, so that I can tie a regression to a prompt.
23. As the maintainer, I want online metrics: validator failure rate, fallback rate, cost per day, p95 latency, thumbs ratio, each per task and model, so that production is monitored.
24. As the maintainer, I want an A/B flag per browser between the Socratic hint and the square ring, with the next clean-recall rate of hinted moves as the outcome, so that "better at chess" is measured, not assumed.

## The harness stack: options and the choice

**Orchestration.** Four options were weighed:

| Option | What it gives | Why or why not |
|---|---|---|
| Hand-rolled workflows (code calls the engine and the explorer, then one model call with a JSON schema) | Full control, provider-neutral, trivially testable, each step cacheable | **Chosen.** Every job here is a short workflow: the facts are computed by code and the model is called once (twice on retry). There is no open-ended tool loop to manage. |
| A provider-neutral SDK with tool calling (for example the Vercel AI SDK) | One client over many providers, Zod schemas, streaming | Not needed in v1: there is no tool loop and only two providers. Revisit if "ask the coach" chat ships. |
| The Anthropic Tool Runner | A tool loop with hooks | Anthropic-only; and there is no tool loop. |
| Managed Agents | Anthropic hosts the loop and a sandbox, scheduled runs | Overkill: no sandbox, no files, no long sessions. The weekly plan is a cron on our server. |

An "ask the coach" chat with engine and explorer tools is the one job that would need an agent loop; it is out of scope until the four workflows prove themselves on the evals.

**Providers.** Two adapters behind one `Provider` interface, `complete({ task, system, user, schema }) → { object, usage, costUsd, model, latencyMs }`:

- **OpenRouter** (OpenAI-compatible chat completions at `https://openrouter.ai/api/v1`): one key, every candidate model, JSON schema output via `response_format`, usage and cost returned per call. This is the comparison surface and the default for cheap models. Model slugs live in config, never in code.
- **Anthropic SDK** (`@anthropic-ai/sdk`): when the chosen model is Claude in production, the direct adapter gives prompt caching on the stable system block, structured outputs through `output_config.format`, adaptive thinking, and the server-side `fallbacks: "default"` behaviour. Default model `claude-opus-5-5` with `output_config.effort` set per task (hint: low; debrief and plan: medium; notes: high).

The two adapters must produce byte-identical outputs on the golden set for the same Claude model within the schema; a test asserts both validate.

**Runtime and deployment (updated 2026-10-09, see `.scratch/profiles/spec.md`).** The app deploys on Vercel with Supabase for Postgres and Auth, so the coach runs as Vercel functions under `api/` sharing that account, with the engine either as the WebAssembly build inside a function or as a small separate service (decided in ticket 01 by measuring a depth-18 analysis in a function). The description below was written for a standalone Node service and is kept for the parts that don't change: the provider interface, the facts pack, validation, tracing and the evals.

**Original runtime note.** A Node 22 TypeScript service in `server/` (its own `tsconfig.server.json`, bundler resolution; extensionless imports like the rest of the repo), a small fetch-based router (Hono), Stockfish 19 native through the existing `scripts/stockfish.ts` wrapper (imported by `server/`, never by `src/`), one Postgres (traces, eval results, rate limits; Tiger Cloud is available and is fine), Docker image with the engine binary, deployed on a container host with real CPU (Fly.io or a VPS; serverless is a poor fit for an engine). The static app keeps deploying as `dist/` and reads `VITE_COACH_URL`. Secrets (`OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`, `DATABASE_URL`) are server-only and never get a `VITE_` prefix.

**Observability.** Options: Langfuse (open source, self-hostable, traces + datasets + scores + prompt versions), Braintrust (hosted, strong eval UI), Arize Phoenix (open source, OpenTelemetry-native), Helicone (a proxy, pairs well with OpenRouter), plus OpenRouter's own usage page for spend by model. **Chosen: Langfuse**, self-hosted alongside the service (or Langfuse Cloud for v1), because it stores traces, the golden datasets, judge and human scores and prompt versions in one place, has a TypeScript SDK, and is provider-neutral. Every call is one trace; the eval runner writes scores to the same traces. A nightly job rolls up the online metrics into Postgres for the maintainer dashboard (one page at `#/admin`, token-gated, or Langfuse's dashboards in v1).

## Evaluation

Chess gives ground truth, so most of the eval is deterministic and free. The judge is only for what code can't check.

**Golden sets** in `evals/<task>/cases.json`, committed, with the facts pack precomputed and stored in the case (so runs cost no engine time and are reproducible):

| Task | Cases | Source |
|---|---|---|
| hint | 80 positions: every opening, every level, taught and punish moves, some with mate threats | sampled from the trees; 20 hand-picked tricky ones |
| debrief | 40 games: 25 bot-game style, 15 imported-style PGNs, with known deviations and mistakes | real games played by David plus the fixtures |
| plan | 20 synthetic progress records with known "right answers" (a losing opening, a due pile, a hotspot, a fresh account) | hand-built |
| notes | 50 moves that already have human notes | the notes tables, as references |

**Deterministic checks** (pass/fail, 100% automated, on every run and on every production call):
- every SAN or square in the output parses and is legal from the stated position;
- no eval numbers or percentages in prose (digits beside "pawn", "+", "−", "%", "cp");
- hint: does not contain the taught move's SAN, UCI, destination square with the piece's name, or the note's first sentence verbatim;
- debrief: the mistakes named are exactly the ones in the facts; the proposed drill's move is the engine's better move;
- plan: the opening and line named exist in the record;
- notes: every claim the verifier can check holds ("attacks e5": the piece attacks e5 after the move; "develops": the piece left its start square; "wins a pawn": material changes by one; "castles": castling).
- schema valid; length within budget (hint ≤ 160 characters, debrief ≤ 3 sentences per item, note ≤ 240 characters).

**Judge** (an LLM with a rubric; `claude-opus-5-5` through the Anthropic adapter, never a model under test): correctness of reasoning (1–5), clarity for the level (1–5), usefulness (1–5), leakage (hint only, 1–5). Calibration first: David labels 30 hint outputs and 15 debriefs; the judge must agree within one point on ≥ 80% before it gates anything. Judge prompts are versioned like the others.

**The matrix.** `npm run eval -- --task hint --models openrouter:<slug>,openrouter:<slug>,anthropic:claude-opus-5-5` runs every case through the real pipeline (validator included, one retry allowed), then the judge, and writes `evals/results/<date>-<task>.json` plus a Markdown table: deterministic pass rate, retry rate, judge means, mean and p95 latency, cost per 1,000 calls. Candidates start with `claude-haiku-4-5`, `claude-sonnet-5-5` and `claude-opus-5-5`, plus whatever cheap models OpenRouter lists at the time; slugs are config.

**Gates.** A model may serve a task when: deterministic pass ≥ 99% after retry, judge mean within 0.3 of the best model on every rubric line, p95 latency within budget (hint 2 s, debrief 15 s, plan 15 s, notes unbounded). Among passing models, the cheapest serves. The choice and the eval date go into `server/models.json` with a comment.

**Online outcomes** (the ones that say "better at chess"):
- hinted moves: clean recall at the next review, Socratic vs square ring (A/B by browser id, assigned once, stored in progress);
- out-of-book accuracy per opening over the five games after a debrief vs the five before;
- the share of debrief drills that reach Known within three weeks;
- thumbs ratio per task and model.
These are events posted by the app (anonymous browser id, task, model, outcome) and rolled up nightly.

## Implementation Decisions

**Facts pack** (`server/facts.ts`, pure given the engine and explorer results): `{ fen, sideToMove, yourSide, level, legalMoves, taught: { san, uci, note }, engine: { top: [{ san, uci, cp | mate }] (MultiPV 3, depth 18), threat: the opponent's best move if you passed }, explorer: { moves: [{ san, share, games }] }, lineSan }`. The debrief pack adds the game's moves, in-book plies, the deviation, the two largest losses with before/after evals and the better move. The plan pack is a summary of the record (per opening and level: Ready, due, hotspots, games and score), never raw keys. Explorer calls go through the cached client from the build scripts.

**Endpoints:** `POST /hint`, `POST /debrief`, `POST /plan`, `POST /feedback` (thumbs), `POST /events` (outcomes), `GET /health`. Each takes a browser id header for rate limits (per id and per IP; 60 hints an hour, 10 debriefs, 3 plans) and the A/B arm. Responses carry `{ ok, data, model, traceId, fallback: boolean }`.

**Prompts:** `server/prompts/<task>.md`, one stable system block per task (cached), with the facts as the user message. The prompt hash is on every trace. Tasks tell the model what not to do (no moves outside the facts, no numbers) and the validator enforces it.

**Validation:** `server/validate/<task>.ts`, pure, shared with the eval runner. One retry with the validator's message appended; then fallback.

**Caching:** hint results keyed by `(moveKey, level, promptHash, model)` in Postgres: the same hint for the same taught move is served again for free. Debriefs are per game and not cached. Engine results are cached by FEN and depth.

**Client:** `src/coach/client.ts` (fetch with a 2 s hint timeout and a 20 s debrief timeout; a missing `VITE_COACH_URL` means every call resolves to the fallback immediately, so the static app still works with no backend). Practice's Hint shows the nudge card with "Show the square"; the game screen (gamification 04) shows the debrief with Add to practice; the progress page shows the plan card and the Lichess debrief button.

**Progress record (v1, defaults):** `coach: { arm: 'socratic' | 'square', drills: string[] (keys added from debriefs), plan: { text, openingId, bandId, leafId, at } | null }`. Debrief drills are keys the Practice picker treats like taught moves (they join the index under their opening and level).

**Notes pipeline:** `scripts/write-notes.ts` builds the facts pack per missing note (from `notes-todo`), calls the provider, runs the verifier, and writes `src/data/<id>.notes.review.md` (move, facts summary, draft, verifier result). Accepting a draft is a manual copy into `notes.json`, as today.

**Weekly plan job:** computed on demand by the client (the record is in the browser), so the "cron" is a client-side check on `#/progress` load: regenerate when the plan is older than seven days. The server stays stateless about learners.

**Repo conventions:** `server/` and `evals/` get their own tsconfigs and are covered by `npm run lint` and `npm run build`; Vitest covers the pure modules (facts, validators, the eval scorer) with the same `*.test.ts` colocation; Playwright stubs the coach with `page.route` and never calls a model.

## Testing Decisions

- **Vitest:** the validators for every rule above (with cases that must fail); the facts pack from fixture engine and explorer results; the eval scorer (pass rates, means, cost); the provider adapters against recorded responses (no network); the client's timeout and fallback behaviour as a pure state machine.
- **Golden sets:** the eval runner itself is the integration test; `npm run eval -- --task hint --models fake` runs with a fake provider that returns canned outputs (some invalid) and must report the known pass rate.
- **Playwright:** Hint shows a stubbed nudge then "Show the square"; a stubbed debrief renders with Add to practice and the drill shows on `#/progress`; the plan card; the offline fallback with `VITE_COACH_URL` unset.
- **Live smoke:** `npm run smoke-coach` hits a deployed service with three cases per task and checks the validators pass; run before every deploy.

## Out of Scope

- "Ask the coach" free chat with tools (needs an agent loop; after the evals).
- Accounts and sync (the record stays in the browser; the coach stays stateless about learners).
- Fine-tuning; the model is swapped by config, not trained.
- Voice, images, video.
- Any model output that bypasses the validator.

## Further Notes

- OpenRouter is the comparison surface; it loses some Anthropic-native features (caching control, structured output guarantees, fallbacks), which is why the Anthropic adapter exists for the production choice when it is a Claude model. The provider interface keeps both honest.
- Cost expectations at launch (order of magnitude, to be replaced by measurement): a hint is about 1,500 input and 60 output tokens; cached, most hints cost nothing after the first learner. A debrief is about 4,000 input and 400 output tokens. At a cheap model's prices this is cents per active learner per month.
- The eval runner is the thing to build first after the skeleton: no prompt is tuned by feel.
