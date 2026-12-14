import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bandLine } from '../src/tree/format';
import { oneTree } from '../src/tree/types';
import type { OpeningTree } from '../src/tree/types';
import { installFakeSupabase } from './fakes/account';
import { SCRIPTED_BOT_URL, installScriptedBot, plainBot } from './fakes/engine';
import { SCREENS } from './screens';

// ui-ux ticket 13 (ADR 0016): board sound from Practice, Explore and the bot game only (and Masters, ticket 25),
// and only when the moves grow by one ply. A fake AudioContext (always running, its nodes no-ops) stands in for Web
// Audio; every play that starts tells the window (`chesster:sound`), and the test keeps each in `window.__sounds`.

const WAIT = { timeout: 15_000 };
const TREE = JSON.parse(readFileSync(new URL('../src/data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree;
const BAND = oneTree(TREE);
const KNOCKS = ['move', 'capture', 'check'];
const SLIDE_MS = 350; // the board's 300 ms slide, and a little

interface Heard {
  name: string;
  gain: number;
  delayMs: number;
}

/** The fake Web Audio, and the record of what played (and how many contexts were made). */
async function installFakeAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const g = globalThis as unknown as Record<string, unknown> & { addEventListener(type: string, fn: (e: { detail: unknown }) => void): void };
    const heard: unknown[] = [];
    g.__sounds = heard;
    g.__audioContexts = 0;
    g.addEventListener('chesster:sound', (e) => heard.push(e.detail));
    class Node {
      connect<T>(next: T): T {
        return next;
      }
      disconnect(): void {}
    }
    class Gain extends Node {
      gain = { value: 1, setValueAtTime(v: number) { this.value = v; } };
    }
    class Source extends Node {
      buffer: unknown = null;
      onended: (() => void) | null = null;
      start(): void {}
      stop(): void {}
    }
    class Buffer {
      numberOfChannels: number;
      length: number;
      sampleRate: number;
      constructor(channels: number, length: number, rate: number) {
        this.numberOfChannels = channels;
        this.length = length;
        this.sampleRate = rate;
      }
      copyToChannel(): void {}
      getChannelData(): Float32Array {
        return new Float32Array(this.length);
      }
    }
    class FakeAudioContext {
      state = 'running';
      sampleRate = 48_000;
      currentTime = 0;
      destination = new Node();
      constructor() {
        (g.__audioContexts as number)++;
      }
      resume(): Promise<void> {
        return Promise.resolve();
      }
      close(): Promise<void> {
        this.state = 'closed';
        return Promise.resolve();
      }
      createBuffer(channels: number, length: number, rate: number): Buffer {
        return new Buffer(channels, length, rate);
      }
      createBufferSource(): Source {
        return new Source();
      }
      createGain(): Gain {
        return new Gain();
      }
    }
    class FakeOfflineAudioContext extends FakeAudioContext {
      startRendering(): Promise<Buffer> {
        return Promise.resolve(new Buffer(1, 0, this.sampleRate));
      }
    }
    g.AudioContext = FakeAudioContext;
    g.OfflineAudioContext = FakeOfflineAudioContext;
  });
}

const heard = (page: Page) => page.evaluate(() => (globalThis as unknown as { __sounds: Heard[] }).__sounds.slice());
const names = async (page: Page) => (await heard(page)).map((s) => s.name);

const status = (page: Page) => page.getByTestId('drill-status');

/** Practice on the Italian, seed 42, fresh; waits for the first "Your move". */
async function openPractice(page: Page): Promise<void> {
  await installFakeAudio(page);
  await installFakeSupabase(page);
  await page.goto('/?seed=42#/learn/italian?mode=practice');
  await expect(status(page)).toHaveText('Your move', WAIT);
}

