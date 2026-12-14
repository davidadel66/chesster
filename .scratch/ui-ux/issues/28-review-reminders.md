# 28: Review reminders

Status: wontfix

Blocked by: —

Size: L

E2E port: 5328 (unused)

## Spec

- Plan item 8 ("review reminders", medium, L; reopens ADR 0004) and the verifier's "Missing from the plan": the critic's product call.
- **The owner's answer** (`decisions.md`, "Owner's answers to the four product questions", 2026-12-13): "Review reminders: skip for now. Ticket 28 is wontfix for this pass."

## What to build

Nothing in this pass.

For a later pass, what the review found: a reminder must be sent while the app is closed, which needs a sender on a schedule (an email or a web push from a server job), and ADR 0004 chose no scheduled job (a visit syncs). A web push also needs the PWA (ticket 21), a push subscription stored on the account, and a permission prompt; an email needs the account's address and an unsubscribe. The due counts would come from the account's progress record on the server.

## Acceptance criteria

None.

## As built

Not built (wontfix).
