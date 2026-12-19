/**
 * R-1103 proof feel notes (main chat, 19 Dec 2026):
 *  1. A member VERIFIES with WhatsApp and is never "checked" (hard words rule). The add-member hint said
 *     "Checked on WhatsApp."; the Invite screen and the free-trial card said "check their number on WhatsApp".
 *  2. "Pick a plan first." was a dead end on the add-member plan step; it now points to "No plan now" too.
 *  3. The design board (3yDjr1m4UaSSwgJ8FFYYqE) makes "Update number on this record" the main button when it shows.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { ONE_FORM_WORDS } from '../../src/crm/logic/oneForm';

const ROOT = fileURLToPath(new URL('../../src/crm/', import.meta.url));
const SRC = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const NEXT_STEP = 'Tap a plan above, or tap “No plan now” to add them without a plan.';

function allSources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return allSources(p);
    return /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

describe('R-1103: verify words, the plan step next step, the board button order', () => {
  it('the add-member hint says the number is verified, never checked', () => {
    expect(ONE_FORM_WORDS.checked).toBe('This number is verified with WhatsApp.');
    expect(HINGLISH[ONE_FORM_WORDS.checked]).toBe('Yeh number WhatsApp se verify ho chuka hai.');
  });

  it('no panel line says a number is checked on WhatsApp (negative: the whole family)', () => {
    const bad = /Checked on WhatsApp|check(ed)? their number on WhatsApp|check their number with WhatsApp|WhatsApp par apna number check/;
    const hits = allSources(ROOT).filter((p) => bad.test(readFileSync(p, 'utf8')));
    expect(hits).toEqual([]);
  });

  it('Next with no plan names both ways on, in English and Hinglish', () => {
    expect(SRC('ui/forms/MemberFormSheet.tsx')).toContain(`sale.setProblem({ field: 'plan', message: t('${NEXT_STEP}') });`);
    expect(NEXT_STEP).toContain(`“${ONE_FORM_WORDS.noPlan}”`);
    expect(HINGLISH[NEXT_STEP]).toContain(`“${HINGLISH[ONE_FORM_WORDS.noPlan]}”`);
  });

  it('"Update number on this record" is the main button when it shows; "Add as member" steps back', () => {
    const card = SRC('ui/DeskAskCard.tsx');
    expect(card).toContain("const updateFirst = v.sameName.some((s) => s.action === 'update');");
    expect(card).toMatch(/variant="primary"\s+needsInternet\s+disabled=\{off\}\s+data-testid="desk-ask-update-number"/);
    expect(card).toMatch(/variant=\{updateFirst \? 'ghost' : 'primary'\}\s+needsInternet\s+disabled=\{off\}\s+data-testid="desk-ask-add"/);
  });
});
