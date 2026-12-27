/**
 * R-1099 F445 (design W6, task 7.6): the next open after the desk added her. The card follows the kept answer: any
 * reader that saves a membership over a kept `deskAsk` answer shows "Your {gym} membership is verified." (the
 * background refresh, PlanEndsCard), except the Gym tab's own MembershipCard (quiet). Plus one front read when the
 * kept answer still has `deskAsk` (at most once a minute).
 * join-one-journey F475 (task 6.5): a slow or failed gym counts as waiting; a join that the gym removed is let go. And the
 * pages: the "no longer joined" card, its two buttons, Back on it, and the Gym tab card.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  deskRead: 'in' as 'in' | 'waiting' | 'declined' | 'notSent' | 'offline' | 'noAnswer' | 'gone',
  deskReads: 0,
  /** Runs while the desk read is on its way (the member joins another gym). */
  during: null as (() => void) | null,
  membershipReads: 0,
  /** Runs while the membership read is on its way. */
  duringMembership: null as (() => void) | null,
  link: null as Record<string, string> | null,
  letGo: [] as (string | null)[],
  membership: null as unknown,
}));
// react-native, AsyncStorage and the file system resolve to ONE stub file in this lane (vitest.config.ts): one mock for all.
vi.mock('@react-native-async-storage/async-storage', () => {
  const storage = {
    getItem: async (k: string) => h.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.mem.set(k, v),
    removeItem: async (k: string) => void h.mem.delete(k),
  };
  return {
    default: storage,
    ...storage,
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default },
    documentDirectory: 'file:///docs/',
    cacheDirectory: 'file:///cache/',
  };
});
// The server's client brings a web address package that needs a real phone; no test here asks a server.
vi.mock('@/cloud/client', () => ({ getSupabase: () => { throw new Error('no server in this test'); }, hasSupabase: () => false }));
vi.mock('@/onboarding/store/onboardingStore', () => ({ useOnboarding: { getState: () => ({ demo: false }) } }));
vi.mock('@/plan/memberPlanStore', () => ({ noteMembership: () => undefined }));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: { getState: () => ({ link: h.link }), subscribe: () => () => undefined },
}));
// The real rule of gymActions.gymLetGo: only the gym that holds this key goes.
vi.mock('@/shop/gymActions', () => ({
  gymLetGo: (key: string | null) => {
    h.letGo.push(key);
    if (key && h.link?.memberKey === key) h.link = null;
  },
}));
vi.mock('@/shop/gymApi', () => ({
  apiDeskRead: async () => {
    h.deskReads += 1;
    h.during?.();
    return h.deskRead;
  },
  apiMembership: async () => {
    h.membershipReads += 1;
    h.duringMembership?.();
    return h.membership ? { ok: true, data: h.membership } : { ok: false, error: { kind: 'offline' } };
  },
}));

import { backPressAction, backStepOf, verifyPageGym, verifyPageMoves } from '@/shop/comeBack';
import type { MembershipAnswer } from '@/shop/membership';
import { DESK_ASK_FRONT_EVERY_MS, deskAskFrontOnce, resetDeskAskFrontForTests } from '@/shop/deskAskFront';
import { forgetJoinedHeld, GYM_HELD_KEY, noteInGym, readSavedHeld, useGymFirst } from '@/onboarding/gymFirstApi';
import { deskAddedHer, keepMembership, onGymKnowsMember, readKeptMembership } from '@/shop/membershipKept';
import { resetVerifiedNoteForTests, showVerifiedNote, useVerifiedNote } from '@/shop/verifiedNote';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');
const LINK = { memberKey: 'mk-1', memberId: 'm-1', gymName: 'Iron Paradise', joinCode: 'ABC123', gymId: 'g-1', name: 'Asha' };
/** The text of a page from one line up to another one; '' when the first line is not there. */
const part = (s: string, from: string, to: string): string => {
  const a = s.indexOf(from);
  if (a < 0) return '';
  const b = s.indexOf(to, a + from.length);
  return s.slice(a, b < 0 ? undefined : b);
};

const ASKED: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Iron Paradise', deskAsk: { at: 1_766_000_000_000 } };
const MEMBER: MembershipAnswer = {
  ok: true,
  gymName: 'Iron Paradise',
  memberName: 'Asha',
  day: '2026-12-18',
  current: null,
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 0,
};
const NOT_ON_LIST: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Iron Paradise' };
const shown = (): string | null => useVerifiedNote.getState().gymName;

