# 27: Choose your own repertoire move

Status: wontfix

Blocked by: —

Size: L

E2E port: 5327 (unused)

## Spec

- Plan item 8 ("choose your own repertoire move", medium, L; amends ADR 0009) and the verifier's "Missing from the plan": the critic's product call (ADR 0009 / 0014).
- **The owner's answer** (`decisions.md`, "Owner's answers to the four product questions", 2026-12-13): "Choosing your own repertoire move: skip for now (ADR 0009 stands). Ticket 27 is wontfix for this pass."

## What to build

Nothing in this pass.

For a later pass, what the review found: each opening's tree teaches one move of yours per position (ADR 0009: Stockfish's best of the moves played at least 5%, within 20 cp the more popular), and the tree holds only the lines after that move, so a learner who wants another move there has no lines to practise after it. Offering a choice would mean building the trees with every candidate's lines (larger data, more evals, costs and notes), a per-learner choice in the progress record (a version 1 field with a default), and Practice, Explore and the plan following it. ADR 0014 already accepts a move within 20 cp as "also good" without teaching its lines.

## Acceptance criteria

None.

## As built

Not built (wontfix).
