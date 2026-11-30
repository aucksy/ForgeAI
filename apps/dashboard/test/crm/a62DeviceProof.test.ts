// R-765 (A-62): the admin panel's What's new keeps the member app's rule. A line about one kind of phone ("On iPhone,
// ...") shows only with a real test on that kind of phone recorded beside it (deviceFix.proof). The 10 Nov 2026 iPhone
// install-steps line (R-446) and the 2 Nov gym-link line were never tried on a real iPhone, so they wait.
import { describe, expect, it } from 'vitest';

import * as wn from '../../src/crm/logic/whatsNew';

// Tests first (G3): pushed expected-to-fail; the build turns each into a plain test with typed imports.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const api = wn as any;
type Line = { text: string; deviceFix?: { on: string; proof?: { device: string; date: string; what: string } } };
const PROOF = { device: 'iPhone 13 (Safari, home screen)', date: '3 Dec 2026', what: 'the numbered steps and sign-in once more' };

describe('R-765 admin What\'s new waits for a real phone test', () => {
  it.fails('an iPhone line with no proof is left out; with proof on an iPhone it shows', () => {
    const t = 'On iPhone, Settings now shows clear numbered steps.';
    const raw = [{ id: '2026-12-01', lines: [{ text: t }, { text: 'Members page is faster.' }] as Line[] }];
    expect(api.provenLinesOnly(raw)[0].lines.map((l: Line) => l.text)).toEqual(['Members page is faster.']);
    const ok = [{ id: '2026-12-01', lines: [{ text: t, deviceFix: { on: 'iPhone', proof: PROOF } }] }];
    expect(api.provenLinesOnly(ok)[0].lines.map((l: Line) => l.text)).toEqual([t]);
    expect(api.phoneProofProblem({ text: t, deviceFix: { on: 'iPhone', proof: { ...PROOF, device: 'Chrome on a laptop' } } })).toBeTruthy();
  });

  it.fails('the live list shows no unproven phone line, and keeps every other line', () => {
    const texts = wn.ADMIN_NEWS.flatMap((e) => e.lines.map((l) => l.text));
    expect(texts.some((t) => /On iPhone, Settings now shows clear numbered steps/.test(t))).toBe(false);
    for (const e of wn.ADMIN_NEWS) for (const l of e.lines) expect(api.phoneProofProblem(l), l.text).toBeNull();
    expect(texts.some((t) => /Share app link/.test(t))).toBe(true);
  });
});
