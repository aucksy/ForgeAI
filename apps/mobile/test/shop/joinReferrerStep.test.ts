/**
 * join-one-journey A2 (F483, his Oppo test of 23 Dec 2026): the app counted a failed, empty or slow answer of Play as
 * "read", so the gym of the QR was lost for good. Now only a real answer is read; every other one is asked again, now
 * and at each start for 7 days. The step table and the place table of design.md A2, one case for each row.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import * as m from '@/shop/installReferrer';
import type { ReferrerAnswer, ReferrerDeps, ReferrerPlaceInput } from '@/shop/installReferrer';

const H = 3_600_000;
const D = 24 * H;
const NOW = 1_766_400_000_000;
const INSTALL = NOW - 10 * 60_000;
const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

function answer(over: Partial<ReferrerAnswer> = {}): ReferrerAnswer {
  return {
    answer: 'ok',
    referrer: 'utm_source=poster&gym=rams01',
    installBeginMs: INSTALL,
    clickMs: INSTALL - 60_000,
    installBeginServerMs: null,
    clickServerMs: null,
    firstInstallMs: INSTALL,
    ...over,
  };
}
const failed = (kind: ReferrerAnswer['answer']): ReferrerAnswer =>
  answer({ answer: kind, referrer: null, installBeginMs: null, clickMs: null });

/** A phone whose Play gives these answers in order (the last one again and again), each after `afterMs`. */
function phone(answers: ReferrerAnswer[], o: { afterMs?: number; saves?: boolean; mark?: number; waiting?: string } = {}) {
  const store = new Map<string, string>();
  if (o.mark != null) store.set(m.REFERRER_DONE_KEY, String(o.mark));
  const kept: [string, string][] = [];
  const waits: number[] = [];
  let asked = 0;
  const next = async (): Promise<ReferrerAnswer> => {
    const a = answers[Math.min(asked, answers.length - 1)];
    asked += 1;
    if (o.afterMs) await new Promise((r) => setTimeout(r, o.afterMs));
    return a;
  };
  const d: ReferrerDeps = {
    platform: 'android',
    read: null,
    readAnswer: next,
    // What the old phone side gave for the same answer (null = every failure), so these cases are red on the old code.
    readDetails: async () => {
      const a = await next();
      return a.answer === 'ok' ? a : null;
    },
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => void store.set(k, v),
    now: () => NOW,
    waiting: () => o.waiting ?? null,
    keep: async (code, tap) => {
      kept.push([code, tap]);
      return o.saves !== false;
    },
    wait: async (ms) => void waits.push(ms),
  };
  return { d, store, kept, waits, asked: () => asked };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('F483 keepGymCodeFromPlay: only a real answer is marked as read', () => {
  it.each(['error', 'unavailable', 'timeout'] as const)('%s is not marked, and it is asked again after 1, 3 and 8 s', async (kind) => {
    const p = phone([failed(kind)]);
    expect(await m.keepGymCodeFromPlay(p.d)).toBe('later');
    expect([...p.store.keys()]).toEqual([]);
    expect(p.kept).toEqual([]);
    expect(p.waits).toEqual([1000, 3000, 8000]);
    expect(p.asked()).toBe(4);
  });
  it('unsupported is not marked and not asked again in this run', async () => {
    const p = phone([failed('unsupported')]);
    expect(await m.keepGymCodeFromPlay(p.d)).toBe('later');
    expect([...p.store.keys()]).toEqual([]);
    expect(p.asked()).toBe(1);
  });
  it.each([null, '', '   '])('an empty answer (%j) is not marked', async (referrer) => {
    const p = phone([answer({ referrer })]);
    expect(await m.keepGymCodeFromPlay(p.d)).toBe('later');
    expect([...p.store.keys()]).toEqual([]);
  });
  it('fails two times, then answers: the gym is kept and marked', async () => {
    const p = phone([failed('unavailable'), failed('error'), answer()]);
    expect(await m.keepGymCodeFromPlay(p.d)).toBe('RAMS01');
    expect(p.kept).toEqual([['RAMS01', 'fresh']]);
    expect(p.store.get('forgeai-play-referrer-done')).toBe(String(NOW));
  });
  it('his case: an answer after 6 s is kept', async () => {
    vi.useFakeTimers();
    const p = phone([answer()], { afterMs: 6000 });
    const got = m.keepGymCodeFromPlay(p.d);
    await vi.advanceTimersByTimeAsync(6500);
    expect(await got).toBe('RAMS01');
    expect(p.kept).toEqual([['RAMS01', 'fresh']]);
  });
  it('no tap time on a new install is kept, as unknown', async () => {
    const p = phone([answer({ clickMs: null })]);
    expect(await m.keepGymCodeFromPlay(p.d)).toBe('RAMS01');
    expect(p.kept).toEqual([['RAMS01', 'unknown']]);
  });
  it('a refused save is not marked, so the next start asks again', async () => {
    const p = phone([answer()], { saves: false });
    expect(await m.keepGymCodeFromPlay(p.d)).toBe('later');
    expect([...p.store.keys()]).toEqual([]);
  });
  it('F358: an old tap is read once and never kept', async () => {
    const p = phone([answer({ clickMs: INSTALL - 8 * D })]);
    expect(await m.keepGymCodeFromPlay(p.d)).toBeNull();
    expect(p.kept).toEqual([]);
    expect(p.store.has(m.REFERRER_DONE_KEY)).toBe(true);
  });
  it('a mark of this install: nothing is kept; a mark from a phone backup: asked again', async () => {
    const same = phone([answer()], { mark: INSTALL + 1 });
    expect(await m.keepGymCodeFromPlay(same.d)).toBeNull();
    expect(same.kept).toEqual([]);
    const old = phone([failed('timeout'), answer()], { mark: INSTALL - 30 * D });
    expect(await m.keepGymCodeFromPlay(old.d)).toBe('RAMS01');
  });
  it('she joined, left or erased while Play was asked: its late answer brings no gym', async () => {
    const p = phone([failed('error'), answer()]);
    // closeReferrer writes the mark during the first wait.
    p.d.wait = async () => void p.store.set(m.REFERRER_DONE_KEY, String(NOW));
    expect(await m.keepGymCodeFromPlay(p.d)).toBeNull();
    expect(p.kept).toEqual([]);
  });
  it('the old phone side (no new call): no answer there counts as "asked again"', async () => {
    const p = phone([failed('error')]);
    p.d.readAnswer = null;
    expect(await m.keepGymCodeFromPlay(p.d)).toBe('later');
    expect([...p.store.keys()]).toEqual([]);
  });
});

describe('the read mark of 0.86', () => {
  const withOld = async (markAt: number): Promise<unknown[]> => {
    const p = phone([answer()]);
    p.store.set(m.REFERRER_READ_KEY, String(markAt));
    const seen: unknown[] = [];
    p.d.keep = async (_code, _tap, oldMark) => {
      seen.push(oldMark);
      return true;
    };
    expect(await m.keepGymCodeFromPlay(p.d)).toBe('RAMS01');
    return seen;
  };
  it('written on this install: Play is asked one more time, and the old mark counts', async () => {
    expect(await withOld(INSTALL + 1)).toEqual([true]);
  });
  it('an old mark from before this install (phone backup): it does not count', async () => {
    expect(await withOld(INSTALL - 30 * D)).toEqual([false]);
  });
  it('no old mark: false', async () => {
    const p = phone([answer()]);
    const seen: unknown[] = [];
    p.d.keep = async (_code, _tap, oldMark) => {
      seen.push(oldMark);
      return true;
    };
    await m.keepGymCodeFromPlay(p.d);
    expect(seen).toEqual([false]);
  });
});

describe('referrerStep: the table of design A2, first match wins', () => {
  const step = (over: Partial<ReferrerAnswer>) => m.referrerStep(answer(over), NOW);
  const none = { kind: 'done', code: null, tap: null };
  it('installed more than 7 days ago: done, no code (also when Play fails)', () => {
    expect(step({ installBeginMs: NOW - 8 * D })).toEqual(none);
    expect(step({ answer: 'error', referrer: null, installBeginMs: null, firstInstallMs: NOW - 8 * D })).toEqual(none);
  });
  it.each(['unavailable', 'unsupported', 'timeout', 'error'] as const)('%s: later', (kind) => {
    expect(m.referrerStep(failed(kind), NOW)).toEqual({ kind: 'later' });
  });
  it('ok with no text: later', () => {
    expect(step({ referrer: null })).toEqual({ kind: 'later' });
    expect(step({ referrer: '  ' })).toEqual({ kind: 'later' });
  });
  it('ok, no gym code in the text: done', () => {
    expect(step({ referrer: 'utm_source=google-play&utm_medium=organic' })).toEqual(none);
  });
  it('ok, an old tap: done, no code', () => {
    expect(step({ clickMs: INSTALL - 8 * D })).toEqual(none);
    expect(step({ clickMs: INSTALL + H })).toEqual(none);
  });
  it('ok, the install time is not known: done, no code', () => {
    expect(step({ installBeginMs: null, firstInstallMs: null })).toEqual(none);
  });
  it('ok, a fresh or an unknown tap: done, with the code', () => {
    expect(step({})).toEqual({ kind: 'done', code: 'RAMS01', tap: 'fresh' });
    expect(step({ clickMs: null })).toEqual({ kind: 'done', code: 'RAMS01', tap: 'unknown' });
    // Play gives no install time: the phone's own first-install time stands in.
    expect(step({ installBeginMs: null })).toEqual({ kind: 'done', code: 'RAMS01', tap: 'fresh' });
  });
  it("referrerTap: Google's clock decides when both of its times are known", () => {
    expect(m.referrerTap(answer({ clickMs: INSTALL - 40 * D, installBeginServerMs: NOW, clickServerMs: NOW - H }))).toBe('fresh');
    expect(m.referrerTap(answer({ installBeginServerMs: NOW, clickServerMs: NOW - 20 * D }))).toBe('old');
  });
});

describe('referrerPlace: what happens with the code, first match wins', () => {
  const at = (over: Partial<ReferrerPlaceInput>) =>
    m.referrerPlace({ codeWaiting: false, joinBusy: false, setUp: true, oldMark: false, tap: 'fresh', code: 'RAMS01', linkedGymCode: null, ...over });
  it('another link already waits: that link wins', () => {
    expect(at({ codeWaiting: true, joinBusy: true })).toBe('linkWins');
  });
  it('a join waits for WhatsApp: only the Gym tab card, no second join screen', () => {
    expect(at({ joinBusy: true })).toBe('gymTab');
    expect(at({ joinBusy: true, setUp: false })).toBe('gymTab');
  });
  it('the old mark, no gym: card only (that person may have said no before)', () => {
    expect(at({ oldMark: true })).toBe('gymTab');
  });
  it('set up, no gym, the tap time is not known: card only', () => {
    expect(at({ tap: 'unknown' })).toBe('gymTab');
  });
  it('the welcome, fresh or unknown, with or without the old mark: the join of that gym', () => {
    expect(at({ setUp: false })).toBe('welcome');
    expect(at({ setUp: false, tap: 'unknown', oldMark: true })).toBe('welcome');
  });
  it('set up, no gym, a fresh tap: the join opens', () => {
    expect(at({})).toBe('open');
  });
  it('set up, in this gym: nothing; in another gym: the switch screen only for a fresh tap', () => {
    expect(at({ linkedGymCode: 'rams01' })).toBe('nothing');
    expect(at({ linkedGymCode: 'OTHER1' })).toBe('switch');
    expect(at({ linkedGymCode: 'OTHER1', tap: 'unknown' })).toBe('nothing');
  });
  it('the old mark, in another gym: nothing', () => {
    expect(at({ linkedGymCode: 'OTHER1', oldMark: true })).toBe('nothing');
  });
  it('the pages of a join', () => {
    for (const p of ['/j/RAMS01', '/c/RAMS01', '/find-gym', '/verify-gym', '/scan']) expect(m.isJoinPage(p)).toBe(true);
    for (const p of ['/', '/workout', '/shop', '/journal', '/settings', '/scanner-help']) expect(m.isJoinPage(p)).toBe(false);
  });
});

describe('one opener: a Play code opens one time, never over a workout', () => {
  const layout = src('app/_layout.tsx');
  const opener = layout.slice(layout.indexOf('function openWaitingInvite('), layout.indexOf('let playAskedLate'));
  it('the 600 ms step and Play use the same opener: one screen', () => {
    // Whoever comes second finds no code: the opener TAKES the waiting code.
    expect(opener).toContain('const code = takePendingInvite();');
    // The second place only turns a late Play code into the card on the Gym tab.
    expect(layout.match(/takePendingInvite\(\)/g)?.length).toBe(2);
    expect(layout.match(/router\.push\(`\/j\/\$\{code\}`\)/g)?.length).toBe(1);
    expect(layout).toContain('const code = openWaitingInvite();');
    expect(layout).toContain('setTimeout(openPlayInvite, 1000);');
    expect(layout).not.toContain('setTimeout(openWaitingInvite');
  });
  it('she said "Verify later" (a gym waits on the Gym tab): a late answer opens nothing', () => {
    const keep = layout.slice(layout.indexOf('async function keepPlayCode('), layout.indexOf('async function qaPlayStandIn('));
    expect(keep).toMatch(/case 'open':[\s\S]*?if \(await readPendingGym\(false\)\) return true;[\s\S]*?case 'switch':/);
  });
  it('a join that opened meanwhile: the late code is only the card', () => {
    const late = layout.slice(layout.indexOf('function openPlayInvite('), layout.indexOf('async function keepPlayCode('));
    expect(late).toMatch(/isJoinPage\(pathNow\)[\s\S]*?playCodeToGymTab\(code\)/);
  });
  it('no account and the old mark: nothing opens, no mark, asked again at the next start', () => {
    const toTab = layout.slice(layout.indexOf('async function playCodeToGymTab('), layout.indexOf('async function keepPlayCode('));
    expect(toTab).toContain('if (!(await getStoredAccount())) return false;');
    expect(toTab).not.toContain('setPendingInvite(');
  });
  it('a restored workout: the Play code waits and opens when the workout ends', () => {
    expect(opener).toMatch(/if \(pendingInviteFrom\(\) === 'play' && workoutOpen\(\)\) \{\s*playInviteWaits = true;\s*return null;/);
    expect(layout).toMatch(/if \(playInviteWaits && !workoutOpen\(\)\)/);
  });
  it('the welcome keeps the setup questions: a late code never opens over them', () => {
    expect(src('onboarding/components/WelcomeScreen.tsx')).toContain('if (playCode && !started && !gym.code && !joined) gym.keep(playCode, null, null);');
  });
});

describe('closeReferrer: an old Play answer never brings a gym back', () => {
  it('exactly 3 callers: every join, Leave gym, the erase in Settings; never forgetGymFirst', () => {
    const actions = src('shop/gymActions.ts');
    const join = actions.slice(actions.indexOf('export async function joinGym('), actions.indexOf('/** What a typed code is'));
    expect(join.indexOf('void closeReferrer();')).toBeGreaterThan(join.indexOf('useGymShop.getState().setLink(r.data);'));
    const leave = actions.slice(actions.indexOf('export async function leaveGym('));
    expect(leave).toContain('void closeReferrer();');
    expect(actions.match(/closeReferrer\(\)/g)?.length).toBe(2);
    // Before the welcome shows: the welcome asks Play at once, so the mark must be there first.
    const card = src('components/settings/DataCard.tsx');
    const before = card.slice(card.indexOf('const beforeWelcome = async'), card.indexOf('phoneTouched = true;'));
    expect(before).toContain('await closeReferrer();');
    expect(src('onboarding/gymFirstApi.ts')).not.toContain('closeReferrer(');
    expect(src('onboarding/eraseDevice.ts')).not.toContain('closeReferrer(');
  });
  it('the erase on the sign-in screen keeps the waiting links', () => {
    expect(src('onboarding/components/EraseForAnother.tsx')).toContain('await keepLinksOver(() => useOnboarding.getState().erase({ lastTry: true }));');
  });
});

describe('the QA stand-in for Play (QA builds only)', () => {
  const link = (q: string): string => `mettleup://qa-referrer?gym=QAGYM1&clickAgoH=1&installAgoH=0${q}`;
  it('answer, tap and fails', () => {
    expect(m.qaReferrerFromUrl(link(''), NOW, true)).toMatchObject({ answer: 'ok', referrer: 'gym=QAGYM1' });
    expect(m.qaReferrerFromUrl(link('&answer=timeout'), NOW, true)).toMatchObject({ answer: 'timeout', referrer: null, firstInstallMs: NOW });
    expect(m.qaReferrerFromUrl(link('&answer=blank'), NOW, true)).toMatchObject({ answer: 'ok', referrer: null });
    expect(m.qaReferrerFromUrl(link('&tap=unknown'), NOW, true)?.clickMs).toBeNull();
    // fails=2: the first 2 asks give the answer (an error when none is named), then ok.
    expect(m.qaReferrerFromUrl(link('&fails=2'), NOW, true, 0)?.answer).toBe('error');
    expect(m.qaReferrerFromUrl(link('&fails=2&answer=unavailable'), NOW, true, 1)?.answer).toBe('unavailable');
    expect(m.qaReferrerFromUrl(link('&fails=2&answer=unavailable'), NOW, true, 2)).toMatchObject({ answer: 'ok', referrer: 'gym=QAGYM1' });
  });
  it('hold keeps it for the next starts; hold=0 lets it go', () => {
    expect(m.qaReferrerHold(link('&hold=1'), true)).toBe('keep');
    expect(m.qaReferrerHold(link('&hold=0'), true)).toBe('drop');
    expect(m.qaReferrerHold(link(''), true)).toBeNull();
  });
  it('a store build ignores each of them', () => {
    for (const q of ['', '&answer=ok', '&answer=error', '&answer=blank', '&tap=unknown', '&fails=2', '&hold=1', '&hold=0']) {
      expect(m.qaReferrerFromUrl(link(q), NOW, false)).toBeNull();
      expect(m.qaReferrerHold(link(q), false)).toBeNull();
    }
  });
});
