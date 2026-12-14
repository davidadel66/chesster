import type { Locator } from '@playwright/test';

/**
 * The card-less rules (ui-ux plan, "The card-less system in full") as a check: every element under `root` that draws
 * a box. A box is a fill, a shadow, borders that meet at a corner (a side and a top or bottom), or a border thicker
 * than a rule. A rule or a hairline is at most 2px (the selection's accent edge is 2px); a band between a hairline
 * above and one below is two rules, not a box. Each finding reads `tag.class[testid]: what`.
 *
 * `exempt`: what may draw a box, with everything inside it (boards, the segmented control, an input, chart keys).
 * `fills`: what may be filled (the filled button, the page's one tinted band) but still draws no border or shadow.
 */
export async function boxesIn(root: Locator, opts: { exempt?: string; fills?: string } = {}): Promise<string[]> {
  return root.evaluate(
    (el, { exempt, fills }) => {
      type El = {
        tagName: string;
        classList: { [i: number]: string; length: number };
        getAttribute(n: string): string | null;
        closest(s: string): El | null;
        matches(s: string): boolean;
        querySelectorAll(s: string): ArrayLike<El>;
      };
      const g = globalThis as unknown as { getComputedStyle(e: El): Record<string, string> };
      const name = (e: El) => {
        const cls = e.classList.length ? `.${e.classList[0]}` : '';
        const id = e.getAttribute('data-testid');
        return `${e.tagName.toLowerCase()}${cls}${id ? `[${id}]` : ''}`;
      };
      const all = [el as unknown as El, ...Array.from((el as unknown as El).querySelectorAll('*'))];
      return all.flatMap((e) => {
        if (exempt && e.closest(exempt)) return [];
        const cs = g.getComputedStyle(e);
        if (cs.display === 'none') return [];
        const out: string[] = [];
        if (cs.boxShadow !== 'none') out.push(`shadow ${cs.boxShadow}`);
        const filled = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
        if (filled && !(fills && e.matches(fills))) out.push(`fill ${cs.backgroundColor}`);
        const sides = ['Top', 'Right', 'Bottom', 'Left'].filter(
          (s) => cs[`border${s}Style`] !== 'none' && parseFloat(cs[`border${s}Width`]) > 0 && cs[`border${s}Color`] !== 'rgba(0, 0, 0, 0)',
        );
        const across = sides.some((x) => x === 'Top' || x === 'Bottom');
        const down = sides.some((x) => x === 'Left' || x === 'Right');
        if (across && down) out.push(`border on ${sides.join(', ')}`);
        for (const s of sides) if (parseFloat(cs[`border${s}Width`]) > 2) out.push(`a ${cs[`border${s}Width`]} ${s.toLowerCase()} border (not a rule)`);
        return out.map((o) => `${name(e)}: ${o}`);
      });
    },
    { exempt: opts.exempt ?? null, fills: opts.fills ?? null },
  );
}

/** What My Games may draw boxes for: boards (objects), the segmented control and the select (inputs), the charts' colour keys and stage bars (marks), the chart tooltip (it floats). */
export const GAMES_EXEMPT = [
  '.board-wrapper',
  '.mini-board',
  '.games-segmented',
  'select',
  'svg',
  '.win-tip',
  '.book-key',
  '.book-key-line',
  '.book-key-ring',
  '.book-key-dot',
  '.later-key',
  '.win-key-line',
  '.win-key-dot',
  '.game-key',
  '.stage-seg-bar',
  '.game-stage-bar',
  '.analysis-bar',
].join(', ');
