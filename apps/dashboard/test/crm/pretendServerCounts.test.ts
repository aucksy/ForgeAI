/**
 * R-1415, TF-622 (31 Dec 2026): every look of the panel reads two COUNTS, and "Updated just now" is said only when
 * both came. The browser tests run on a pretend gym server (e2e/support.mjs). It gave no answer to these counts, which
 * the real server never does (0053, 0137), so six browser tests read "Could not refresh". This guard takes the answer
 * the pretend server gives by itself and reads it with the panel's own readers: a new gym, so nobody waits.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { questionCountFrom } from '../../src/crm/logic/askQuestions';
import { talkCountFrom } from '../../src/crm/logic/memberMessages';

const SUPPORT = readFileSync(join(__dirname, '../../e2e/support.mjs'), 'utf8');

/** What the pretend server answers by itself (its own `switch`), as an object; null when it has no answer of its own. */
function ownAnswer(fn: string): unknown {
  const m = new RegExp(`case '${fn}':\\s*return \\{ ok: true, (\\w+): (\\d+) \\};`).exec(SUPPORT);
  return m ? { ok: true, [m[1]!]: Number(m[2]) } : null;
}

describe('the pretend gym server answers the counts as the real one does', () => {
  it('conversations that wait for a reply', () => {
    expect(talkCountFrom(ownAnswer('owner_talk_count'))).toBe(0);
  });

  it('questions that wait for an answer', () => {
    expect(questionCountFrom(ownAnswer('owner_question_count'))).toBe(0);
  });

  it('no answer is not a count of 0: the panel then says that it could not refresh', () => {
    expect(talkCountFrom(null)).toBeNull();
    expect(questionCountFrom(null)).toBeNull();
    expect(talkCountFrom([])).toBeNull();
  });
});
