/** R-1314 (audit L9-forms-01): when a form asks before it closes, and what it says. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { translate } from '../../src/crm/lang/lang';
import { anyText, CLOSE_WORDS, closeQuestion, formTyped, saveMayLand, type CloseState } from '../../src/crm/logic/formTyped';

describe('typed', () => {
  it('only a real difference counts', () => {
    const first = { fullName: 'Asha', phone: '', passCompany: '' };
    expect(formTyped(first, { ...first })).toBe(false);
    expect(formTyped(first, { ...first, phone: '   ' })).toBe(false);
    expect(formTyped(first, { ...first, fullName: ' Asha ' })).toBe(false);
    expect(formTyped(first, { ...first, phone: '98' })).toBe(true);
    expect(formTyped(first, { ...first, fullName: '' })).toBe(true);
  });

  it('anyText', () => {
    expect(anyText('', '  ')).toBe(false);
    expect(anyText('', ' 5 ')).toBe(true);
  });

  it('a save that may still land: marked itself, or in the reason of a plan that did not save', () => {
    const marked = Object.assign(new Error('No internet.'), { mayLand: true });
    expect(saveMayLand(marked)).toBe(true);
    expect(saveMayLand(Object.assign(new Error('x'), { reason: marked }))).toBe(true);
    for (const e of [new Error('x'), Object.assign(new Error('x'), { reason: new Error('y') }), null, undefined, 'mayLand']) expect(saveMayLand(e)).toBe(false);
  });
});

describe('the question', () => {
  const none: CloseState = { typed: false, saving: false, kept: false, mayLand: false, savedName: null };
  const all: CloseState = { typed: true, saving: false, kept: false, mayLand: true, savedName: 'Asha' };

  it('the first row that fits', () => {
    expect(closeQuestion(none)).toBeNull();
    expect(closeQuestion({ ...none, typed: true })).toEqual({ words: CLOSE_WORDS.typed });
    expect(closeQuestion({ ...none, typed: true, savedName: 'Asha' })).toEqual({ words: CLOSE_WORDS.planMissing, vars: { name: 'Asha' }, stay: 'stay' });
    expect(closeQuestion({ ...none, mayLand: true })).toEqual({ words: CLOSE_WORDS.mayLand, stay: 'close' });
    expect(closeQuestion(all)).toEqual({ words: CLOSE_WORDS.mayLand, stay: 'close' });
    expect(closeQuestion({ ...all, kept: true })).toBeNull();
    expect(closeQuestion({ ...all, saving: true })).toBeNull();
  });

  it('every line is there in Hinglish too', () => {
    for (const words of Object.values(CLOSE_WORDS)) expect(translate('hinglish', words, { name: 'Asha' })).not.toBe(translate('en', words, { name: 'Asha' }));
  });

  it('no box of the browser', () => {
    expect(readFileSync(fileURLToPath(new URL('../../src/crm/ui/closeAsk.ts', import.meta.url)), 'utf8')).not.toMatch(/\b(confirm|alert)\(/);
  });
});