// The clock stands still at the day of the answers above (a saved join is only good for a day). Only the date is made up.
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-12-18T10:00:00+05:30'));
afterAll(() => void vi.useRealTimers());

beforeEach(async () => {
  h.mem.clear();
  h.deskRead = 'in';
  h.deskReads = 0;
  h.during = null;
  h.duringMembership = null;
  h.membershipReads = 0;
  h.link = { ...LINK };
  h.letGo = [];
  h.membership = MEMBER;
  resetVerifiedNoteForTests();
  resetDeskAskFrontForTests();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await keepMembership('m-1', ASKED, { quiet: true });
});

describe('the card follows the kept answer (keepMembership)', () => {
  it('the kept answer round-trips its deskAsk', async () => {
    const kept = await readKeptMembership('m-1');
    expect(kept?.answer).toMatchObject({ ok: false, deskAsk: { at: 1_766_000_000_000 } });
  });
  it('kept deskAsk + the background refresh (syncGymReminders) saves a membership first -> the card shows', async () => {
    await keepMembership('m-1', MEMBER);
    expect(shown()).toBe('Iron Paradise');
    // syncGymReminders saves without quiet.
    // TF-121 (208068f51): it keeps the answer the card shows (membershipShown keeps deskAsk), still without quiet.
    expect(read('shop/gymReminders.ts')).toContain('await keepMembership(link.memberId, shown, { stillMine });');
  });
  it("PlanEndsCard's save first -> the card shows (it saves without quiet)", async () => {
    expect(read('shop/PlanEndsCard.tsx')).toContain('void keepMembership(memberId, answer, { stillMine }).then(() => refreshGymReminders());');
    await keepMembership('m-1', MEMBER);
    expect(shown()).toBe('Iron Paradise');
  });
  it("MembershipCard's save (the Gym tab itself) -> no card", async () => {
    await keepMembership('m-1', MEMBER, { quiet: true });
    expect(shown()).toBeNull();
    const card = read('shop/MembershipCard.tsx');
    expect(card).toContain('void keepMembership(link.memberId, answer, { quiet: true, stillMine })');
    expect(card).toContain('void keepMembership(link.memberId, qaAnswer, { quiet: true, stillMine })');
    expect(card).not.toMatch(/keepMembership\(link\.memberId, (answer|qaAnswer)\)/);
  });
  it('R-1208: the gym knows her for the first time = told once, also with quiet; a "not on the list" tells nothing', async () => {
    let told = 0;
    onGymKnowsMember(() => void (told += 1));
    await keepMembership('m-1', NOT_ON_LIST);
    expect(told).toBe(0);
    await keepMembership('m-1', MEMBER, { quiet: true });
    await keepMembership('m-1', MEMBER);
    expect(told).toBe(1);
    // A new join: another member id, nothing kept for it.
    await keepMembership('m-2', MEMBER);
    expect(told).toBe(2);
  });
  it('no card when nothing was asked of the desk, or the new answer is not a membership', async () => {
    expect(deskAddedHer(null, MEMBER)).toBe(false);
    expect(deskAddedHer(NOT_ON_LIST, MEMBER)).toBe(false);
    expect(deskAddedHer(ASKED, NOT_ON_LIST)).toBe(false);
    expect(deskAddedHer(ASKED, MEMBER)).toBe(true);
    await keepMembership('m-1', NOT_ON_LIST);
    expect(shown()).toBeNull();
  });
});