/** The UCI moves played so far, read back from drill-line's SAN `data-line`. */
async function movesPlayed(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await page.getByTestId('drill-line').getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

async function clickMove(page: Page, uci: string): Promise<void> {
  await page.locator(`[data-square="${uci.slice(0, 2)}"]`).click();
  await page.locator(`[data-square="${uci.slice(2, 4)}"]`).click();
}

/** Your move after `moves` in the tree: the band line's, then the learner move of the node reached. */
function yourMoveAfter(moves: string[]): string {
  const line = bandLine(TREE, BAND);
  if (moves.length < line.length) return line[moves.length];
  const prefix = moves.slice(line.length).join('.');
  const node = Object.values(BAND.nodes).find((n) => n.learnerMove && n.id === `${prefix}.${n.learnerMove.uci}`);
  if (!node) throw new Error(`no move of yours after ${prefix}`);
  return node.learnerMove!.uci;
}

/**
 * Plays the line in hand to its end by clicks, each once the reply's piece has landed: a move made during the
 * reply's slide would knock within 60 ms of the reply's own, and the two are heard as one (the repeat rule).
 */
async function playLine(page: Page): Promise<void> {
  for (let k = 0; k < 40; k++) {
    await expect(status(page)).toHaveText(/^(Your move|Line complete!|Session done.*)$/, WAIT);
    if ((await status(page).textContent()) !== 'Your move') return;
    const moves = await movesPlayed(page);
    await page.waitForTimeout(SLIDE_MS);
    await clickMove(page, yourMoveAfter(moves));
    await expect.poll(async () => (await movesPlayed(page)).length).toBeGreaterThan(moves.length);
  }
  throw new Error('the line never completed');
}

/** Turns sound off or on through the app's own module (the dev server serves it to the page by its path). */
const setSoundOn = (page: Page, on: boolean) =>
  page.evaluate(
    async ({ module, value }) => {
      const mute = (await import(module)) as { setSoundOn(on: boolean): void };
      mute.setSoundOn(value);
    },
    { module: '/src/sound/mute.ts', value: on },
  );

test('Practice: your move knocks at once, the reply as it lands (after its 300 ms slide); nothing before the first touch', async ({ page }) => {
  await openPractice(page);
  expect(await heard(page), 'nothing before a touch').toEqual([]);
  expect(await page.evaluate(() => (globalThis as unknown as { __audioContexts: number }).__audioContexts), 'no context made before a touch').toBe(0);

  await clickMove(page, 'e2e4');
  await expect.poll(() => heard(page)).toEqual([{ name: 'move', gain: 1, delayMs: 0 }]);
  await expect(status(page)).toHaveText('Your move', WAIT);
  expect(await movesPlayed(page)).toEqual(['e2e4', 'e7e5']);
  expect(await heard(page)).toEqual([
    { name: 'move', gain: 1, delayMs: 0 },
    { name: 'move', gain: 1, delayMs: 300 },
  ]);
  expect(await page.evaluate(() => (globalThis as unknown as { __audioContexts: number }).__audioContexts), 'one context').toBe(1);
});

test('Practice: a wrong try sounds "wrong" at half gain with its flash; an also-good try sounds nothing', async ({ page }) => {
  await openPractice(page);
  // 1.f3 is no also-good move (over 20 cp worse than 1.e4): the square flashes.
  await clickMove(page, 'f2f3');
  await expect(status(page)).toHaveText('Not quite');
  await expect.poll(() => heard(page)).toEqual([{ name: 'wrong', gain: 0.5, delayMs: 0 }]);

  // 1.d4 is within 20 cp of 1.e4: also good, said in a neutral tone, no flash and no sound.
  await clickMove(page, 'd2d4');
  await expect(status(page)).toHaveText('Also good');
  await page.waitForTimeout(300);
  expect(await names(page)).toEqual(['wrong']);
});

test('Practice: a line’s end sounds "done" once, 350 ms after its last knock lands', async ({ page }) => {
  await openPractice(page);
  await playLine(page);
  await expect(page.getByTestId('practice-outcome')).toBeVisible();
  await page.waitForTimeout(600);
  const sounds = await heard(page);
  expect(sounds.filter((s) => s.name === 'done'), 'once').toHaveLength(1);
  expect(sounds.at(-1)?.name, 'after the last knock').toBe('done');
  const last = sounds.at(-2)!;
  expect(KNOCKS).toContain(last.name);
  expect(sounds.at(-1)!.delayMs, 'the last knock’s own delay, then 350 ms').toBe(last.delayMs + 350);
  expect(sounds.filter((s) => s.name === 'wrong'), 'no wrong try').toHaveLength(0);
});

test('Practice: the next line’s replay knocks quietly (0.4, after its 180 ms slide); Skip jumps to your move with no burst', async ({ page }) => {
  await openPractice(page);
  await playLine(page);
  await page.getByTestId('practice-next').click();
  await expect(status(page)).toHaveText('Replaying…', WAIT);
  // The replay's first ply: quiet, after the replay's quicker slide.
  await expect.poll(async () => (await heard(page)).filter((s) => s.gain === 0.4).length, WAIT).toBeGreaterThan(0);
  const replayed = (await heard(page)).filter((s) => s.gain === 0.4);
  expect(replayed.every((s) => KNOCKS.includes(s.name) && s.delayMs === 180), JSON.stringify(replayed)).toBe(true);

  // Space skips (in the page, in one go, so no replay ply lands between the count and the key).
  const plies = (await movesPlayed(page)).length;
  const before = await page.evaluate(() => {
    const g = globalThis as unknown as { __sounds: unknown[]; dispatchEvent(e: unknown): void; KeyboardEvent: new (type: string, init: object) => unknown };
    const n = g.__sounds.length;
    g.dispatchEvent(new g.KeyboardEvent('keydown', { key: ' ' }));
    return n;
  });
  await expect(status(page)).toHaveText(/^(Your move|Line complete!)$/, WAIT);
  expect((await movesPlayed(page)).length - plies, 'the skip jumped more than one ply').toBeGreaterThan(1);
  await page.waitForTimeout(300);
  expect((await heard(page)).slice(before), 'no burst').toEqual([]);
});

test('Practice: muted, nothing plays; sound back on, the next move knocks', async ({ page }) => {
  await openPractice(page);
  await setSoundOn(page, false);
  await clickMove(page, 'f2f3');
  await expect(status(page)).toHaveText('Not quite');
  await clickMove(page, 'e2e4');
  await expect(status(page)).toHaveText('Your move', WAIT);
  await page.waitForTimeout(300);
  expect(await heard(page), 'silence').toEqual([]);

  await setSoundOn(page, true);
  await clickMove(page, yourMoveAfter(await movesPlayed(page)));
  await expect.poll(() => names(page)).toEqual(['move']);
});

/** The cursor in Explore: the index of the move marked current in the moves panel (-1 at the start). */
const cursorAt = (page: Page) => page.getByTestId('line-moves').locator('[aria-current="step"]').count();

test('Explore: → knocks once as the piece lands, ← and Home are silent', async ({ page }) => {
  await installFakeAudio(page);
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian');
  await expect(page.getByTestId('reply-options')).toBeVisible(WAIT);
  await expect.poll(() => cursorAt(page)).toBe(1);

  await page.keyboard.press('Home'); // a jump back to the start: silent (and the first key wakes the sound)
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => heard(page)).toEqual([{ name: 'move', gain: 1, delayMs: 300 }]);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('End');
  await page.waitForTimeout(400);
  expect(await names(page), 'exactly one sound').toEqual(['move']);
});

