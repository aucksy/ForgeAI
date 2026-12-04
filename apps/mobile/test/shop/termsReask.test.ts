// R-630 slice B (design note docs/designs/R-630.md 3d): the terms tick is raised to the new notice, members with an
// older tick are asked once per open until they tick, sharing with the gym pauses until then, and the tick is kept
// on the server (0110) for the gym member and the account, resent until the server confirms.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { reaskOptionalLine, SHARING_WORDS } from '@/shop/joinSharing';
import { agreementKept, agreementRecord, TERMS_AGREED_VERSION } from '@/shop/joinTerms';
import {
  REASK_WORDS,
  parsePendingTick,
  pendingTickRecord,
  reaskNeeded,
  setTermsPaused,
  setUnder18Hold,
  sharingFromPrefs,
  termsPaused,
  tickPartsToSend,
  under18Held,
} from '@/shop/termsReask';

const repo = (p: string) => readFileSync(resolve(__dirname, '../../../..', p), 'utf8');
const src = (p: string) => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
const NOW = Date.UTC(2026, 11, 2);

describe('R-630 3d: the tick version is the notice date', () => {
  it('TERMS_AGREED_VERSION is the "Last updated" date of the English and Hindi notices', () => {
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const m = /Last updated: (\d{1,2}) ([A-Z][a-z]{2}) (\d{4})\./.exec(repo('docs/legal/privacy.body.html'));
    expect(m, 'the English notice has a "Last updated" line').not.toBeNull();
    const iso = `${m![3]}-${String(MONTHS.indexOf(m![2]) + 1).padStart(2, '0')}-${m![1].padStart(2, '0')}`;
    expect(TERMS_AGREED_VERSION).toBe(iso);
    // R-893 (owner, 4 Dec 2026): the fee reminder line; members are asked to tick again.
    expect(TERMS_AGREED_VERSION).toBe('2026-12-04');
    expect(repo('docs/legal/privacy-hi.body.html')).toContain('आखिरी बदलाव: 4 दिसंबर 2026।');
  });

  it('a tick for the old version no longer counts', () => {
    expect(agreementKept(agreementRecord(NOW, '2026-11-10'))).toBe(false);
    expect(agreementKept(agreementRecord(NOW))).toBe(true);
  });
});

describe('R-630 3d: who is asked again', () => {
  const old = agreementRecord(NOW, '2026-11-10');
  const cur = agreementRecord(NOW);
  it('a gym member or a signed-in member with an older tick, or none', () => {
    expect(reaskNeeded({ kept: old, inGym: true, signedIn: false, accountVersion: null })).toBe(true);
    expect(reaskNeeded({ kept: null, inGym: false, signedIn: true, accountVersion: '2026-11-10' })).toBe(true);
  });
  it('never someone whose data stays on the phone (no gym, no account)', () => {
    expect(reaskNeeded({ kept: null, inGym: false, signedIn: false, accountVersion: null })).toBe(false);
  });
  it('never after the current tick, on this phone or on another phone of the same account', () => {
    expect(reaskNeeded({ kept: cur, inGym: true, signedIn: true, accountVersion: null })).toBe(false);
    expect(reaskNeeded({ kept: old, inGym: false, signedIn: true, accountVersion: TERMS_AGREED_VERSION })).toBe(false);
  });

  it("G5 point 10: a tick on another phone does not lift the pause for this phone's gym; the sheet asks its sharing", () => {
    expect(reaskNeeded({ kept: old, inGym: true, signedIn: true, accountVersion: TERMS_AGREED_VERSION })).toBe(true);
    expect(reaskNeeded({ kept: null, inGym: true, signedIn: true, accountVersion: TERMS_AGREED_VERSION })).toBe(true);
    expect(src('shop/termsTickRun.ts')).toContain('accountVersion === TERMS_AGREED_VERSION && link == null');
  });
});

describe('R-630 3d: sharing pauses until the tick', () => {
  it('starts paused (safe side) and opens only when told', () => {
    expect(termsPaused()).toBe(true);
    expect(under18Held()).toBe(true);
    setUnder18Hold(false);
    expect(termsPaused()).toBe(true);
    setTermsPaused(false);
    expect(termsPaused()).toBe(false);
    setTermsPaused(true);
    expect(termsPaused()).toBe(true);
  });

  // G5 code review (29 Nov 2026): after the under-18 delete, the leaderboard was still sent and a join tick lifted
  // the pause for the other three.
  it('an under-18 member: no tick opens the pause, and the leaderboard stops too', () => {
    setUnder18Hold(true);
    setTermsPaused(false);
    expect(termsPaused()).toBe(true);
    setUnder18Hold(false);
    expect(termsPaused()).toBe(false);
    setTermsPaused(true);
    const board = src('shop/leaderboardSync.ts');
    const push = board.slice(board.indexOf('export function pushBoard'));
    expect(push.indexOf('under18Held()')).toBeGreaterThan(0);
    expect(push.indexOf('under18Held()')).toBeLessThan(push.indexOf('pusher.push('));
    // Set from the saved age at every open, and at "Delete and continue".
    expect(src('shop/termsTickRun.ts')).toMatch(/setUnder18Hold\(under18\)/);
    const ask = src('cloud/under18Ask.ts');
    const after = ask.slice(ask.indexOf('export async function afterUnder18Confirmed'));
    expect(after.indexOf('setUnder18Hold(true)')).toBeGreaterThan(0);
    expect(after.indexOf('setUnder18Hold(true)')).toBeLessThan(after.indexOf('startUnder18Delete('));
  });

  it('an untick closes the pause again and leaves nothing to send', () => {
    const t = src('shop/useTermsAgreement.ts');
    expect(t).toContain('setTermsPaused(!agreed)');
    expect(t).not.toContain('if (agreed) setTermsPaused(false)');
    expect(t).toMatch(/setMeta\(TICK_PENDING_KEY, agreed \? pendingTickRecord\([^]*?\) : ''\)/);
  });

  it('the trainer summary, machine use and the pop-up code all wait while paused; switching off still goes through', () => {
    const trainer = src('shop/trainerSync.ts');
    expect(trainer).toMatch(/termsPaused\(\)/);
    expect(src('shop/machineBusySync.ts')).toMatch(/!termsPaused\(\)/);
    expect(src('shop/pushToken.ts')).toMatch(/termsPaused\(\)/);
  });

  it('the box on the sheet starts from the member\'s current switches', () => {
    expect(sharingFromPrefs({ shareWithTrainers: true, shareMachineUse: false, gymMessagesOn: true })).toEqual({
      trainers: true,
      machines: false,
      messages: true,
    });
  });
});

