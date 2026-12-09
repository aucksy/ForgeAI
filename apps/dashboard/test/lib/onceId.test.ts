import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { newOnceAction, onceAction, onceIdOf } from '../../src/lib/onceId';

// R-946 (docs/designs/R-946.md): every app's copy of the once-only id helper must make the same ids for the same
// action and content. The shared vector file is the contract; the server (supabase 0139, panel once.js) accepts
// ids of the form [A-Za-z0-9_-]{8,80}.
const vectors = JSON.parse(readFileSync(new URL('../../../../scripts/ci/once_id_vectors.json', import.meta.url), 'utf8')) as {
  cases: { action: string; content: string; id: string }[];
};

describe('R-946: once-only ids (dashboard copy)', () => {
  it('matches every shared test vector', () => {
    expect(vectors.cases.length).toBeGreaterThan(4);
    for (const c of vectors.cases) expect(onceIdOf(c.action, c.content), c.content).toBe(c.id);
  });

  it('a new action id is 16 letters or digits, and fresh each time', () => {
    const a = newOnceAction();
    expect(a).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(newOnceAction()).not.toBe(a);
  });

  it('keeps the id across retries of the same content; changed content gets a new id; a finished action starts fresh', () => {
    const act = onceAction();
    const first = act.id('["t1","We open at 7 am."]');
    expect(first).toMatch(/^[A-Za-z0-9_-]{8,80}$/);
    expect(act.id('["t1","We open at 7 am."]')).toBe(first);
    const changed = act.id('["t1","We open at 8 am."]');
    expect(changed).not.toBe(first);
    act.finished();
    expect(act.id('["t1","We open at 7 am."]')).not.toBe(first);
  });
});