test('Explore: a reply picked replays its branch from the position before it, a knock per ply', async ({ page }) => {
  await installFakeAudio(page);
  await installFakeSupabase(page);
  await page.goto('/#/learn/italian');
  await expect(page.getByTestId('reply-options')).toBeVisible(WAIT);
  await page.getByTestId('reply-option').first().click();
  // The opponent's reply, then your answer: one knock each, as the pieces land.
  await expect.poll(() => heard(page), WAIT).toHaveLength(2);
  const sounds = await heard(page);
  expect(sounds.every((s) => KNOCKS.includes(s.name) && s.gain === 1 && s.delayMs === 300), JSON.stringify(sounds)).toBe(true);
});

/** The game's moves (UCI), read back from the shell's SAN `data-line`. */
async function gameMoves(page: Page): Promise<string[]> {
  const chess = new Chess();
  const text = (await page.getByTestId('game-line').getAttribute('data-line')) ?? '';
  for (const token of text.split(' ').filter(Boolean)) chess.move(token.replace(/^\d+(\.|…)/, ''));
  return chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
}

test('the bot game: the bot’s move knocks after its slide, yours at once; the game’s end sounds "end" once, 400 ms after', async ({ page }) => {
  // The Italian's first line in Explore, at its end (the bot is to move), then Play on.
  let leaf = BAND.nodes.root.children[0];
  while (BAND.nodes[leaf].children.length) leaf = BAND.nodes[leaf].children[0];
  await installFakeAudio(page);
  await installFakeSupabase(page);
  await installScriptedBot(page, plainBot());
  await page.goto(`/?engine=${SCRIPTED_BOT_URL}#/learn/italian?node=${leaf}`);
  await page.getByTestId('play-on').click();
  await expect(page.getByTestId('game-turn')).toHaveText('Your move', WAIT);
  await expect.poll(() => heard(page)).toHaveLength(1);
  const [bot] = await heard(page);
  expect(KNOCKS).toContain(bot.name);
  expect(bot.delayMs, 'the bot’s move, as it lands').toBe(300);

  // Your move (the first legal one), then the bot's answer.
  await page.waitForTimeout(SLIDE_MS);
  const moves = await gameMoves(page);
  const mine = new Chess(new Chess().fen());
  for (const m of moves) mine.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  const quiet = mine.moves({ verbose: true }).find((m) => !m.captured && !m.san.includes('+') && !m.promotion && !m.isKingsideCastle() && !m.isQueensideCastle())!;
  await clickMove(page, quiet.from + quiet.to);
  await expect.poll(async () => (await gameMoves(page)).length, WAIT).toBe(moves.length + 2);
  await expect.poll(() => heard(page)).toHaveLength(3);
  const sounds = await heard(page);
  expect(sounds[1], 'yours, at once').toEqual({ name: 'move', gain: 1, delayMs: 0 });
  expect(sounds[2].delayMs, 'the bot’s, as it lands').toBe(300);

  await page.getByTestId('game-resign').click();
  await expect(page.getByTestId('game-status')).toHaveText('You resigned');
  await expect.poll(() => names(page)).toContain('end');
  await page.waitForTimeout(400);
  const after = await heard(page);
  expect(after.filter((s) => s.name === 'end'), 'once').toEqual([{ name: 'end', gain: 1, delayMs: 400 }]);
  expect(after.at(-1)?.name).toBe('end');
});

