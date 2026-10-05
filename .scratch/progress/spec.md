# Spec: Progress: remember what you know, and make it a habit

Status: ready-for-agent

## Problem Statement

Chess Tree forgets you the moment you reload. Practice picks lines without knowing which moves you already know, which ones you keep slipping on, or which you haven't seen in a week. So you can't tell how much of an opening you've actually learnt, the app can't bring back the moves you're about to forget, and nothing gives you a reason to come back tomorrow.

## Solution

The app remembers each of your moves in your browser: a position plus the move the tree teaches you there.
- **States.** Each of your moves is New, Learning or Known.
  - A clean review in Practice moves it along a schedule with growing gaps (1, 3, 7, then 21 days).
  - A slip sends it back to Learning.
- **Practice serves what's due.** It picks lines through moves that are due first, then introduces New moves a few at a time, and tells you when you're caught up.
- **Mastery.** Each opening shows your mastery: the share of its moves you know, at your level and side.
- **Habit.** A daily goal of reviews and a streak give you a reason to come back.
- **Where it shows:**
  - A new progress page brings it together.
  - The gallery shows your mastery on every opening.
  - Two quiet toasts celebrate when you meet your goal and when you master an opening at a level.

Nothing leaves your browser. Progress is one small versioned record, so accounts and sync can come later.

## User Stories

1. As a learner, I want the app to remember which of my moves I know after I close the tab, so that my practice adds up over days.
2. As a learner, I want a move I recall cleanly to come back after a growing gap (1, 3, 7, then 21 days), so that I review it just before I'd forget it.
3. As a learner, I want a move I slip on to come back soon (later in the session, then the next day), so that weak moves get extra practice.
4. As a learner, I want a slip to be a wrong attempt, a hint or Show move, so that only real recall counts as knowing a move.
5. As a learner, I want a move to count as Known after three clean, spaced reviews, so that "Known" means I really remember it.
6. As a learner, I want a slip on a Known move to send it back to Learning, so that the app doesn't overstate what I know.
7. As a learner, I want reviewing a move again before it's due to count toward my daily goal without speeding up its schedule, so that cramming doesn't fake mastery.
8. As a learner, I want my trunk moves (1…c5, or e4, Nf3, Bc4) to count as my moves, so that a new opening gives me early wins.
9. As a learner, I want the opponent's moves not to count, so that progress measures only what I'm learning to play.
10. As a learner, I want Explore never to change my progress, so that browsing lines is free.
11. As a learner, I want a move I know in one line to count as known wherever the same position and taught move appear, so that I'm not asked to "learn" it again in every line, opening or level.
12. As a learner, I want the same position with a different taught move at another level to count separately, so that switching levels teaches me what that level actually plays.
13. As a learner, I want Practice to give me a line through my due moves first, so that I review what I'm about to forget.
14. As a learner, I want Practice to introduce New moves only when nothing is due, about 10 per session, so that I'm never flooded.
15. As a learner, I want Practice to tell me when I'm all caught up at this level, with a way to keep reviewing anyway, so that I know I've done enough.
16. As a learner, I want a line I slipped on to come back after a couple of other lines, as it does today, so that I fix it while it's fresh.
17. As a learner, I want Practice to show "Due today: N" and how many New moves this session has introduced, so that I see what's left.
18. As a learner, I want Skip line to record nothing for the moves I didn't play, so that skipping doesn't count as a slip or a success.
19. As a learner, I want a daily goal of 20 reviews, changeable to 10, 20, 30 or 50, so that I set a pace I can keep.
20. As a learner, I want every review (clean or a slip) to count toward today's goal, so that practising honestly is what counts.
21. As a learner, I want a streak of the days in a row I met my goal, judged by my local midnight, so that my habit is visible.
22. As a learner, I want my streak to stay alive today until midnight even if I haven't practised yet, so that it doesn't drop to zero first thing in the morning.
23. As a learner, I want my streak in the study and gallery headers once it's at least 1, so that I see it without hunting.
24. As a learner, I want a "Progress" link in the study header, the gallery header and the landing nav, so that I can find my progress anywhere.
25. As a learner, I want a progress page with today's reviews against my goal, my streak and how many moves are due, so that I know what to do today.
26. As a learner, I want the progress page to show each opening I've practised, grouped by side, with mastery per level, so that I see where I stand.
27. As a learner, I want each opening on the progress page to show how many moves are due and to link to Practice for it, so that I can act straight away.
28. As a learner, I want to change my daily goal on the progress page, so that I can adjust my pace.
29. As a learner, I want a Reset progress button with a confirmation, so that I can start over without doing it by accident.
30. As a first-time visitor, I want the progress page to say "Practise any opening to start your streak", with a button to the openings, so that I know how to begin.
31. As a learner browsing the gallery, I want each opening to show my mastery at the selected level ("Known 42%"), so that I can pick what to work on.
32. As a first-time visitor browsing the gallery, I want openings I've never practised to say "Not started", so that a wall of 0% doesn't discourage me.
33. As a learner, I want a quiet toast when I meet today's goal ("Daily goal reached · 5-day streak"), once per day, so that the habit feels rewarded.
34. As a learner, I want a quiet toast when an opening reaches 100% Known at a level, once, so that finishing an opening is marked.
35. As a learner who prefers reduced motion, I want the toasts to appear without animation, so that they respect my settings.
36. As a learner using a screen reader, I want toasts announced politely, so that I hear them without losing my place.
37. As a learner in a private window or with storage blocked, I want the app to keep working, with the progress page saying progress can't be saved here, so that I'm not confused when it resets.
38. As a learner, I want my progress to survive app updates that rebuild an opening's tree, with moves that no longer exist simply ignored, so that updates don't wipe what I know.
39. As a learner, I want my progress kept only on my device, so that nothing about me leaves my browser.
40. As a learner, I want mastery to mean Known moves out of all my moves for that opening, side and level, so that the number is honest and comparable.
41. As the maintainer, I want progress stored as one small versioned record, so that a future account can sync it.
42. As the maintainer, I want an unreadable or unknown-version record to be ignored rather than crash the app, so that a bad record never breaks it.

