# 06: The model matrix, the gates and online monitoring

**What to build:** Judge calibration, the full matrix across tasks and models, the gating rule applied to `server/models.json`, nightly rollups of online metrics, and the maintainer view. See the spec: "Evaluation", "Online outcomes".

**Blocked by:** 02, 03, 04, 05

**Status:** ready-for-human (David labels the calibration sets; the agent builds the rest)

- [ ] **Calibration:** 30 hint and 15 debrief outputs labelled by David in `evals/calibration/`; `npm run eval -- --calibrate` reports judge agreement within one point; ≥ 80% before gating.
- [ ] **Matrix:** `npm run eval -- --all --models <list>` runs every task; the results Markdown is committed under `evals/results/`; the gating rule (pass ≥ 99%, judge within 0.3 of the best, p95 within budget, cheapest wins) is applied by a script that proposes the `models.json` change with the eval date.
- [ ] **Rollups:** a nightly job (server cron) writes per task and model: calls, validator failures, retries, fallbacks, cost, p95 latency, thumbs; and the outcomes: hinted-move clean recall by arm, out-of-book accuracy before/after debriefs, drills reaching Known within three weeks.
- [ ] **Maintainer view:** `#/admin` (token in the URL hash, server-checked) with the rollups as a table per task; or Langfuse dashboards in v1 if the table is enough.
- [ ] **Smoke:** `npm run smoke-coach` against a deployed URL; documented in `docs/` with the deploy steps.
- [ ] **Gates:** `npm test`, `npm run lint`, `npm run build`; the matrix runs with `fake`.
