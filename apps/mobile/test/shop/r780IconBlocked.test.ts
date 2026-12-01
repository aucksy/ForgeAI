/**
 * R-780 (owner, 1 Dec 2026): on his father's Realme phone the gym icon never appeared. Realme, Oppo, Vivo and Xiaomi
 * phones say "asked" but show no question while MettleUp's "Home screen shortcuts" permission is off. After asking,
 * the app now waits a moment: no question on screen and no icon = the phone blocked it, and the member is told how
 * to allow it.
 */
import { describe, expect, it } from 'vitest';

import { GYM_ICON_WORDS as W } from '@/shop/gymIconWords';
import { afterAsk, PIN_QUESTION_WAIT_MS } from '@/shop/pinAsked';

describe('R-780 after Android says "asked"', () => {
  it('a question covered the app: wait for the member', () => {
    expect(afterAsk(true, false)).toBe('shown');
    expect(afterAsk(true, true)).toBe('shown');
  });
  it('no question but the icon is there (a launcher that pins silently): done', () => {
    expect(afterAsk(false, true)).toBe('pinned');
  });
  it('no question and no icon: the phone blocked it', () => {
    expect(afterAsk(false, false)).toBe('blocked');
  });
  it('waits long enough for a slow phone, short enough to feel quick', () => {
    expect(PIN_QUESTION_WAIT_MS).toBeGreaterThanOrEqual(2000);
    expect(PIN_QUESTION_WAIT_MS).toBeLessThanOrEqual(4000);
  });
});

describe('R-780 blocked words', () => {
  it('say what happened and the exact switch to turn on', () => {
    expect(W.blockedTitle).toBe('Your phone stopped it');
    expect(W.blockedBody(W.tryAgain)).toMatch(/Home screen shortcuts/);
    expect(W.blockedBody(W.tryAgain)).toMatch(/Realme/);
    expect(W.openSettings).toBe('Open phone settings');
    expect(W.tryAgain).toBe('Try again');
    expect(W.blockedBody(W.tryAgain)).toContain(W.openSettings);
    expect(W.blockedBody(W.tryAgain)).toContain(`tap "${W.tryAgain}"`);
    expect(W.blockedBody(W.settingsRow)).toContain(`tap "Gym logo on my home screen"`);
  });
  it('never use banned member words', () => {
    const all = [W.blockedTitle, W.blockedBody(W.tryAgain), W.openSettings, W.tryAgain].join(' ');
    expect(all).not.toMatch(/\b(volume|PR|session)\b/i);
  });
});
