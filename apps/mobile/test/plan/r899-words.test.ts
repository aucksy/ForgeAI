/**
 * R-899 G3 (tests first): the words an iPhone member reads about MettleUp Plus once it can be bought with Apple.
 * Design: docs/designs/R-899.md section 4 ("Sees", "Must NOT see") and section 12 ("Words"). The board's words are
 * the words (Claude Design board 1796377397-1720, approved by the owner 4 Dec 2026).
 *
 * PLAIN `it`: lines both phones share today that must stay free of Google words, and Android's lines that must not
 * change. `it.fails` (R-899 G3: flip at build): the new iPhone words, missing today.
 *
 * THE CONTRACT the build implements (names may change at G4 only together with these tests):
 *  - planWords.ts: plusWordsFor(store: 'apple' | 'play') -> the Plan page words; 'play' is today's PLUS_WORDS
 *    unchanged; 'apple' has the same keys with Apple words plus pricesLoading, pricesFailed, tryAgain, askToBuy,
 *    cancelAppleLine, otherAccount, termsLink, privacyLink.
 *    freeMonthEndsLine(lastDay) -> "Your free month ends on <day> <month>."
 *    buyLabel(option, storePrice, store?) -> with store 'apple' and no Apple price: null (never our own ₹ number).
 *  - playBilling.ts: shownPrices(store, storePrices) -> the price words the buy buttons show, or null = no buttons.
 *  - eraseWords.ts or accountWords.ts: an exported line (or a field of an exported object) with the Apple
 *    subscription sentence for delete account.
 */
import { PAID_FEATURES, type MemberAccess } from '@forgeai/theme';
import { describe, expect, it } from 'vitest';

import * as PlayBilling from '@/plan/playBilling';
import * as Words from '@/plan/planWords';
import {
  LOCKED_BODY,
  PLAN_PAGE,
  PLUS_WORDS,
  STAFF_DOOR_PLUS,
  TRIAL_ENDED_BODY,
  TRIAL_ENDED_TITLE,
  TRIAL_SOON_BODY,
  accessLine,
  buyLabel,
  connectCardWords,
  lockedBody,
  lockedTitle,
  planSubLine,
  plusPaidLines,
  trialSoonTitle,
} from '@/plan/planWords';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
function pick(mod: Record<string, unknown>, name: string): Any {
  const f = mod[name];
  if (f === undefined) throw new Error(`${name} is not built yet (R-899 G3)`);
  return f;
}

/** Apple 2.3.10: no other store's name on iPhone. "I already paid" was Google's restore button. */
const NOT_ON_IPHONE = /Google|Play Store|I already paid/i;

/** Every string inside a value (objects, arrays, functions are skipped). */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) strings(x, out);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) strings(x, out);
  return out;
}

const TODAY = '2026-12-04';
const KINDS: MemberAccess[] = [
  { all: true, why: 'off' },
  { all: true, why: 'trial', daysLeft: 12, lastDay: '2026-12-15' },
  { all: true, why: 'trial', daysLeft: 1, lastDay: '2026-12-04' },
  { all: true, why: 'staff', gymName: 'Iron Temple' },
  { all: true, why: 'gym', gymName: 'Iron Temple', endedOn: null, graceEndsOn: null },
  { all: true, why: 'bought', option: 'monthly' },
  { all: true, why: 'bought', option: 'yearly' },
  { all: true, why: 'bought', option: 'lifetime' },
  { all: false, why: 'free', trialEndedOn: '2026-10-30', gymEnded: null },
];

const RENEWAL =
  'Payment is taken from your Apple Account. A monthly or yearly plan renews by itself until you cancel it in your Apple Account settings, at least 24 hours before the renewal day.';
const DELETE_APPLE = 'Deleting your account does not stop your Apple subscription. Cancel it in your Apple Account settings, or Apple keeps charging you.';

// ------------------------------------------------------------------ plain: shared lines, today