describe('the front read (deskAskFront)', () => {
  it("'in' -> the card shows, once; the new answer is kept (no deskAsk left)", async () => {
    expect(await deskAskFrontOnce(1_000_000)).toBe('in');
    expect(shown()).toBe('Iron Paradise');
    const kept = await readKeptMembership('m-1');
    expect(kept?.answer.ok).toBe(true);
    // A later front reads nothing: the kept answer has no deskAsk now.
    expect(await deskAskFrontOnce(1_000_000 + 2 * DESK_ASK_FRONT_EVERY_MS)).toBe('noAsk');
    expect(h.deskReads).toBe(1);
  });
  it("'waiting' or offline -> nothing; the next front tries again", async () => {
    h.deskRead = 'waiting';
    expect(await deskAskFrontOnce(1_000_000)).toBe('waiting');
    expect(shown()).toBeNull();
    h.deskRead = 'offline';
    expect(await deskAskFrontOnce(1_000_000 + DESK_ASK_FRONT_EVERY_MS)).toBe('waiting');
    expect(shown()).toBeNull();
    expect((await readKeptMembership('m-1'))?.answer).toMatchObject({ deskAsk: { at: 1_766_000_000_000 } });
  });
  it('F475: the gym is slow or fails -> as waiting: nothing changes, no second read, the next front tries again', async () => {
    h.deskRead = 'noAnswer';
    expect(await deskAskFrontOnce(1_000_000)).toBe('waiting');
    expect(shown()).toBeNull();
    expect(h.membershipReads).toBe(0);
    expect(h.letGo).toEqual([]);
    expect((await readKeptMembership('m-1'))?.answer).toMatchObject({ deskAsk: { at: 1_766_000_000_000 } });
    h.deskRead = 'in';
    expect(await deskAskFrontOnce(1_000_000 + DESK_ASK_FRONT_EVERY_MS)).toBe('in');
    expect(shown()).toBe('Iron Paradise');
  });
  it('F475: the gym removed the join -> the phone lets the gym go; no membership read, no card', async () => {
    h.deskRead = 'gone';
    expect(await deskAskFrontOnce(1_000_000)).toBe('gone');
    expect(h.letGo).toEqual(['mk-1']);
    expect(h.link).toBeNull();
    expect(h.membershipReads).toBe(0);
    expect(shown()).toBeNull();
    expect(await deskAskFrontOnce(1_000_000 + 2 * DESK_ASK_FRONT_EVERY_MS)).toBe('noLink');
  });
  it('F475, negative: a late answer of the old gym never removes the new gym', async () => {
    h.deskRead = 'gone';
    h.during = () => {
      h.link = { ...LINK, memberKey: 'mk-2', memberId: 'm-2', gymName: 'Crispy Curves' };
    };
    expect(await deskAskFrontOnce(1_000_000)).toBe('other');
    expect(h.letGo).toEqual([]);
    expect(h.link).toMatchObject({ memberKey: 'mk-2' });
  });
  it('negative: she joined another gym, or left, while the old gym was read: no card, no read, nothing is kept', async () => {
    for (const next of [{ ...LINK, memberKey: 'mk-2', memberId: 'm-2', gymName: 'Crispy Curves' }, null]) {
      resetDeskAskFrontForTests();
      h.link = { ...LINK };
      h.during = () => void (h.link = next);
      expect(await deskAskFrontOnce(1_000_000)).toBe('other');
      expect(shown()).toBeNull();
      expect(h.membershipReads).toBe(0);
      expect((await readKeptMembership('m-1'))?.answer).toMatchObject({ deskAsk: { at: 1_766_000_000_000 } });
    }
  });
  it('negative: she joined another gym while her membership was read: the old answer is not kept', async () => {
    h.deskRead = 'declined';
    h.duringMembership = () => void (h.link = { ...LINK, memberKey: 'mk-2', memberId: 'm-2', gymName: 'Crispy Curves' });
    expect(await deskAskFrontOnce(1_000_000)).toBe('other');
    expect(h.membershipReads).toBe(1);
    expect((await readKeptMembership('m-1'))?.answer).toMatchObject({ deskAsk: { at: 1_766_000_000_000 } });
    expect(shown()).toBeNull();
  });
  it('F475, negative: every other answer keeps the gym', async () => {
    let at = 1_000_000;
    for (const a of ['waiting', 'offline', 'noAnswer', 'declined', 'notSent', 'in'] as const) {
      await keepMembership('m-1', ASKED, { quiet: true });
      h.deskRead = a;
      await deskAskFrontOnce((at += DESK_ASK_FRONT_EVERY_MS));
    }
    expect(h.deskReads).toBe(6);
    expect(h.letGo).toEqual([]);
  });
  it('no deskAsk kept -> no read', async () => {
    await keepMembership('m-1', NOT_ON_LIST, { quiet: true });
    expect(await deskAskFrontOnce(1_000_000)).toBe('noAsk');
    expect(h.deskReads).toBe(0);
  });
  it('two fronts within a minute -> one read', async () => {
    h.deskRead = 'waiting';
    await deskAskFrontOnce(1_000_000);
    expect(await deskAskFrontOnce(1_000_000 + DESK_ASK_FRONT_EVERY_MS - 1)).toBe('tooSoon');
    expect(h.deskReads).toBe(1);
  });
  it('is started from app/_layout.tsx when the app is ready', () => {
    expect(read('app/_layout.tsx')).toMatch(/if \(!\(ready && status === 'ready'\) \|\| useOnboarding\.getState\(\)\.demo\) return;[\s\S]{0,200}import\('@\/shop\/deskAskFront'\)/);
  });
});

