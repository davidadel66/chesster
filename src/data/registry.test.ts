/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadOpening } from './registry';
import type { OpeningData } from './registry';
import { AVAILABLE, OPENINGS, openingById } from '../openings';
import type { OpeningId } from '../openings';

// multi-opening spec §4.2 (`src/data/registry.ts`) and §5 (`registry.test.ts`). Vitest's node env
// resolves the registry's per-id dynamic JSON imports, so this exercises the real loader.

const readJson = (id: string, kind: 'tree' | 'evals' | 'notes'): unknown =>
  JSON.parse(readFileSync(new URL(`./${id}.${kind}.json`, import.meta.url), 'utf8'));

describe('AVAILABLE', () => {
  it('is a subset of the OPENINGS ids', () => {
    const ids = new Set<string>(OPENINGS.map((o) => o.id));
    expect(AVAILABLE.length).toBeGreaterThan(0);
    for (const id of AVAILABLE) expect(ids.has(id), id).toBe(true);
  });
});

describe('loadOpening', () => {
  it("loadOpening('italian') resolves with the italian config, tree, evals and notes", async () => {
    const data: OpeningData = await loadOpening('italian');
    expect(data.tree.openingId).toBe('italian');
    expect(data.tree.name).toBe('Italian Game');
    expect(data.config).toEqual(openingById('italian'));
    expect(Object.keys(data.evals.evals).length).toBeGreaterThan(0);
    expect(Object.keys(data.notes.notes).length).toBeGreaterThan(0);
  });

  it('the loaded data is the plain JSON content of src/data/italian.{tree,evals,notes}.json (not module namespaces)', async () => {
    const data = await loadOpening('italian');
    expect(data.tree).toEqual(readJson('italian', 'tree'));
    expect(data.evals).toEqual(readJson('italian', 'evals'));
    expect(data.notes).toEqual(readJson('italian', 'notes'));
    expect(Object.keys(data).sort()).toEqual(['config', 'evals', 'notes', 'tree']);
  });

  it.each([...AVAILABLE])('every AVAILABLE id loads its own files: %s', async (id) => {
    const data = await loadOpening(id);
    expect(data.config).toEqual(openingById(id));
    expect(data.tree.openingId).toBe(id);
    expect(data.tree.trunk).toEqual(openingById(id)?.trunk);
    expect(data.tree).toEqual(readJson(id, 'tree'));
    expect(data.evals).toEqual(readJson(id, 'evals'));
    expect(data.notes).toEqual(readJson(id, 'notes'));
  });

  it('caches its promise per id: a second call returns the very same promise', async () => {
    const first = loadOpening('italian');
    const second = loadOpening('italian');
    expect(second).toBe(first);
    await first;
    expect(loadOpening('italian')).toBe(first);
    expect(await loadOpening('italian')).toBe(await first);
  });

  it('rejects (asynchronously, without throwing) for an unknown id', async () => {
    let p: Promise<OpeningData> | undefined;
    expect(() => {
      p = loadOpening('nope' as OpeningId);
    }).not.toThrow();
    await expect(p).rejects.toThrow();
  });

  it('rejects for other ids that are not openings at all', async () => {
    for (const bad of ['', 'Italian', 'learn/italian', 'constructor']) {
      await expect(Promise.resolve().then(() => loadOpening(bad as OpeningId)), JSON.stringify(bad)).rejects.toThrow();
    }
  });

  const unavailable = OPENINGS.map((o) => o.id).filter((id) => !AVAILABLE.includes(id));
  it.skipIf(unavailable.length === 0)('rejects for OPENINGS ids that are not in AVAILABLE', async () => {
    for (const id of unavailable) {
      let p: Promise<OpeningData> | undefined;
      expect(() => {
        p = loadOpening(id);
      }, id).not.toThrow();
      await expect(p, id).rejects.toThrow();
    }
  });
});