describe('R-630 3d: the tick is resent until the server keeps it', () => {
  it('a pending record round-trips; anything unreadable is nothing pending', () => {
    const raw = pendingTickRecord({ v: TERMS_AGREED_VERSION, how: 'reask', gymSent: null, accountSent: false });
    expect(parsePendingTick(raw)).toEqual({ v: TERMS_AGREED_VERSION, how: 'reask', gymSent: null, accountSent: false });
    expect(parsePendingTick('{bad')).toBeNull();
    expect(parsePendingTick(JSON.stringify({ v: 'x', how: 'reask' }))).toBeNull();
    expect(parsePendingTick(null)).toBeNull();
  });

  it('sends the gym part for the gym the phone is in now, and the account part once signed in', () => {
    const p = { v: TERMS_AGREED_VERSION, how: 'join' as const, gymSent: null, accountSent: false };
    expect(tickPartsToSend(p, { memberId: 'm1', signedIn: false })).toEqual({ gym: true, account: false });
    expect(tickPartsToSend({ ...p, gymSent: 'm1' }, { memberId: 'm1', signedIn: true })).toEqual({ gym: false, account: true });
    // A new gym: its member record gets the tick too.
    expect(tickPartsToSend({ ...p, gymSent: 'm1' }, { memberId: 'm2', signedIn: false })).toEqual({ gym: true, account: false });
    expect(tickPartsToSend({ ...p, gymSent: 'm1', accountSent: true }, { memberId: null, signedIn: true })).toEqual({ gym: false, account: false });
  });
});

describe('R-630 3d: the sheet', () => {
  it('says what changed, that check-ins keep working, and asks for the same tick and the sharing box', () => {
    expect(REASK_WORDS.title).toBe('Our terms and privacy notice changed');
    expect(REASK_WORDS.when).toContain('4 Dec 2026');
    expect(REASK_WORDS.changed.length).toBeGreaterThanOrEqual(3);
    expect(REASK_WORDS.until).toMatch(/check-ins/i);
    // G5 code review: the leaderboard keeps going while paused (the notice: "Always"), so the line says so.
    expect(REASK_WORDS.until).toMatch(/only your leaderboard numbers/);
    expect(REASK_WORDS.until).not.toMatch(/nothing new/);
    for (const l of [REASK_WORDS.title, REASK_WORDS.when, REASK_WORDS.until, ...REASK_WORDS.changed]) {
      expect(l.split(/\s+/).length, l).toBeLessThanOrEqual(30);
    }
    // A fresh reader (29 Nov 2026): two boxes on the sheet, so each line names the tick; "Not now" says what follows.
    expect(REASK_WORDS.until).toContain("I'm 18 or older, and I agree");
    expect(REASK_WORDS.needTick).toContain("I'm 18 or older, and I agree");
    expect(REASK_WORDS.laterNote).toMatch(/ask again/);
    const screen = src('app/terms-changed.tsx');
    expect(screen).toContain('REASK_WORDS.laterNote');
    expect(screen).toContain('reaskOptionalLine(choice)');
    // G5 feel review: a box that opens ticked says it is on from before, and how to stop it.
    expect(reaskOptionalLine({ trainers: true, machines: true, messages: true })).toMatch(/on from before.*Untick/);
    expect(reaskOptionalLine({ trainers: true, machines: false, messages: false })).toMatch(/Part of this.*Choose one by one/);
    expect(reaskOptionalLine({ trainers: false, machines: false, messages: false })).toBe(SHARING_WORDS.optionalReask);
    expect(screen).toContain('<JoinAgreement');
    // G5 feel review 29 Nov 2026: at the largest text the tick grew past its fixed 24 dp box and showed as a slash.
    for (const f of ['shop/JoinSharingBox.tsx', 'shop/JoinAgreement.tsx']) expect(src(f), f).toContain('<Text allowFontScaling={false}');
    expect(screen).toContain('<JoinSharingBox');
    expect(screen).toContain('agreeFromReask(');
  });

  it('is checked at every open, after the under-18 check', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain('startTermsCheck');
  });

  it('a join sends the tick to the gym at once', () => {
    expect(src('shop/InviteScreen.tsx')).toContain('sendPendingTick(');
  });
});
