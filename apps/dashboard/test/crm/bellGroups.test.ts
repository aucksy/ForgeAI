/**
 * R-561 (owner, 15 Nov 2026): the bell panel in three groups (Your gym, From MettleUp, What's new) with counts, payment
 * notices with their own tone, the bell's count of new gym alerts, the top bar's one Refresh for the whole panel, and
 * the Hinglish of every word these draw through t().
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import {
  BELL_GROUPS,
  BELL_SEEN_KEY,
  BELL_SEEN_PREFIX,
  FIRST_LOOK_MS,
  PAY_WORDS,
  bellGroups,
  paymentTone,
  readBellSeen,
  saveBellSeen,
  unseenAlerts,
} from '../../src/crm/logic/bellGroups';
import * as BG from '../../src/crm/logic/bellGroups';
import { GYM_ALERT_KINDS } from '../../src/crm/logic/gymAlerts';
import { FRESH_WORDS } from '../../src/crm/logic/freshness';
import { onPanelRefresh, panelFreshAt, panelRefreshParts, runPanelRefresh, shortAge } from '../../src/crm/logic/panelRefresh';
import { PUSH_WORDS } from '../../src/crm/logic/webPush';

describe('payment notices', () => {
  it('a member who paid online is green (paid), by its kind', () => {
    expect(paymentTone({ kind: 'paid_online', line: 'Asha paid online for 3 months. See it on Money.' })).toBe('paid');
  });

  it('R-1007: the colour comes from the kind only; words never guess it (plan: "the regex guess on the words goes")', () => {
    expect(paymentTone({ kind: 'member_question', line: 'Ravi’s payment failed. Ask him to try again.' })).toBeNull();
    expect(paymentTone({ kind: 'paid_online', line: 'The payment did not go through for Ravi.' })).toBe('paid');
    expect(paymentTone({ kind: 'plan_request', line: 'Ravi’s fee is due since Monday and is overdue.' })).toBeNull();
    expect(paymentTone({ kind: 'member_feedback', line: 'Sunil said they paid by UPI. Check your bank.' })).toBeNull();
  });

  it('everything else is not about money', () => {
    expect(paymentTone({ kind: 'plan_paid' })).toBe('paid');
    expect(paymentTone({ kind: 'plan_payment_refused' })).toBe('problem');
    expect(paymentTone({ kind: 'member_question', line: 'Asha asked a workout question.' })).toBeNull();
    expect(paymentTone({ kind: 'member_joined', line: 'Ravi joined your gym.' })).toBeNull();
    expect(paymentTone({ kind: 'shop_order', line: 'Asha ordered a shaker from the shop.' })).toBeNull();
  });
});

describe('the bell groups', () => {
  it('in the owner’s order: Your gym, From MettleUp, What’s new', () => {
    expect(BELL_GROUPS.map((g) => g.title)).toEqual(['Your gym', 'From MettleUp', "What's new"]);
  });

  it('show their counts and leave an empty group out', () => {
    expect(bellGroups({ gym: 3, mettleup: 0, news: 2 })).toEqual([
      { id: 'gym', title: 'Your gym', count: 3 },
      { id: 'news', title: "What's new", count: 2 },
    ]);
    expect(bellGroups({ gym: 0, mettleup: 0, news: 0 })).toEqual([]);
  });
});

describe('which gym alerts are new to the bell', () => {
  const now = Date.UTC(2026, 10, 15, 6, 0);
  const list = [{ at: now - 60_000 }, { at: now - 2 * FIRST_LOOK_MS }];

  it('before any look: the last day; after a look: only the newer ones', () => {
    expect(unseenAlerts(list, null, now)).toEqual([list[0]]);
    expect(unseenAlerts(list, now - 30_000, now)).toEqual([]);
  });

  it('keeps the time it saw, and a browser that keeps nothing is quiet', () => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    expect(readBellSeen(store, 'g1')).toBeNull();
    saveBellSeen(store, 'g1', now);
    expect(readBellSeen(store, 'g1')).toBe(now);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(readBellSeen(broken, 'g1')).toBeNull();
    expect(() => saveBellSeen(broken, 'g1', now)).not.toThrow();
    expect(readBellSeen(null, 'g1')).toBeNull();
    warn.mockRestore();
  });

  it('each branch keeps its own seen time (fresh-eyes review, 15 Nov 2026)', () => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    saveBellSeen(store, 'branch-a', now);
    expect(readBellSeen(store, 'branch-a')).toBe(now);
    // Opening branch A's bell does not mark branch B's alerts as seen.
    expect(readBellSeen(store, 'branch-b')).toBeNull();
    expect(unseenAlerts(list, readBellSeen(store, 'branch-b'), now)).toEqual([list[0]]);
    saveBellSeen(store, 'branch-b', now - 30_000);
    expect(readBellSeen(store, 'branch-a')).toBe(now);
    expect(readBellSeen(store, 'branch-b')).toBe(now - 30_000);
  });

  it('the old shared time is copied once to each gym that has none, so nothing old shows as new', () => {
    const kept = new Map<string, string>([[BELL_SEEN_KEY, String(now - 5_000)]]);
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    expect(readBellSeen(store, 'g1')).toBe(now - 5_000);
    expect(kept.get(BELL_SEEN_PREFIX + 'g1')).toBe(String(now - 5_000));
    // After that the gym's own time wins, whatever the old one says.
    saveBellSeen(store, 'g1', now);
    kept.set(BELL_SEEN_KEY, String(now - 99_000));
    expect(readBellSeen(store, 'g1')).toBe(now);
    // Another branch that never had its own time also starts from the old one.
    expect(readBellSeen(store, 'g2')).toBe(now - 99_000);
  });
});

describe('one Refresh for the whole panel', () => {
  it('asks every part on the page, and leaves out a part that closed', async () => {
    const before = panelRefreshParts();
    const a = vi.fn(async () => true);
    const b = vi.fn(() => undefined);
    const offA = onPanelRefresh(a);
    const offB = onPanelRefresh(b);
    expect(panelRefreshParts()).toBe(before + 2);
    await expect(runPanelRefresh()).resolves.toBe(true);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    offB();
    await runPanelRefresh();
    expect(b).toHaveBeenCalledTimes(1);
    offA();
    expect(panelRefreshParts()).toBe(before);
  });

  it('says it failed when one part failed or threw, and still asks the others', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ok = vi.fn(async () => true);
    const offs = [onPanelRefresh(ok), onPanelRefresh(async () => false)];
    await expect(runPanelRefresh()).resolves.toBe(false);
    offs.push(
      onPanelRefresh(async () => {
        throw new Error('offline');
      }),
    );
    await expect(runPanelRefresh()).resolves.toBe(false);
    expect(ok).toHaveBeenCalledTimes(2);
    for (const off of offs) off();
    warn.mockRestore();
  });

  it('shows the older of the two timed reads', () => {
    expect(panelFreshAt(null, null)).toBeNull();
    expect(panelFreshAt(100, null)).toBe(100);
    expect(panelFreshAt(null, 200)).toBe(200);
    expect(panelFreshAt(300, 200)).toBe(200);
  });

  it('a short age for the phone’s top bar', () => {
    expect(shortAge(3_000)).toEqual({ key: 'now' });
    expect(shortAge(25_000)).toEqual({ key: '{n} s', vars: { n: 20 } });
    expect(shortAge(3 * 60_000 + 5_000)).toEqual({ key: '{n} min', vars: { n: 3 } });
    expect(shortAge(2 * 60 * 60_000)).toEqual({ key: '1 h+' });
  });
});

describe('Hinglish', () => {
  it('every word the bell and the top bar draw through t() has its Hinglish', () => {
    const drawn = [
      ...BELL_GROUPS.map((g) => g.title),
      ...Object.values(PAY_WORDS),
      ...Object.values(FRESH_WORDS),
      'now',
      '{n} s',
      '{n} min',
      '1 h+',
      'Notifications',
      PUSH_WORDS.bellTitle,
      PUSH_WORDS.bellText,
      PUSH_WORDS.bellLater,
      PUSH_WORDS.bellClose,
      PUSH_WORDS.offerYes,
      PUSH_WORDS.on,
      PUSH_WORDS.failed,
      PUSH_WORDS.blocked,
      PUSH_WORDS.noSupport,
      PUSH_WORDS.iphone,
      PUSH_WORDS.notReady,
    ];
    expect(drawn.filter((k) => !(k in HINGLISH))).toEqual([]);
  });
});

// ------------------------------------------------------------------ R-1007: the bell in groups (Design A)
// Plan docs/plans/notifications-complaints-door.md slice 1; note docs/designs/R-1007.md. Owner, 12 Dec 2026:
// "yes to all 5, start building".
describe('R-1007: one kind table for the bell groups', () => {
  // Read through the module, so this file runs (and fails plainly) before the table exists.
  const g = BG as unknown as {
    BELL_BAND?: Record<string, string>;
    BELL_VERB?: Record<string, string | null>;
    BELL_BAND_WORDS?: Record<string, string>;
    bellBand?: (a: { kind: string; route: string; at?: number }, now?: number, feesClear?: boolean) => string;
    splitBands?: <T extends { alert: { kind: string; route: string } }>(items: readonly T[]) => { band: string; items: T[] }[];
  };

  it('every alert kind has exactly one group: Do now, Today or For your info', () => {
    expect(Object.keys(g.BELL_BAND ?? {}).sort()).toEqual([...GYM_ALERT_KINDS].sort());
    for (const k of GYM_ALERT_KINDS) expect(['now', 'today', 'info']).toContain(g.BELL_BAND?.[k]);
  });

  it('as on the board: fees due and a number to check are Do now; a question is Today; a payment is news', () => {
    expect(g.BELL_BAND?.fee_due).toBe('now');
    expect(g.BELL_BAND?.phone_link).toBe('now');
    expect(g.BELL_BAND?.pin_reset).toBe('now');
    // R-1188: a question to answer now, and an owner who is back on the list.
    expect(g.BELL_BAND?.new_pin_ask).toBe('now');
    expect(g.BELL_BAND?.owner_back).toBe('now');
    expect(g.BELL_VERB?.new_pin_ask).toBe('Answer');
    expect(g.BELL_VERB?.owner_back).toBe(g.BELL_VERB?.pin_reset);
    expect(g.BELL_BAND?.support_open).toBe('now');
    expect(g.BELL_BAND?.plan_payment_refused).toBe('now');
    expect(g.BELL_BAND?.plan_paid).toBe('info');
    expect(g.BELL_BAND?.trainer_question).toBe('today');
    expect(g.BELL_BAND?.plan_request).toBe('today');
    expect(g.BELL_BAND?.paid_online).toBe('info');
  });

  it('a friend who is already a member (their member page) is news; one for Enquiries is a job for today', () => {
    expect(g.bellBand?.({ kind: 'friend_referred', route: '/members/m1' })).toBe('info');
    expect(g.bellBand?.({ kind: 'friend_referred', route: '/enquiries' })).toBe('today');
  });

  it("code review: only TODAY's fees due is a job; an older day's (kept up to 7 days) is news, with no button", () => {
    const now = Date.UTC(2026, 11, 12, 6, 0); // 11:30 am in India
    expect(g.bellBand?.({ kind: 'fee_due', route: '/money/dues', at: Date.UTC(2026, 11, 12, 4, 0) }, now)).toBe('now');
    expect(g.bellBand?.({ kind: 'fee_due', route: '/money/dues', at: Date.UTC(2026, 11, 11, 4, 0) }, now)).toBe('info');
    // 8:00 pm UTC on the 11th is 1:30 am on the 12th in India: today.
    expect(g.bellBand?.({ kind: 'fee_due', route: '/money/dues', at: Date.UTC(2026, 11, 11, 20, 0) }, now)).toBe('now');
    // Own pictures: today's card with nobody left to pay ("Everyone due today has paid") is news, not Do now.
    expect(g.bellBand?.({ kind: 'fee_due', route: '/money/dues', at: Date.UTC(2026, 11, 12, 4, 0) }, now, true)).toBe('info');
  });

  it('F658: "Stopped coming" is a job for its own day only, and its notice is the words of the server', () => {
    const now = Date.UTC(2026, 11, 30, 6, 0); // 11:30 am in India
    expect(g.bellBand?.({ kind: 'stopped_coming', route: '/attendance/risk', at: Date.UTC(2026, 11, 30, 4, 35) }, now)).toBe('today');
    expect(g.bellBand?.({ kind: 'stopped_coming', route: '/attendance/risk', at: Date.UTC(2026, 11, 29, 4, 35) }, now)).toBe('info');
    expect(g.BELL_VERB?.stopped_coming).toBe('See who');
  });

  it('F673: the winners of a challenge are a job for today until the owner is done, also the next days', () => {
    const now = Date.UTC(2027, 0, 22, 7, 0);
    for (const at of [Date.UTC(2027, 0, 22, 6, 35), Date.UTC(2027, 0, 19, 6, 35)]) expect(g.bellBand?.({ kind: 'challenge_winners', route: '/challenges', at }, now)).toBe('today');
    expect(g.BELL_VERB?.challenge_winners).toBe('See who');
  });

  it('R-1402: a report in the Gym feed is a job for today until it is answered', () => {
    const now = Date.UTC(2027, 0, 22, 7, 0);
    for (const at of [Date.UTC(2027, 0, 22, 6, 35), Date.UTC(2027, 0, 20, 6, 35)]) expect(g.bellBand?.({ kind: 'feed_report', route: '/feed', at }, now)).toBe('today');
    expect(g.BELL_VERB?.feed_report).toBe('See report');
  });

  it('every job has one verb; news has none', () => {
    for (const k of GYM_ALERT_KINDS) {
      const verb = g.BELL_VERB?.[k];
      if (g.BELL_BAND?.[k] === 'info') expect(verb ?? null).toBeNull();
      else expect(typeof verb === 'string' && verb.length > 0 && verb.split(' ').length <= 2).toBe(true);
    }
    expect(g.BELL_VERB?.member_question).toBe('Reply');
    expect(g.BELL_VERB?.online_join).toBe('See request');
    expect(g.BELL_VERB?.support_open).toBe('See why');
    expect(g.BELL_VERB?.plan_payment_refused).toBe('See why');
    expect(g.BELL_VERB?.plan_paid).toBeNull();
  });

  it('splits a list into the groups in board order, keeping each group in the list\'s order, leaving empty ones out', () => {
    const it_ = (id: string, kind: string, route = '/') => ({ alert: { id, kind, route } });
    const out = g.splitBands?.([it_('a', 'paid_online'), it_('b', 'trainer_question'), it_('c', 'phone_link'), it_('d', 'member_question'), it_('e', 'fee_due')]) ?? [];
    expect(out.map((x) => [x.band, x.items.map((i) => i.alert.id)])).toEqual([
      ['now', ['c', 'e']],
      ['today', ['b', 'd']],
      ['info', ['a']],
    ]);
    expect(g.splitBands?.([it_('x', 'paid_online')]).map((x) => x.band)).toEqual(['info']);
  });

  it('the headings, in words with Hinglish', () => {
    expect(g.BELL_BAND_WORDS).toEqual({ now: 'Do now', today: 'Do today', info: 'For your info' });
    const words = [...Object.values(g.BELL_BAND_WORDS ?? {}), ...Object.values(g.BELL_VERB ?? {}).filter((v): v is string => !!v)];
    expect(words.filter((w) => !(w in HINGLISH))).toEqual([]);
  });

  it('no regular expression is left in the bell groups (kind tables only)', () => {
    const src = readFileSync(join(__dirname, '../../src/crm/logic/bellGroups.ts'), 'utf8');
    expect(src.match(/=\s*\/[^/*\n][^\n]*\/[gimsuy]*\s*;/g) ?? []).toEqual([]);
    expect(src).not.toMatch(/new RegExp/);
  });
});
