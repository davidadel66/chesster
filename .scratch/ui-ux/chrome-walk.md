# Chrome walk (Claude, 2026-12-13), the user's own Chrome, localhost:5173 (master, real .env.local), window 1440x900 (viewport 1440x723) and 420x900

Landing #/
- L1 Hero: a pill "Both sides · real games · engine-checked", serif headline, blue CTA; CSS-3D board with upright cburnett pieces; a floating pill card "3.Bc4 Italian Game".
- L2 §01 tree: the whole section sits inside one huge bordered panel (~1200x620) with the content in its upper-left and a lot of empty space; tree nodes are bordered cards with mini boards; replies are pills.
- L3 §02: board inside a white card, an eval chip, and a bordered "Why 3.Bc4" note card.
- L4 "Your openings, both sides." shows only White's five, as five bordered cards; none of Black's seven; "See all openings →".

Gallery #/openings, #/openings/black
- G1 Right column: 4 stats as a 2x2 grid of bordered boxes, then a bordered "Not started" box, then the CTA: box-heavy.
- G2 The 3D procedural pieces look generic (knights are blocky); reply cards on curves above the board.
- G3 "Move your cursor to look around" hint (meaningless on touch).
- G4 At 420px wide the page breaks: the stats column is crushed to ~100px with one word per line, the title clipped.

Explore #/learn/italian
- E1 Bug: the reply chips under the board clip the SAN: "3......" for 3…Nf6 and 3…Bc5, "4......" for 4…Bc5 (the move is unreadable).
- E2 Boxes everywhere: tree-node cards, reply chips, the note card, the moves panel's collapsible material rows ("Black —" / "White —"), a group of step buttons; "React Flow" attribution visible in the tree pane.
- E3 At a 723px-tall viewport the note card is cut at the bottom.
- E4 At 420px wide the page breaks: the moves panel overlaps, the note column wraps one word per line, the board is not visible.

Practice #/learn/italian?mode=practice
- P1 Calm and nearly card-less; works at 420px. The "THIS LINE" column is empty at the start (a dead left third).
- P2 No sound at all; selecting a piece shows a tint but no legal-move dots; no visible move animation cue for the opponent beyond the last-move tint.
- P3 The foot grows: an also-good try makes it two lines, the Why note four lines, pushing it below the fold at 723px tall.
- P4 "Hint move" label uses two tones (Hint dark, "move" grey).
- P5 The first plan lists only 2 lines; the chapter reads "0 of 13".

Progress #/progress
- R1 Content is a left-aligned ~760px column; the right ~40% of a 1440 screen is empty (unbalanced).
- R2 Three bordered cards (Today, Due (mostly empty space), the opening); the stat line is dense ("Ready 0  Known 0 of 57  Learning 2  Punish 0 of 65").
- R3 The side marker (a small white square before "AS WHITE", and in the header's "as White" chip) reads as an unchecked checkbox.
- R4 "Reset progress" is a prominent bordered button at the bottom.

My Games #/games (signed out): one bordered card with two lines and a Sign in button; the rest of the page is blank (no preview of what you get).

Profile #/profile (signed out): three pills ("Synced", "Games analysed", "Streak kept"), Google button, email + Send link; a tilted board with a floating "Synced" pill and a fake "Your games 87%" card.

Sign in with Google: the Supabase project host does not resolve (NXDOMAIN; the free plan pauses inactive projects, see docs/BACKLOG.md), so the button leads to a raw Chrome error page: the app has no error state for an unreachable auth backend. Signed-in My Games / Profile could not be seen.

No console errors on the gallery.