describe('R-899 shared plan lines carry no Google words (plain, true today)', () => {
  it('both phones: status lines, Settings lines, connect card, Plan page, pop-ups', () => {
    const lines = [
      ...KINDS.flatMap((a) => [accessLine(a, TODAY), planSubLine(a, TODAY), ...strings(connectCardWords(a))]),
      ...strings(PLAN_PAGE),
      PLAN_PAGE.linkTitle('Iron Temple'),
      LOCKED_BODY,
      ...PAID_FEATURES.flatMap((f) => [lockedTitle(f, 5), lockedBody(f)]),
      trialSoonTitle(3),
      TRIAL_SOON_BODY,
      TRIAL_ENDED_TITLE,
      TRIAL_ENDED_BODY,
      STAFF_DOOR_PLUS,
      ...plusPaidLines(true),
      ...PLUS_WORDS.free,
    ];
    for (const l of lines) expect(l).not.toMatch(NOT_ON_IPHONE);
  });

  it('board words already shared: Basic status line, bought monthly and yearly lines', () => {
    expect(accessLine({ all: false, why: 'free', trialEndedOn: '2026-10-30', gymEnded: null }, TODAY)).toBe(
      'Your free month has ended, so you are on Basic. Nothing you logged was deleted.',
    );
    expect(accessLine({ all: true, why: 'bought', option: 'monthly' }, TODAY)).toBe('You have MettleUp Plus, paid every month. Thank you!');
    expect(accessLine({ all: true, why: 'bought', option: 'yearly' }, TODAY)).toBe('You have MettleUp Plus, paid every year. Thank you!');
  });

  it('the iPhone Plus list leaves the watch out (no Apple Watch app)', () => {
    expect(plusPaidLines(true).some((l) => /watch/i.test(l))).toBe(false);
  });
});

describe('R-899 Android words are unchanged (plain)', () => {
  it('android: Google Play lines and our own ₹ fallback stay as they are', () => {
    expect(PLUS_WORDS.payNote).toBe('You pay through Google Play. You can cancel a monthly or yearly plan there any time.');
    expect(PLUS_WORDS.restore).toBe('I already paid');
    expect(buyLabel('monthly', null)).toBe('₹149 a month');
    expect(buyLabel('yearly', null)).toBe('₹999 a year');
    expect(buyLabel('lifetime', null)).toBe('₹2,499 once, for life');
    expect(buyLabel('monthly', '₹149.00')).toBe('₹149.00 a month');
  });
});

// ------------------------------------------------------------------ it.fails: the iPhone words

describe('R-899 iPhone Plan page words (R-899 G3: flip at build)', () => {
  it('apple: no "Google", "Play Store" or "I already paid" in any line the iPhone Plan page can show', () => {
    const apple = pick(Words, 'plusWordsFor')('apple');
    const all = strings(apple);
    expect(all.length).toBeGreaterThan(20);
    for (const l of all) expect(l).not.toMatch(NOT_ON_IPHONE);
  });

  it('apple: the renewal line under the buy buttons, word for word (Apple 3.1.2)', () => {
    expect(pick(Words, 'plusWordsFor')('apple').payNote).toBe(RENEWAL);
  });

  it('apple: "Restore purchases", Terms of Use and Privacy policy links', () => {
    expect(pick(Words, 'plusWordsFor')('apple')).toMatchObject({ restore: 'Restore purchases', termsLink: 'Terms of Use', privacyLink: 'Privacy policy' });
  });

  it('apple: prices loading, prices failed with Try again (never our own numbers)', () => {
    expect(pick(Words, 'plusWordsFor')('apple')).toMatchObject({
      pricesLoading: 'Loading prices from Apple...',
      pricesFailed: "Apple's prices did not load. Check your internet and try again.",
      tryAgain: 'Try again',
    });
  });

  it('apple: Ask to Buy, cancel-your-Apple-plan line on Bought, and a purchase that belongs to another account', () => {
    expect(pick(Words, 'plusWordsFor')('apple')).toMatchObject({
      askToBuy: "Waiting for approval in Apple's Family Sharing. Plus starts when it is approved.",
      cancelAppleLine: "If your gym gives you Plus, cancel your Apple plan in your Apple Account settings, so you don't pay twice.",
      otherAccount:
        "This Apple Account's MettleUp Plus belongs to another MettleUp account. Sign in to that account, or write to us from Settings > Help.",
    });
  });

  it('play: plusWordsFor("play") is exactly today\'s Android words', () => {
    expect(pick(Words, 'plusWordsFor')('play')).toEqual(PLUS_WORDS);
  });

  it('apple: the free-month line above the buy buttons (Apple 3.1.1 free-month disclosure)', () => {
    const f = pick(Words, 'freeMonthEndsLine');
    expect(f('2027-01-03')).toBe('Your free month ends on 3 January.');
    expect(f('2026-12-20')).toBe('Your free month ends on 20 December.');
  });

  it('apple: a buy button shows Apple\'s price, and no button (null) when Apple gave none', () => {
    const label = buyLabel as Any;
    expect(label('monthly', '₹149', 'apple')).toBe('₹149 a month');
    expect(label('yearly', '₹999', 'apple')).toBe('₹999 a year');
    expect(label('lifetime', '₹2,499', 'apple')).toBe('₹2,499 once, for life');
    for (const o of ['monthly', 'yearly', 'lifetime']) expect(label(o, null, 'apple')).toBeNull();
  });
});