describe('F477: the saved join of a member who is in (task 6.6)', () => {
  const held = (o: { joined: boolean; code?: string }) =>
    ({ v: 1, code: o.code ?? 'ABC123', gymName: 'Iron Paradise', first: 'Asha', last: 'K', choice: { trainers: true, machines: true, messages: true }, joined: o.joined, at: Date.now() }) as const;
  const saved = (o: { joined: boolean; code?: string }): void => void h.mem.set(GYM_HELD_KEY, JSON.stringify(held(o)));
  beforeEach(() => {
    h.mem.delete(GYM_HELD_KEY);
    useGymFirst.setState({ held: null });
  });
  it('the desk added her: the record of her finished join goes, so the next scan is a check-in', async () => {
    await keepMembership(LINK.memberId, ASKED, { quiet: true });
    saved({ joined: true });
    h.deskRead = 'in';
    expect(await deskAskFrontOnce(1_000_000)).toBe('in');
    expect(h.mem.has(GYM_HELD_KEY)).toBe(false);
  });
  it('SAFETY: still waiting, no internet, a slow gym: the record stays', async () => {
    await keepMembership(LINK.memberId, ASKED, { quiet: true });
    saved({ joined: true });
    let now = 1_000_000;
    for (const r of ['waiting', 'offline', 'noAnswer'] as const) {
      h.deskRead = r;
      now += DESK_ASK_FRONT_EVERY_MS;
      expect(await deskAskFrontOnce(now)).toBe('waiting');
      expect(await readSavedHeld('abc123')).toMatchObject({ code: 'ABC123', joined: true });
    }
  });
  it('the kept answer is older than her request (the app was closed on the card): the front asks and shows the card', async () => {
    await keepMembership(LINK.memberId, NOT_ON_LIST, { quiet: true });
    saved({ joined: true });
    h.deskRead = 'offline';
    expect(await deskAskFrontOnce(1_000_000)).toBe('waiting');
    expect(h.mem.has(GYM_HELD_KEY)).toBe(true);
    h.deskRead = 'in';
    expect(await deskAskFrontOnce(1_000_000 + DESK_ASK_FRONT_EVERY_MS)).toBe('in');
    expect(shown()).toBe('Iron Paradise');
    expect(h.mem.has(GYM_HELD_KEY)).toBe(false);
  });
  it('a tapped note showed her card already: no read, and the record goes; a card on the screen asks for itself', async () => {
    await keepMembership(LINK.memberId, MEMBER, { quiet: true });
    saved({ joined: true });
    useGymFirst.setState({ held: held({ joined: true }) });
    expect(await deskAskFrontOnce(1_000_000)).toBe('noAsk');
    expect(h.mem.has(GYM_HELD_KEY)).toBe(true);
    useGymFirst.setState({ held: null });
    showVerifiedNote('Iron Paradise');
    expect(await deskAskFrontOnce(2_000_000)).toBe('noAsk');
    expect(h.deskReads).toBe(0);
    expect(h.mem.has(GYM_HELD_KEY)).toBe(false);
  });
  it('SAFETY: a join that is not made yet, one on the screen, and the join of another gym stay', async () => {
    saved({ joined: false });
    await forgetJoinedHeld('ABC123');
    expect(h.mem.has(GYM_HELD_KEY)).toBe(true);
    saved({ joined: true, code: 'OTHER1' });
    await forgetJoinedHeld('ABC123');
    expect(h.mem.has(GYM_HELD_KEY)).toBe(true);
    expect(await readSavedHeld('ABC123')).toBeNull();
    saved({ joined: true });
    useGymFirst.setState({ held: held({ joined: true }) });
    await forgetJoinedHeld('ABC123');
    expect(h.mem.has(GYM_HELD_KEY)).toBe(true);
  });
  it('a page read that she is in: the kept "your request waits" becomes the new answer; with no signal it stays', async () => {
    await keepMembership(LINK.memberId, ASKED, { quiet: true });
    h.membership = null;
    await noteInGym(LINK);
    expect((await readKeptMembership(LINK.memberId))?.answer.ok).toBe(false);
    h.membership = MEMBER;
    await noteInGym(LINK);
    expect((await readKeptMembership(LINK.memberId))?.answer.ok).toBe(true);
    // No second card, and nothing more to read.
    expect(useVerifiedNote.getState().gymName).toBeNull();
    const reads = h.membershipReads;
    await noteInGym(LINK);
    expect(h.membershipReads).toBe(reads);
  });
});

