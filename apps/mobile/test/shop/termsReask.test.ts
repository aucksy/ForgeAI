// R-630 slice B (design note docs/designs/R-630.md 3d): the terms tick is raised to the new notice, members with an
// older tick are asked once per open until they tick, sharing with the gym pauses until then, and the tick is kept
// on the server (0110) for the gym member and the account, resent until the server confirms.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { agreementKept, agreementRecord, FEED_TERMS_VERSION, TERMS_AGREED_VERSION } from '@/shop/joinTerms';
import {
  REASK_WORDS,
  reaskAgreeLabel,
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

const EN = 'docs/legal/privacy.body.html';
const HI = 'docs/legal/privacy-hi.body.html';
/** F378: the notices that ask nobody to tick again. Only for data that stays on the member's own device. */
const NO_TICK_NEEDED = repo('docs/legal/no-tick-needed.json');
const NO_TICK_FIELDS = ['notice', 'tick', 'why', 'en', 'hi'];
/** The sha256 of a notice's words, the same on every computer (line ends and the empty end do not count). */
const fingerprint = (p: string) => createHash('sha256').update(repo(p).replace(/\r\n/g, '\n').trimEnd(), 'utf8').digest('hex');
/** The entries of the list file; null = no file or a broken one. */
const noTickEntries = (list: string | null): Record<string, unknown>[] | null => {
  try {
    const rows = (JSON.parse(list ?? '') as { notices?: unknown }).notices;
    return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : null;
  } catch {
    // quiet: a file that does not read is a problem line below, never "allowed".
    return null;
  }
};
/**
 * Null = the tick version belongs to this notice, else what is wrong. The same rule as tick_problem in
 * scripts/legal_pages.py: both run test/fixtures/no-tick-cases.json.
 */
const tickProblem = (notice: string, tick: string, en: string, hi: string, list: string | null): string | null => {
  const rows = noTickEntries(list);
  if (!rows) return 'docs/legal/no-tick-needed.json cannot be read';
  if (rows.some((r) => NO_TICK_FIELDS.some((k) => typeof r?.[k] !== 'string' || (r[k] as string).trim() === '')))
    return 'an entry of docs/legal/no-tick-needed.json has a missing field';
  if (notice === tick) return null;
  const e = rows.find((r) => r.notice === notice);
  if (!e) return `the notice of ${notice} needs a new tick, or an entry in docs/legal/no-tick-needed.json`;
  if (e.tick !== tick) return `the entry of ${notice} keeps the tick of ${String(e.tick)}, but the app says ${tick}`;
  if (e.en !== en || e.hi !== hi) return `the notice of ${notice} has other words than its entry: read them again`;
  return null;
};

describe('R-630 3d: the tick version is the notice date', () => {
  it('TERMS_AGREED_VERSION is the "Last updated" date of the English and Hindi notices', () => {
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const m = /Last updated: (\d{1,2}) ([A-Z][a-z]{2}) (\d{4})\./.exec(repo('docs/legal/privacy.body.html'));
    expect(m, 'the English notice has a "Last updated" line').not.toBeNull();
    const iso = `${m![3]}-${String(MONTHS.indexOf(m![2]) + 1).padStart(2, '0')}-${m![1].padStart(2, '0')}`;
    // F378 (23 Dec 2026): or the notice stands in the small list docs/legal/no-tick-needed.json, for data that never
    // leaves the member's own device: not saved, not sent.
    expect(tickProblem(iso, TERMS_AGREED_VERSION, fingerprint(EN), fingerprint(HI), NO_TICK_NEEDED)).toBeNull();
    // R-893 (owner, 4 Dec 2026): the fee reminder line; members are asked to tick again.
    // R-917 (owner, 5 Dec 2026): the 5 Dec lines; 4 Dec was never released, so members tick once.
    // R-942 (owner, 8 Dec 2026): the 8 Dec privacy lines; members tick once.
    // R-944 (owner, 9 Dec 2026: "yes to all for privacy notice changes"): the 9 Dec keep-for lines; 8 Dec was
    // never released, so members tick once.
    // R-950 (owner, 10 Dec 2026: "Yes I approve all 4 live changes", item 4 the privacy lines): the 10 Dec join photo
    // and not-on-the-list lines; 9 Dec was never released, so members tick once.
    // R-914 (owner, 11 Dec 2026: "Yes, go live"): the reinstall line, notice dated 11 Dec.
    // R-861 (owner, 12 Dec 2026: "Do it, I approve the wording"): the AI privacy lines, notice dated 12 Dec.
    // R-1057/R-1058 (15 Dec 2026): sign-in required, Apple on iPhone, the tick at sign-in; notice dated 15 Dec.
    // R-1082 1b (21 Dec 2026): the desk request, the join photo kept, 1a's TestFlight lines; notice dated 21 Dec.
    // R-1139 and F444 (25 Dec 2026): a crash report can wait on the phone, and a gym's pop-ups on iPhones; notice dated
    // 28 Dec 2026, the day of the panel deploy, one tick for both.
    expect(TERMS_AGREED_VERSION).toBe('2026-12-28');
    // F378 (25 Dec 2026): the watch shows its own step count, and nobody ticks again. The Hindi notice has the same date
    // as the English one, whatever day it goes live: a day written here by hand went old when the day moved.
    const HINDI = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
    expect(repo(HI)).toContain(`आखिरी बदलाव: ${m![1]} ${HINDI[MONTHS.indexOf(m![2])]} ${m![3]}।`);
  });

  it('F378: a notice that needs no new tick is named with its exact date and its exact words', () => {
    const { cases } = JSON.parse(repo('apps/mobile/test/fixtures/no-tick-cases.json')) as {
      cases: { name: string; notice: string; tick: string; en: string; hi: string; list: string | null; says: string | null }[];
    };
    expect(cases.length).toBeGreaterThan(10);
    for (const c of cases) {
      const said = tickProblem(c.notice, c.tick, c.en, c.hi, c.list);
      if (c.says === null) expect(said, c.name).toBeNull();
      else expect(said ?? 'no problem', c.name).toContain(c.says);
    }
    // Seven entries: the watch steps (25 Dec 2026), the private link on a receipt the gym sends to its own member
    // (R-1181, 26 Dec 2026), check-in by location, which asks on its own page (R-1208), MettleUp Plus for life, which
    // uses only what MettleUp has already for a signed-in member (R-1405, 29 Dec 2026), and its two pools of places, one for
    // each phone type, with the same data for the same gift (R-1409), F673 (1 Jan 2027): the winners' list of a challenge has
    // the number of days too, for the same gym and the same one thing, and the Gym feed, whose yes stands at its own switch
    // (R-1402). Another one is a decision, not a habit: name it here.
    expect(noTickEntries(NO_TICK_NEEDED)).toHaveLength(7);
    expect((noTickEntries(NO_TICK_NEEDED) ?? []).filter((e) => String(e.why).startsWith('R-1409:'))).toHaveLength(1);
    expect((noTickEntries(NO_TICK_NEEDED) ?? []).filter((e) => String(e.why).startsWith('F673:'))).toHaveLength(1);
    expect((noTickEntries(NO_TICK_NEEDED) ?? []).filter((e) => String(e.why).startsWith('R-1402:'))).toHaveLength(1);
    // Both notices promise it: the steps are not saved and not sent.
    expect(repo(EN)).toContain('MettleUp does not save or send your steps.');
    expect(repo(HI)).toContain('MettleUp आपके कदम न सेव करता है, न कहीं भेजता है।');
  });

  it('R-1402: the yes at the share switch is for the notice that first tells of the Gym feed; nobody else is asked', () => {
    const [y, m, d] = FEED_TERMS_VERSION.split('-').map(Number);
    const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m! - 1];
    const told = repo(EN).split(`${d} ${month} ${y}:</p>`)[1] ?? '';
    expect(told.split('</ul>')[0]).toContain('the Gym feed. If you turn it on');
    // A member with the tick of 28 Dec 2026 does not get the page for everybody.
    expect(reaskNeeded({ kept: agreementRecord(NOW, '2026-12-28'), inGym: true, signedIn: true, accountVersion: null })).toBe(false);
  });

  it('a tick for the old version no longer counts', () => {
    expect(agreementKept(agreementRecord(NOW, '2026-12-24'))).toBe(false); // the third batch's notice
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

describe('R-630 3d / R-908: the sheet (short, owner board 5 Dec 2026)', () => {
  it('one title, one line, the required box, Continue; what changed and what waits live in Learn more', () => {
    expect(REASK_WORDS.title).toBe("We've updated our terms");
    expect(REASK_WORDS.sub).toBe('Please read the changes and agree below.');
    expect(reaskAgreeLabel()).toBe("I'm 18 or older and agree to the Terms and Privacy notice");
    expect(REASK_WORDS.changedTitle).toBe('What changed since 1 December 2026:');
    // G2: exactly the notice's 4 Dec changes, then R-917's 5 Dec ones, then R-1057's 15 Dec ones.
    // F444 (D10/R14): one more, the iPhone pop-up line, riding 1b's notice update (one re-ask).
    expect(REASK_WORDS.changed.length).toBe(17);
    expect(REASK_WORDS.changed[15]).toMatch(/MettleUp Plus for life/);
    expect(REASK_WORDS.changed[16]).toMatch(/gym mates in Feed\. It is off until you turn it on/);
    expect(REASK_WORDS.changed[9]).toMatch(/steps the watch counted today/);
    expect(REASK_WORDS.changed[10]).toMatch(/locked number for up to 30 minutes/);
    expect(REASK_WORDS.changed[14]).toMatch(/^If the app crashes and the report cannot go out at once, it waits on your phone/);
    expect(REASK_WORDS.changed[11]).toMatch(/private link that opens the receipt/);
    expect(REASK_WORDS.changed[12]).toMatch(/check-in by location.*never your position/);
    expect(REASK_WORDS.changed[13]).toMatch(/^After 12 January 2027, gym pop-ups can reach iPhones/);
    expect(REASK_WORDS.changed[13]).toMatch(/Apple's push service/);
    expect(REASK_WORDS.changed[3]).toMatch(/not signed in yet, verifying your gym membership with one WhatsApp message also signs you in/);
    expect(REASK_WORDS.changed[6]).toMatch(/need a MettleUp account/);
    expect(REASK_WORDS.changed[6]).toMatch(/Apple on an iPhone/);
    expect(REASK_WORDS.changed.join(' ')).not.toMatch(/Tell my gym/);
    expect(REASK_WORDS.changed[4]).toMatch(/start switched on/);
    expect(REASK_WORDS.changed[5]).toMatch(/profile photo/);
    // R-893: the fee line stays: the day only, never the amount.
    expect(REASK_WORDS.changed[0]).toMatch(/day a gym fee is due, and never the amount/);
    expect(REASK_WORDS.changed[1]).toMatch(/MettleUp Plus/);
    // F444: "Nothing has changed in what we collect or share" is out: the last line says that Apple makes a code.
    expect(REASK_WORDS.changed[2]).toBe('The notice now also covers the iPhone app.');
    expect(REASK_WORDS.changed.join(' ')).not.toContain('Nothing has changed'); // old words on purpose
    expect(REASK_WORDS.changed.join(' ')).not.toMatch(/You choose what the app shares|every company/);
    // G5 code review (R-630): the leaderboard keeps going while paused, so the line says so.
    expect(REASK_WORDS.until).toBe('Until you agree, the optional features above are paused. Your gym still sees your name, check-ins, payments and daily numbers.');
    expect(REASK_WORDS.continue).toBe('Continue');
    // The switches start on, so the line never says they were left off (release review, 22 Dec 2026).
    expect(REASK_WORDS.stay).toContain('even if you switch these off');
    for (const l of [REASK_WORDS.title, REASK_WORDS.sub, REASK_WORDS.until, REASK_WORDS.again, REASK_WORDS.stay, ...REASK_WORDS.changed]) {
      expect(l.split(/\s+/).length, l).toBeLessThanOrEqual(40);
    }
    const screen = src('app/terms-changed.tsx');
    // No "Not now" button: Continue is dimmed until the box is ticked (the only error line is a failed save, G5).
    expect(screen).not.toContain('GhostButton');
    expect(screen).toContain('disabled={!agreed}');
    expect(screen).toContain('<AgreeBox');
    expect(screen).toContain('agreeFromReask(');
    // G5 feel review 29 Nov 2026: at the largest text the tick grew past its fixed 24 dp box and showed as a slash.
    for (const f of ['shop/JoinSharingBox.tsx', 'shop/JoinAgreement.tsx', 'shop/TermsSheetParts.tsx']) expect(src(f), f).toContain('<Text allowFontScaling={false}');
    // R-917: the join screen now uses the same parts (owner's change 2: the R-908 terms design on the join screen).
    expect(src('onboarding/components/GymFirstJoin.tsx')).toContain('<AgreeBox');
    expect(src('shop/InviteScreen.tsx')).toContain('<JoinChoices');
  });

  it('is checked at every open, after the under-18 check', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain('startTermsCheck');
  });

  it('a join sends the tick to the gym at once', () => {
    // join-one-journey B3: in the one engine, after the join went through.
    const engine = src('onboarding/gymFirstApi.ts');
    const held = engine.slice(engine.indexOf('async function joinHeldNow'), engine.indexOf('export async function startJoinVerify'));
    expect(held.indexOf('void sendPendingTick();')).toBeGreaterThan(held.indexOf('if (words) return words;'));
    expect(held.indexOf('if (words) return words;')).toBeGreaterThan(0);
  });
});