/** A screen of `e2e/screens.ts`, opened with the fake Web Audio in place. */
async function openScreen(page: Page, name: string): Promise<void> {
  const screen = SCREENS.find((s) => s.name === name);
  if (!screen) throw new Error(`no screen ${name}`);
  await installFakeAudio(page);
  await screen.open(page);
}

const contexts = (page: Page) => page.evaluate(() => (globalThis as unknown as { __audioContexts: number }).__audioContexts);

test('Masters (ui-ux 25): a correct guess knocks at once, the opponent’s and the master’s moves as they land; a wrong guess sounds "wrong" at half gain; the game’s end "done" 350 ms after its last knock', async ({ page }) => {
  // One short game: 3…Bc5 4.c3 Nf6 5.d4 exd4 6.cxd4 Bb6 7.d5, your guesses from 4.c3 on.
  const game = { id: 'sound-1', white: 'Kasparov, Garry', black: 'Karpov, Anatoly', year: 1985, result: '1-0', sans: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb6 d5'.split(' ') };
  await page.route('**/src/data/italian.masters.json*', (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify({ games: [game] })}` }));
  await openPractice(page);
  const guess = page.getByTestId('guess-status');
  await page.getByTestId('practice-kind-masters').click();
  await expect(guess).toHaveText('Your move', WAIT); // 3…Bc5 played; the trunk before it was on the board at once
  const yourGuess = async (uci: string) => {
    await page.waitForTimeout(SLIDE_MS);
    await clickMove(page, uci);
  };
  await yourGuess('c2c3'); // correct
  await expect(guess).toHaveText('Your move', WAIT);
  await yourGuess('d2d3'); // wrong: the master played 5.d4, which is shown, then played
  await expect(guess).toHaveText('Not quite');
  await expect(guess).toHaveText('Your move', WAIT); // 5.d4 exd4 played
  await yourGuess('c3d4');
  await expect(guess).toHaveText('Your move', WAIT);
  await yourGuess('d4d5');
  await expect(page.getByTestId('guess-outcome')).toHaveText('3 of 4 guessed', WAIT);
  await page.waitForTimeout(600);
  expect(await heard(page)).toEqual([
    { name: 'move', gain: 1, delayMs: 300 }, // 3…Bc5
    { name: 'move', gain: 1, delayMs: 0 }, // 4.c3, your guess
    { name: 'move', gain: 1, delayMs: 300 }, // 4…Nf6
    { name: 'wrong', gain: 0.5, delayMs: 0 }, // 5.d3?
    { name: 'move', gain: 1, delayMs: 300 }, // 5.d4, the master's
    { name: 'capture', gain: 1, delayMs: 300 }, // 5…exd4
    { name: 'capture', gain: 1, delayMs: 0 }, // 6.cxd4
    { name: 'move', gain: 1, delayMs: 300 }, // 6…Bb6
    { name: 'move', gain: 1, delayMs: 0 }, // 7.d5
    { name: 'done', gain: 1, delayMs: 350 },
  ]);
});

test('no sound off the three panels: the landing, both gallery routes, the profile and the game dialog stay silent, and make no audio context', async ({ page }) => {
  test.setTimeout(120_000);
  // The landing: its hero board loops; the engine board and the practice demo play moves as they scroll in.
  await openScreen(page, 'landing');
  await page.mouse.click(10, 300);
  await page.mouse.wheel(0, 4000);
  await page.waitForTimeout(3000);
  expect(await heard(page), 'landing').toEqual([]);
  expect(await contexts(page), 'landing').toBe(0);

  // The gallery, White and Black: each opening's line plays on the stage.
  for (const route of ['gallery-white', 'gallery-black']) {
    await openScreen(page, route);
    await page.getByTestId('gallery-next').click();
    await page.waitForTimeout(2500);
    expect(await heard(page), route).toEqual([]);
    expect(await contexts(page), route).toBe(0);
  }

  // The profile, signed out: its tilted board.
  await openScreen(page, 'profile-out');
  await page.mouse.click(10, 300);
  await page.waitForTimeout(1000);
  expect(await heard(page), 'profile').toEqual([]);

  // My Games: a game's dialog, stepped through its moves.
  await openScreen(page, 'games');
  await page.getByTestId('games-list').getByTestId('game-row').first().click();
  await expect(page.getByTestId('game-dialog')).toBeVisible();
  for (let k = 0; k < 3; k++) if (await page.getByTestId('game-next').isEnabled()) await page.getByTestId('game-next').click();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  expect(await heard(page), 'game dialog').toEqual([]);
  expect(await contexts(page), 'game dialog').toBe(0);
});

test('under reduced motion there is no slide, so the reply knocks at once: reduced motion never mutes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPractice(page);
  await clickMove(page, 'e2e4');
  await expect(status(page)).toHaveText('Your move', WAIT);
  await expect.poll(() => heard(page)).toEqual([
    { name: 'move', gain: 1, delayMs: 0 },
    { name: 'move', gain: 1, delayMs: 0 },
  ]);
});
