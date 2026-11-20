# Measuring the map's values

The map's values come from the code and the committed data, not from a run of the app (`meta.valuesLabel`).

- `python3 .vision/measure/trees.py` (from the repo root) counts each opening's committed tree: nodes, lines, your moves, mistakes, evals, notes, idea cues and the root's replies (the cues sum to 949: the facts on `pr-hint` and `bp-notes`). Re-run it after `build-tree`, `build-mistakes` or `build-evals` and update the bars in the steps `open-one`, `bp-tree` and `pu-list`.
- The Win% examples (step `st-win`) and the rating conversions (step `cv-fit`) are the code's own formulas worked by hand.