## Implementation Decisions

**A pure progress module.** It's the one place the progress rules live, with no React and no storage, and it takes the time as an argument.

- **Keys:**
  - Your moves are keyed by the existing move key (position key plus UCI), the same key the notes use.
  - New means "absent from the record".
- **Record.** One versioned object (version 1) holding:
  - **Per-move memory** for every move you've reviewed: state (Learning or Known), the number of clean reviews in a row, when it's next due, and when it was last reviewed.
  - **Per-day tallies** keyed by local date: reviews done, and the goal that day.
  - **The daily goal** (default 20; allowed values 10, 20, 30 or 50).
  - **A membership index:** for each opening and level you've practised, the keys of your moves in that level's tree, written when Practice starts on it.
  - **Celebration flags,** so each toast shows once: the last day the goal toast showed, and the opening/level pairs already celebrated.
- **Rules for recording a review** (a move, clean or slip, at a time):
  - A slip makes the move Learning, resets its clean count to 0, and makes it due now. It comes back later in the session through the retry queue, then the next day.
  - A clean review of a New move, or of a move that's due, adds one to the clean count. The next due date is today plus 1, 3, 7, 21 days, then ×3 for each further clean review.
  - At three clean reviews in a row the move becomes Known.
  - A clean review of a move that isn't due yet changes nothing in its schedule.
  - Every review, clean or a slip, adds one to today's tally.
- **Days and streak:**
  - Days use the local calendar date.
  - A day is met when its tally reaches that day's goal.
  - The streak is the run of met days ending today if today is met, otherwise ending yesterday. So the streak stays alive until local midnight.
- **Queries** (all given a time):
  - a move's state;
  - whether it's due;
  - due count and mastery (Known / total) for an opening and level, from its index;
  - today's tally;
  - whether the goal is met;
  - the streak;
  - whether an opening and level has been started (it has an index entry).
- **Old trees:** keys that are no longer in a tree are simply not counted. The index refreshes the next time you practise that opening and level.

**Storage**
- **One browser storage key** holds the record as JSON. It's read once when the app starts and written after every review or settings change.
- **Every access is guarded.** If storage is unavailable, progress lives in memory for the session and the app is told storage is unavailable.
- **A corrupt or unknown-version record** is ignored, so the app starts fresh, and is overwritten on the next save.
- **This is the only browser storage** that holds state that matters. Per-viewer niceties stay as they are.

**App state**
- The progress record lives in the app's root state and flows down as props, per the React conventions in CLAUDE.md.
- Practice reports each review upward. The root applies it with the pure module and saves.

**What counts as a review in Practice**
- Each of your moves in a drilled line, trunk moves included, produces exactly one review once it's played. It's clean if it was the first attempt with no hint and no Show move; otherwise it's a slip. That matches today's "once per move" slip counting.
- Opponent moves produce nothing. Moves never reached because of Skip line produce nothing.
- Explore produces nothing.

