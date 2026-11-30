/**
 * R-765 (A-62, T129): a What's new line about a fix for one kind of phone ("On some phones ...", "OPPO", "iPhone")
 * stays out of every place the app shows What's new until a real test on that kind of phone is recorded beside it
 * (deviceFix.proof: the phone, the day, what was tested). 0.79.0's sound line was never tested on the OPPO it was
 * written for, so it is hidden until it is. The release check (scripts/ci/release_notes_check.py) stops a release
 * whose own lines hold an unproven one, because Play's notes do not pass through this filter.
 */
import { describe, expect, it } from 'vitest';

import * as wn from '@/lib/whatsNew';

const api = wn;
type Line = { text: string; androidOnly?: true; deviceFix?: { on: string; proof?: { device: string; date: string; what: string } } };
const entry = (lines: Line[]) => ({ version: '9.9.9', date: '1 Dec 2026', lines });
const PROOF = { device: 'OPPO A78 (owner)', date: '2 Dec 2026', what: '"Rest is over" rang with the screen off' };

describe('R-765 which lines name a kind of phone', () => {
  it('spots phone kinds and "some phones", not every mention of a phone or a watch', () => {
    for (const t of [
      'On some phones, gym messages made no sound. Now they do.',
      'On OPPO and OnePlus phones the timer now rings.',
      'On iPhone, the rest timer now keeps time.',
      'Fixed on Android 14: the alarm rings.',
      'On phones that block alarms, rest now rings.',
    ])
      expect(api.namesPhoneKind(t), t).toBe(true);
    for (const t of [
      'Signing in with your phone number now also keeps your workouts safe.',
      'Have a Wear OS watch? Start a workout and tap "Install on watch".',
      'On your watch, the workout now stays open while you log sets on your phone.',
      'Bar charts now show month names along the bottom.',
    ])
      expect(api.namesPhoneKind(t), t).toBe(false);
  });
});

describe('R-765 unproven phone fixes are never shown', () => {
  it('leaves out a phone-kind line with no proof, keeps it with proof on that kind of phone', () => {
    const fix = 'On some phones, gym messages made no sound. Now they do.';
    const out = api.provenLinesOnly([
      entry([{ text: 'A.' }, { text: fix, deviceFix: { on: 'OPPO and OnePlus phones' } }, { text: 'B.' }]),
    ]);
    expect(out[0].lines.map((l: Line) => l.text)).toEqual(['A.', 'B.']);
    const proven = api.provenLinesOnly([entry([{ text: fix, deviceFix: { on: 'OPPO and OnePlus phones', proof: PROOF } }])]);
    expect(proven[0].lines.map((l: Line) => l.text)).toEqual([fix]);
  });

  it('fails closed: a phone-kind line that forgot its deviceFix tag is hidden too', () => {
    const out = api.provenLinesOnly([entry([{ text: 'On iPhone, the rest timer now keeps time.' }])]);
    expect(out[0].lines).toEqual([]);
  });

  it('a proof on another kind of phone, with no year, or with nothing tested does not count', () => {
    const on = 'OPPO and OnePlus phones';
    const bad = [
      { ...PROOF, device: 'Pixel 8 cloud emulator' },
      { ...PROOF, date: '2 Dec' },
      { ...PROOF, what: '' },
    ];
    for (const proof of bad) expect(api.phoneProofProblem({ text: 'x', deviceFix: { on, proof } }), JSON.stringify(proof)).toBeTruthy();
    expect(api.phoneProofProblem({ text: 'x', deviceFix: { on, proof: PROOF } })).toBeNull();
    expect(api.phoneProofProblem({ text: 'Bar charts now show month names.' })).toBeNull();
  });

  it('code review: "Android 14" can be proven, a vague kind never, plain phone words are not a kind', () => {
    const t = 'Fixed on Android 14: the alarm rings.';
    const proof = { device: 'Pixel 7 on Android 14', date: '2 Dec 2026', what: 'rang' };
    expect(api.phoneProofProblem({ text: t, deviceFix: { on: 'Android 14', proof } })).toBeNull();
    expect(api.phoneProofProblem({ text: t, deviceFix: { on: 'Android 14', proof: { ...proof, device: 'Pixel 7 on Android 13' } } })).toBeTruthy();
    expect(api.phoneProofProblem({ text: t, deviceFix: { on: 'some phones', proof } })).toMatch(/names no phone/);
    for (const s of ['Your backup stays on the phone where you made it.', 'Signing out now also signs you out on other devices.'])
      expect(api.namesPhoneKind(s), s).toBe(false);
  });
});

describe('R-765 the real log', () => {
  it("0.79.0's sound line is hidden everywhere until it is heard on an OPPO; its other 5 lines stay", () => {
    const v = wn.WHATS_NEW_LOG.find((e) => e.version === '0.79.0');
    const texts = (v?.lines ?? []).map((l) => l.text);
    expect(texts.some((t) => /made no sound/.test(t))).toBe(false);
    expect(texts).toHaveLength(5);
    for (const e of wn.WHATS_NEW_LOG) for (const l of e.lines) expect(api.phoneProofProblem(l), l.text).toBeNull();
  });

  it('the iPhone and the Android phone both get only proven lines (platform sides)', () => {
    for (const iphone of [true, false])
      for (const e of wn.WHATS_NEW_LOG)
        for (const l of wn.linesForPhone(e.lines, iphone)) expect(api.phoneProofProblem(l), `${iphone} ${l.text}`).toBeNull();
    // An entry with an unproven line, read as an iPhone and as an Android phone.
    const raw = [entry([{ text: 'On some phones, X works.' }, { text: 'Y.' }])];
    for (const iphone of [true, false])
      expect(wn.linesForPhone(api.provenLinesOnly(raw)[0].lines, iphone).map((l: Line) => l.text)).toEqual(['Y.']);
  });
});
