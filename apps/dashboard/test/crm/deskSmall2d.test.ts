/**
 * R-1207 (openspec desk-small-2, part B), lines 9 and 15: every "write to MettleUp" names a way that exists, and the
 * number that counts fees only is called "Fees collected". The real screens: e2e/desk-small-2d.spec.mjs. GST (line 14):
 * test/crm/expenses.test.ts. Help words (lines 10 and 16): deploy/panel/helpArticles.test.mjs.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { PAUSED_WORDS, askAssistant } from '../../src/crm/assistant/api';
import { branchErrorWords } from '../../src/crm/branches/logic';
import { GROWTH_CSV_HEADERS, metricLabel } from '../../src/crm/logic/businessGrowth';
import { payErrorWords } from '../../src/crm/logic/payMettleUp';
import { entryErrorWords } from '../../src/crm/machines/entryMachineAdmin';

const ROOT = fileURLToPath(new URL('../../src/crm', import.meta.url));
const ASSIST = fileURLToPath(new URL('../../../../deploy/panel/assist.js', import.meta.url));

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

describe('R-1207, line 9: one contact line', () => {
  it('no text says only "message MettleUp"', () => {
    const all = files(ROOT);
    expect(all.length).toBeGreaterThan(100);
    const bare = all.filter((f) => /message MettleUp/i.test(readFileSync(f, 'utf8')));
    expect(bare).toEqual([]);
  });

  it('a short error line names the page Help and feedback', () => {
    for (const words of [
      payErrorWords({ message: 'NOT_OPEN' }),
      branchErrorWords('TOO_MANY'),
      entryErrorWords({ message: 'TOO_MANY' }),
      entryErrorWords({ message: 'DUPLICATE_SERIAL' }),
    ]) {
      expect(words).toMatch(/write to MettleUp from Help and feedback/i);
    }
  });

  it('the paused line is the same in the panel and on its server, and names a page that exists', () => {
    expect(PAUSED_WORDS).toBe('AI answers are paused for your gym. Write to MettleUp from Help and feedback to turn them back on.');
    expect(readFileSync(ASSIST, 'utf8')).toContain(`export const PAUSED_WORDS = '${PAUSED_WORDS}';`);
  });

  it('the server says "paused": the answer to the owner is that line, whatever words the server sent', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const paused = async () => new Response(JSON.stringify({ error: 'Older words of the server.', reason: 'paused' }), { status: 503 });
    const answer = await askAssistant('key', { text: 'Who owes?', spoken: false, lang: 'en', ctx: {} as never }, paused as typeof fetch);
    warned.mockRestore();
    expect(answer).toMatchObject({ ok: false, reason: 'paused', status: 503, words: { text: PAUSED_WORDS } });
  });
});

describe('R-1207, line 15: fees only is called "Fees collected"', () => {
  it('on Your growth and in its Excel file, where every column keeps its place', () => {
    expect(metricLabel('money')).toBe('Fees collected');
    expect(GROWTH_CSV_HEADERS).toHaveLength(14);
    expect(GROWTH_CSV_HEADERS.slice(0, 5)).toEqual(['Month', 'Part', 'Month finished', 'Fees collected (INR)', 'Active members at month end']);
    expect(GROWTH_CSV_HEADERS.at(-1)).toBe('Final');
  });
});