**Practice line picking.** This replaces rounds over root replies.
- **Candidates:** the level's lines, as today's leaf list.
- **First, due moves:** the line with the most due moves of yours (ties broken by its weight, then the random number generator).
- **Otherwise, New moves:** a line that introduces New moves, as long as this session has introduced fewer than 10. Prefer the line with the most New moves within the remaining allowance.
- **Otherwise, caught up.** The panel says "All caught up at {level}", with a "Review anyway" button that falls back to today's weighted pick.
- **The retry queue stays:** a slipped line comes back after two others.
- **StrictMode:** the random number generator is still only used in handlers and timers.
- **Panel changes:** the "This round" bar is replaced by "Due today: N" and "New this session: x/10". The existing counters (lines done, first-try accuracy) stay.

**Surfaces**
- **The progress page** (`#/progress`, a new route), in five parts:
  - **Today:** reviews against the goal, the goal picker and the streak.
  - **Due:** the total due.
  - **Openings:** grouped by side; per opening, mastery at each level as three small bars, plus its due count and a Practice link to `#/learn/<id>`.
  - **Reset:** a confirmation dialog, after which the record is cleared.
  - **Empty state:** "Practise any opening to start your streak" plus a button to the openings.
  - **Storage notice:** shown when progress can't be saved.
- **Headers:**
  - The study and gallery headers get a "Progress" link, and a streak chip ("5-day streak") when the streak is at least 1.
  - The landing nav gets a "Progress" link.
- **Gallery:** each screen shows mastery at the selected level ("Known 42%") from the record, or "Not started" when there's no index entry. The gallery still never loads trees: the index makes that unnecessary.
- **Toasts:**
  - A small polite live-region toast, auto-dismissing after about 4 s and static under reduced motion.
  - It shows "Daily goal reached · N-day streak" once per day, and "{Opening} · {level}: every move Known" once per opening and level, recorded with the celebration flags.
- **Styling:** colour tokens on `:root` only, as CLAUDE.md requires.

## Testing Decisions

**What makes a good test:**
- It goes through a seam's public interface with explicit times: for example, after three clean reviews on days 0, 1 and 4, the move is Known and due on day 11.
- It doesn't check internal fields.
- Existing Practice tests keep their intent. Where rounds are replaced by due-first picking, their expectations change, and each change is listed.

**Seams** (agreed 2026-10-05):

1. **The pure progress module (new).** Prior art: the Practice session's pure tests. It covers:
   - state transitions, schedule gaps, "not due changes nothing", and a slip resetting;
   - the daily tally, goal met and streak across days, including "alive until midnight", a broken streak and goal changes;
   - mastery and due count from the index, with stale keys ignored;
   - celebration flags;
   - unknown or corrupt records.
2. **The Practice session's line picker (existing, extended).** Prior art: `session.test.ts`. It covers:
   - due-first;
   - New moves capped at 10 per session;
   - caught up, and "Review anyway";
   - the retry queue unchanged;
   - the random number generator never used during picking outside handlers (the existing determinism tests).
3. **Playwright (existing).** Prior art: the app and gallery e2e suites and their fake-clock recipe. It covers:
   - a clean seeded line records reviews that survive a reload;
   - a slip makes that move come back;
   - the fake clock moves days to check due moves, the streak and the goal toast;
   - the progress page's empty state, filled state, goal picker and Reset;
   - gallery "Known N%" and "Not started";
   - the header streak chip;
   - the 100%-Known toast;
   - with storage blocked, the app still works and the notice shows.
   - Existing Practice e2e tests that assert the round bar are updated to the due/new counters (listed).

The storage wrapper is covered by Playwright only. There's no jsdom, per CLAUDE.md.

## Out of Scope

- Accounts, sign-in, sync across devices, export and import.
- XP, ranks, badges and achievements beyond the two toasts.
- Bot games, the next feature. Research is in `.scratch/bot-games/research.md`; progress is designed so game results could feed in later.
- Streak freezes or repairs, reminders and notifications.
- Explore counting toward progress.
- A full SM-2 algorithm or per-move ease factors.
- Changing what the trees teach.

## Further Notes

- **Terms:** `CONTEXT.md` already defines progress, review, slip, New / Learning / Known, due, mastery, daily goal and streak. Use those words in the UI and code comments.
- **Index size:** the membership index is roughly 100–250 keys per opening and level practised, so tens of KB at most, well within browser storage limits.
- **A known approximation:** the gallery and progress page read mastery from the index written at your last Practice of that opening and level. After a tree rebuild, the numbers refresh the next time you practise it.
