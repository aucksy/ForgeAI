/** R-1420 (TF-582): six menu rows wait for the gym's server; each has its place before the answer comes. */
import { describe, expect, it } from 'vitest';

import { LATE_ROWS, LATE_ROWS_KEY, LATE_ROWS_MAX, keepAnswers, lateRowShown, readKeptRows, saveKeptRows, usualRow, type LateAnswer, type LateAnswers } from '../../src/crm/logic/lateRows';

const all = (a: LateAnswer): LateAnswers => ({ assistant: a, branches: a, talk: a, trainer: a, questions: a, webPage: a, setupTop: a });

function memoryStore() {
  const map = new Map<string, string>();
  return { map, getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
}

describe('late menu rows (R-1420)', () => {
  it('a real answer always wins, whatever was kept', () => {
    for (const row of LATE_ROWS) {
      expect(lateRowShown(row, 'yes', { [row]: false }, false)).toBe(true);
      expect(lateRowShown(row, 'no', { [row]: true }, true)).toBe(false);
    }
  });

  it('before the answer: what this device was told the last time', () => {
    for (const row of LATE_ROWS) {
      expect(lateRowShown(row, 'unknown', { [row]: true }, false)).toBe(true);
      expect(lateRowShown(row, 'unknown', { [row]: false }, true)).toBe(false);
    }
  });

  it('a new device: the usual answer for the owner and for the front desk', () => {
    const drawn = (owner: boolean) => LATE_ROWS.filter((r) => lateRowShown(r, 'unknown', {}, owner));
    expect(drawn(true)).toEqual(['assistant', 'talk', 'trainer', 'questions']);
    expect(drawn(false)).toEqual(['talk']);
    expect(LATE_ROWS.filter((r) => usualRow(r, false))).toEqual(['talk']);
  });

  it('switched off just now: hidden at once, and what was kept stays for the next visit', () => {
    for (const row of LATE_ROWS) expect(lateRowShown(row, 'off', { [row]: true }, true)).toBe(false);
    const kept = { assistant: true };
    expect(keepAnswers(kept, { ...all('unknown'), assistant: 'off' })).toBe(kept);
  });

  it('the place of "Set up your gym" is kept with the rows', () => {
    const s = memoryStore();
    const rows = keepAnswers({}, { ...all('unknown'), setupTop: 'no' });
    expect(rows).toEqual({ setupTop: false });
    saveKeptRows(s, 'g:p:owner', rows);
    expect(readKeptRows(s, 'g:p:owner')).toEqual({ setupTop: false });
  });

  it('only a real yes or no is kept; nothing new gives the same object back', () => {
    const kept = { talk: true, trainer: false };
    expect(keepAnswers(kept, all('unknown'))).toBe(kept);
    expect(keepAnswers(kept, { ...all('unknown'), talk: 'yes', trainer: 'no' })).toBe(kept);
    expect(keepAnswers(kept, { ...all('unknown'), talk: 'no', branches: 'yes' })).toEqual({ talk: false, trainer: false, branches: true });
    expect(kept).toEqual({ talk: true, trainer: false });
  });

  it('kept for each person and branch, the oldest goes first, and a broken store is no answer', () => {
    const s = memoryStore();
    saveKeptRows(s, 'g1:p1:owner', { talk: true });
    saveKeptRows(s, 'g1:p2:staff', { talk: false });
    expect(readKeptRows(s, 'g1:p1:owner')).toEqual({ talk: true });
    expect(readKeptRows(s, 'g1:p2:staff')).toEqual({ talk: false });
    expect(readKeptRows(s, 'g2:p1:owner')).toEqual({});
    for (let i = 0; i < LATE_ROWS_MAX; i += 1) saveKeptRows(s, `g:${i}`, { trainer: true });
    expect(readKeptRows(s, 'g1:p1:owner')).toEqual({});
    expect((JSON.parse(s.map.get(LATE_ROWS_KEY)!) as unknown[]).length).toBe(LATE_ROWS_MAX);
    s.map.set(LATE_ROWS_KEY, '[["x"],3,["y",{"talk":"yes","trainer":true}]]');
    expect(readKeptRows(s, 'x')).toEqual({});
    expect(readKeptRows(s, 'y')).toEqual({ trainer: true });
    expect(readKeptRows(null, 'y')).toEqual({});
    expect(() => saveKeptRows({ getItem: () => null, setItem: () => { throw new Error('full'); } }, 'y', {})).not.toThrow();
  });
});
