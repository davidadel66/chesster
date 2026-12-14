import type { Page } from '@playwright/test';

// Colours as the browser computes them, and WCAG's maths on them, for the specs that check the theme's tokens
// (dark, board, games-book, app).

// e2e is typechecked without the DOM lib: page-side probes see the browser through these shapes.
interface Probe {
  document: {
    documentElement: unknown;
    body: { appendChild(e: unknown): void; removeChild(e: unknown): void };
    createElement(t: string): { style: { color: string } };
  };
  getComputedStyle(e: unknown): { getPropertyValue(p: string): string; color: string };
}

/** A colour token as the browser computes a colour (`rgb(…)` / `rgba(…)`), for comparing with computed styles. */
export const tokenColour = (page: Page, token: string) =>
  page.evaluate((t) => {
    const g = globalThis as unknown as Probe;
    const probe = g.document.createElement('span');
    probe.style.color = g.getComputedStyle(g.document.documentElement).getPropertyValue(t).trim();
    g.document.body.appendChild(probe);
    const colour = g.getComputedStyle(probe).color;
    g.document.body.removeChild(probe);
    return colour;
  }, token);

/** The computed strokes of the arrows the tree draws to the replies (Explore). */
export const arrowStrokes = (page: Page) =>
  page.locator('path[marker-end*="-arrowhead-"]').evaluateAll((els) => els.map((el) => (globalThis as unknown as Probe).getComputedStyle(el).getPropertyValue('stroke')));

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** A computed `rgb()` / `rgba()` colour, commas or spaces, channels as numbers or percentages. */
export function parseRgba(css: string): Rgba {
  const m = /^rgba?\(([^)]*)\)$/i.exec(css.trim());
  if (!m) throw new Error(`unsupported computed colour: "${css}"`);
  const parts = m[1].split(/[\s,/]+/).filter(Boolean);
  if (parts.length !== 3 && parts.length !== 4) throw new Error(`unsupported computed colour: "${css}"`);
  const num = (p: string, scale: number): number => (p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p));
  const [r, g, b] = parts.slice(0, 3).map((p) => num(p, 255));
  const a = parts.length === 4 ? num(parts[3], 1) : 1;
  if ([r, g, b, a].some(Number.isNaN)) throw new Error(`unparseable computed colour: "${css}"`);
  return { r, g, b, a };
}

/** [r, g, b] of a computed colour. */
export function rgb(colour: string): [number, number, number] {
  const { r, g, b } = parseRgba(colour);
  return [r, g, b];
}

/** WCAG 2.x relative luminance of the colour's RGB channels (0 = black, 1 = white). */
export function relativeLuminance({ r, g, b }: Pick<Rgba, 'r' | 'g' | 'b'>): number {
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** The relative luminance of a computed colour. */
export const luminance = (colour: string): number => relativeLuminance(parseRgba(colour));

/** WCAG contrast ratio of two computed colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