describe('R-899 no ₹ fallback price on iPhone (playBilling, R-899 G3: flip at build)', () => {
  const APPLE = { monthly: '₹149', yearly: '₹999', lifetime: '₹2,499' };

  it('apple: no prices, or only some, = no buttons (never a made-up price next to a real one)', () => {
    const shown = pick(PlayBilling, 'shownPrices');
    expect(shown('apple', {})).toBeNull();
    expect(shown('apple', { monthly: '₹149' })).toBeNull();
    expect(shown('apple', APPLE)).toEqual(APPLE);
  });

  it('play: today\'s fallback to the approved prices stays on Android', () => {
    const shown = pick(PlayBilling, 'shownPrices');
    expect(shown('play', {})).toEqual({ monthly: '₹149', yearly: '₹999', lifetime: '₹2,499' });
    expect(shown('play', { monthly: '₹149.00' })).toMatchObject({ monthly: '₹149.00' });
  });
});

describe('R-899 delete account with an Apple subscription (Apple 5.1.1(v), R-899 G3: flip at build)', () => {
  it('the delete-account words carry the Apple subscription line', async () => {
    const erase = await import('@/onboarding/eraseWords');
    const account = await import('@/cloud/accountWords');
    const all = [...strings(Object.values(erase)), ...strings(Object.values(account))];
    expect(all).toContain(DELETE_APPLE);
  });
});

describe('R-899 G5 feel review fixes (iPhone)', () => {
  it('"Apple Account", Apple\'s own name since 2024, never "Apple ID", in every iPhone Plan line', () => {
    const apple = JSON.stringify(Words.plusWordsFor('apple'));
    expect(apple).not.toContain('Apple ID');
    expect(apple).toContain('Apple Account');
  });

  it('the "no Plus on this Apple Account" note says what to do next', () => {
    const none = Words.plusWordsFor('apple').restoreNone;
    expect(none).toMatch(/^This Apple Account has no MettleUp Plus\./);
    expect(none).toContain('Restore purchases again');
    expect(none.split(/\s+/).length).toBeLessThanOrEqual(25);
  });

  it('R-1301: the Google note says what to do next too, and names the real button', () => {
    const w = Words.plusWordsFor('play');
    expect(w.restoreNone).toBe(`This Google account has no MettleUp Plus. Paid with another one? Choose it in Google Play, then tap "${w.restore}" again.`);
  });

  it('on iPhone the tapped price stops spinning before the note shows (plus.tsx onBuy)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../../src/app/plus.tsx', import.meta.url), 'utf8');
    const onBuy = src.slice(src.indexOf('const onBuy'), src.indexOf('const onRestore'));
    const stop = onBuy.indexOf('if (iphone) setBusy(null);');
    expect(stop).toBeGreaterThan(-1);
    expect(stop).toBeLessThan(onBuy.indexOf('await tell('));
  });
});