describe('F475: Back on the "no longer joined" card', () => {
  const on = (comeBack: Parameters<typeof backStepOf>[0]['comeBack'], joiningAgain = false, step: Parameters<typeof backStepOf>[0]['step'] = 'notOnList') =>
    backPressAction({ where: 'joinW', step: backStepOf({ step, comeBack, joiningAgain }) });
  it('Back is "Skip for now", never the number step', () => {
    expect(on('gone')).toBe('skip');
  });
  it('Back waits while "Join again" is at work', () => {
    expect(on('gone', true)).toBe('wait');
  });
  it('still works: every other card as before', () => {
    expect(on('sent')).toBe('continue');
    for (const c of [null, 'asked', 'deskWait', 'declined', 'offline', 'noAnswer', 'gaveUp', 'verifyAgain'] as const) expect(on(c)).toBe('form');
    expect(on(null, false, 'form')).toBe('later');
    expect(on(null, false, 'waiting')).toBe('startAgain');
    expect(on(null, false, 'checking')).toBe('wait');
  });
});

describe('F475: the verify page when the phone has no gym any more', () => {
  const page = { hasLink: false, joiningAgain: false, leaving: false, step: 'notOnList' as const, hasJoined: true };
  it('another reader let the gym go while her card was open: the card says so', () => {
    expect(verifyPageMoves(page)).toBe('sayGone');
  });
  it('"Join again" and "Skip for now" go their own way: the page never moves her to the Gym tab', () => {
    expect(verifyPageMoves({ ...page, joiningAgain: true })).toBe('stay');
    expect(verifyPageMoves({ ...page, leaving: true })).toBe('stay');
    expect(verifyPageMoves({ ...page, leaving: true, step: 'form', hasJoined: false })).toBe('stay');
  });
  it('still works: no gym and no card -> the Gym tab; with a gym the page stays', () => {
    expect(verifyPageMoves({ ...page, step: 'form' })).toBe('gymTab');
    expect(verifyPageMoves({ ...page, hasJoined: false })).toBe('gymTab');
    expect(verifyPageMoves({ ...page, hasLink: true })).toBe('stay');
  });
  it('the page keeps the gym name of the card, so it is never empty', () => {
    expect(verifyPageGym({ linkGym: 'Iron Paradise', joinedGym: 'Old', step: 'form' })).toBe('Iron Paradise');
    expect(verifyPageGym({ linkGym: null, joinedGym: 'Iron Paradise', step: 'notOnList' })).toBe('Iron Paradise');
    expect(verifyPageGym({ linkGym: null, joinedGym: 'Iron Paradise', step: 'form' })).toBeNull();
    expect(verifyPageGym({ linkGym: null, joinedGym: null, step: 'notOnList' })).toBeNull();
  });
});

