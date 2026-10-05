# Research: bot games from an opening (2026-10-05)

Input for grilling the bot-games feature (play a game against a bot starting from the end of an opening line). Sources are linked inline; licensing notes are practical, not legal advice.

## Engine in the browser: Stockfish 19 lite single-threaded
- **Package:** `stockfish@19.0.0` (already a devDependency).
  - Flavours:

    | Flavour | Size | Notes |
    |---|---|---|
    | `stockfish-19-lite-single.{js,wasm}` | 1.79 MB raw, about 1.2 MB gzipped | No special headers needed. |
    | Full NNUE | about 99 MB | |
    | Multi-threaded builds | | Need COOP/COEP headers. |

  - Runs as a plain Web Worker speaking UCI over postMessage. https://github.com/nmrugg/stockfish.js
- **Strength controls:** `Skill Level` 0–20, and `UCI_LimitStrength` + `UCI_Elo` from 1320 to 3190.
  - Elo maps to a fractional skill level, and the move is picked at depth `1 + level` with random noise (search.h/search.cpp in official-stockfish).
  - The 1000–2000 range is decided by a 1–5 ply search, so CPU cost is trivial.
  - `UCI_Elo` is calibrated on CCRL engine ratings, not human ratings.
  - There is no setting below about 1320: Lichess reaches lower with Fairy-Stockfish Skill −9.
- **Not human-like.** Depth-limited Stockfish matches human moves only 33–41% of the time, and doesn't track rating; Maia manages 46–52%. https://arxiv.org/abs/2006.01855

## Licensing (GPL-3)
- **Serving the engine distributes it.** Users must be offered the engine's corresponding source. https://www.gnu.org/licenses/gpl-faq.html#UnreleasedMods
- **Keep it a separate program.** Load it as a separate Web Worker file talking plain UCI text, never bundled or imported into our JS (GPL FAQ #MereAggregation, #GPLPlugins; GPLv3 §5 aggregate).
- **What to ship:**
  - `Copying.txt` next to the engine files.
  - A visible "Engine: Stockfish 19 (GPL-3.0) · source" link.
  - A mirror of the `nmrugg/stockfish.js` v19.0.0 source that we control.
- **Repo rules to reword:** CLAUDE.md "Never bundle Stockfish" and the docs/decisions.md entry "evals precomputed, never in the browser" need rewording to: serve it as a separate worker file only for bot games, and never import it from `src/`.

## Lichess hand-off (no token)
- **Deep link:** `https://lichess.org/?fen=<FEN with spaces → _>&color=white|black#ai` (optionally `&time=unlimited` or `&minutesPerSide=10&increment=5`).
  - It opens "Play against the computer" pre-filled, and works for anonymous users (lila ui/editor/src/view.ts, ui/lobby/src/ctrl.ts).
  - The AI level can't be set from the URL; the user picks 1–8.
  - Results never come back to us.
- **API:** `POST /api/challenge/ai` (level, clock, color, fen) needs OAuth (`challenge:write`, `board:play` or `bot:play`).
  - PKCE works from a static site.
  - Results come back via `GET /game/export/{id}`, which is public and CORS-enabled.
- **Lichess AI levels:** Fairy-Stockfish, classical eval, Skill −9…20, 50–1000 ms (lichess-org/fishnet).

## Human-like bots
- **Maia-1:** lc0 nets for 1100–1900 (about 1.3 MB each, GPL-3).
  - No official browser build: it needs `leela2onnx` plus onnxruntime-web (3.7 MB gzipped) plus a re-implemented input encoding. That's days of work.
- **Maia-3:** one rating-conditioned ONNX model, 45.7 MB (third-party exports 6.7–10.8 MB). It runs client-side on maiachess.com, but it's **AGPL-3.0**. https://github.com/CSSLab/maia3
- **Maia-2:** the code is MIT, but it's PyTorch only (no ONNX export yet).
- **Lighter options:**
  - A custom picker over Stockfish's top-N lines (weighted by loss, with a rating-dependent temperature and blunder rate).
  - Build-time explorer replies per level for the first few moves past a line's end.

## Researcher's v1 recommendation
- **Engine:** Stockfish 19 lite single-threaded, copied to `public/engine/` and loaded lazily as a Worker when a game starts.
- **Strength per level:**
  - under 1400: Skill 0;
  - 1400–1800: UCI_Elo 1600;
  - 1800+: UCI_Elo 2000.

  Label these approximate, add a 0.5–1.5 s "thinking" delay, and tune by playtesting. Add the top-N picker if the low levels feel robotic.
- **Game loop:** chess.js runs it, with resign. Results are stored locally.
- **Lichess link:** add "Play this on Lichess" as a secondary option.
- **Defer:** Maia-3 and Lichess OAuth.