describe('F475: the pages draw it (source: no screen renderer in these tests)', () => {
  it('the card: title, line, "Join again" (waits while it is at work), "Skip for now"', () => {
    const v = read('shop/VerifyMembership.tsx');
    const gone = part(v, "if (show.view === 'gone') {", "if (show.view === '");
    expect(gone).toContain('testID="verify-membership-gone"');
    expect(gone).toContain('{COME_BACK_WORDS.goneTitle(gymName)}');
    expect(gone).toContain('show.lines.map(');
    expect(gone).toMatch(/<PrimaryButton label=\{COME_BACK_WORDS\.joinAgain\} loading=\{joiningAgain\} onPress=\{onJoinAgain\} testID="verify-membership-join-again" \/>/);
    expect(gone).toMatch(/<NamedGhost label=\{FRONT_DESK_WORDS\.skip\} disabled=\{joiningAgain\} onPress=\{onLater\} testID="verify-membership-skip" \/>/);
    // Negative: no way to pay, no second request on it.
    expect(gone).not.toMatch(/becomeButtons|askDesk|deskButton|readComeBack/);
    expect(v).toContain('void (onJoinAgain ? onJoinAgain() : joinAgain())');
  });
  it('a sent request never looks lost: the card knows that an adult asked the desk', () => {
    expect(read('shop/VerifyMembership.tsx')).toContain('asked: requestSent && !under18,');
  });
  it('the verify page: "Join again" opens the join page; "Skip for now" and Back let the gym go first', () => {
    const g = read('app/verify-gym.tsx');
    expect(g).toContain('onJoinAgain={rejoin}');
    expect(part(g, 'const rejoin = ', '\n  };')).toMatch(/const code = await joinAgain\(\);\s*if \(code\) router\.replace\(`\/j\/\$\{code\}` as never\);\s*\} finally \{/);
    const leave = part(g, 'const leave = ', '\n  };');
    expect(leave.indexOf('letGoIfGone();')).toBeGreaterThan(0);
    expect(leave.indexOf('letGoIfGone();')).toBeLessThan(leave.indexOf('restartVerify();'));
    // "Skip for now" on that card opens the Workout tab, also after a check-in poster or from the Gym tab.
    expect(leave).toMatch(/const gone = letGoIfGone\(\);[\s\S]*const next = gone \? '\/workout' : link \?/);
    expect(g).toContain('verifyPageMoves({');
    expect(g).toContain('verifyPageGym({');
    // Android's Back key on that card runs the same way as the arrow.
    expect(part(g, "addEventListener('hardwareBackPress'", 'return () => sub.remove();')).toMatch(/at === 'joining' \|\| at === 'gone'\) \{\s*backHere\.current\(\);\s*return true;/);
  });
  it('the join page: every way out lets the gym go first; Back waits while "Join again" is at work', () => {
    const i = read('shop/InviteScreen.tsx');
    const toGym = part(i, 'const toGym = ', '\n  };');
    expect(toGym).toMatch(/const gone = letGoIfGone\(\);\s*clearJoined\(\);/);
    // "Skip for now" on that card opens the Workout tab, before the Gym tab and the check-in are looked at.
    expect(toGym).toContain("if (gone) return router.replace('/workout');");
    expect(toGym.indexOf('if (gone)')).toBeLessThan(toGym.indexOf('if (fromDoor)'));
    expect(part(i, 'const mine = s.host', '[code]')).toMatch(/if \(mine && !redrawn\) letGoIfGone\(\);\s*if \(mine && listCardLeft/);
    expect(part(i, 'const onBackPress = ', '\n  };')).toContain('if (useGymFirst.getState().joiningAgain) return;');
    expect(i).toContain("step === 'found' || joiningAgain);");
  });
  it('the welcome: "Skip for now" lets the gym go, and the profile keeps no gym name', () => {
    const w = read('onboarding/components/WelcomeScreen.tsx');
    expect(part(w, 'const verifyLater = ', '\n  };')).toContain("if (letGoIfGone()) return void finishOnGymTab(first, '');");
    expect(part(w, 'const joinLater = ', '\n  };')).toContain("if (h?.joined) return void finishOnGymTab(first, letGoIfGone() ? '' : h.gymName);");
    expect(part(w, 'const onStart = ', '\n  };')).toMatch(/letGoIfGone\(\);\s*clearJoined\(\);/);
    expect(w).toContain('backStepOf({ step: joinStep, comeBack: useGymFirst.getState().comeBack, joiningAgain: useGymFirst.getState().joiningAgain })');
  });
  it('the Gym tab card: a removed join on a read, on "Refresh" and on the ask lets the gym go', () => {
    const c = read('shop/MembershipCard.tsx');
    expect(c).toMatch(/r\.error\.kind === 'BAD_KEY'\) \{[\s\S]{0,400}gymLetGo\(link\.memberKey\);/);
    expect(part(c, 'const deskTryAgain = ', '\n  };')).toContain('if (step.gone) return gymLetGo(link.memberKey);');
    expect(part(c, 'const askTheDesk = ', '\n  };')).toContain('if (step.gone) return gymLetGo(link.memberKey);');
  });
});
