/** F687 (openspec app-first-messages, D7 "One member", D8, D10): which way the page of one member shows, and why. */
import { describe, expect, it } from 'vitest';

import type { NoticeLook, NoticePerson, NoticeState } from '../../src/crm/logic/appNotice';
import { itWent, lettersOver, onePage, ownWords, tooLongLine, type OneFacts, type OnePage } from '../../src/crm/logic/onePage';
import type { MemberView } from '../../src/crm/types';

const view = { member: { id: 'a', fullName: 'Asha Verma' } } as unknown as MemberView;
const look = (p: NoticeState | Partial<NoticePerson>, full = false): NoticeLook => ({ ok: true, title: 'Your gym fee is due', full, people: [{ id: 'a', state: 'app', ...(typeof p === 'string' ? { state: p } : p) }] });
/** The page after the server said this about her; null = no answer yet. */
const page = (p: NoticeState | Partial<NoticePerson> | null, o: Partial<OneFacts> & { full?: boolean } = {}): OnePage =>
  onePage({ kind: 'fees', view, end: p === null ? 'waiting' : 'ok', look: p === null ? null : look(p, o.full), auto: () => null, held: new Set(), stopped: false, slow: false, picked: null, before: null, ...o });
const held = new Set(['a']);
const PLAIN: OnePage = { waits: false, grey: false, tabs: false, way: 'whatsapp', line: null, note: null, again: false, warn: false };
const LOOKING = 'Looking for Asha Verma in the app…';
const NO_ANSWER = 'We could not see who has the app.';
const STOP = 'Your gym already sent 300 messages in the app today. That is the most for one day. Send this one on WhatsApp.';
const AUTO = 'Asha Verma may not need this message. Reason: Automatic reminder today, if it is on.';
const NOT_SAVED = 'Asha Verma may not need this message. Reason: Payment not saved yet.';

describe('which way shows', () => {
  it('the app reaches them: both tabs, the app first; the desk can pick WhatsApp', () => {
    expect(page('app')).toEqual({ ...PLAIN, tabs: true, way: 'app' });
    expect(page('app', { picked: 'whatsapp' })).toEqual({ ...PLAIN, tabs: true });
  });

  it('the app does not reach them: WhatsApp with the reason, no tabs, also when the app tab was picked before', () => {
    expect(page('no_app', { picked: 'app' })).toEqual({ ...PLAIN, line: 'Asha Verma does not get messages in the app. Reason: No MettleUp app.' });
    expect(page('not_seen', { full: true }).line).toContain('App not opened for 7 days');
    expect(page('no_app', { auto: 'waiting' }).waits).toBe(false); // the reminders change nothing for her
  });

  it('they may not need it: the yellow card with the reason, never the tabs', () => {
    expect(page('paid')).toEqual({ ...PLAIN, note: 'Asha Verma may not need this message. Reason: No fee is due.' });
    expect(page('renewed').note).toContain('Renewed already');
    expect(page('app', { auto: () => 'fees' })).toEqual({ ...PLAIN, note: AUTO });
    expect(page('app', { auto: () => 'birthday' }).tabs).toBe(true);
  });

  it('a payment that is not saved yet: no fee message in the app; a welcome goes', () => {
    expect(page('app', { held })).toEqual({ ...PLAIN, note: NOT_SAVED });
    expect(page('app', { held, auto: 'failed' }).note).toBe(NOT_SAVED);
    expect(page('app', { held, kind: 'welcome' }).tabs).toBe(true);
  });

  it('told today: the plain line, also on the day of the safety stop', () => {
    const told = { ...PLAIN, line: 'Asha Verma already got this message in the app today.' };
    expect(page('told')).toEqual(told);
    expect(page('told', { full: true, stopped: true })).toEqual(told);
  });

  it('the safety stop: from the look, or from a refused send', () => {
    expect(page('app', { full: true })).toEqual({ ...PLAIN, line: STOP });
    expect(page('app', { stopped: true, picked: 'app' })).toEqual({ ...PLAIN, line: STOP });
    expect(page('app', { stopped: true, end: 'failed' })).toEqual({ ...PLAIN, line: STOP });
  });

  it('the warning: from 2 messages on, and only on the tab of the app', () => {
    expect(page({ got: 1 }).warn).toBe(false);
    expect(page({ got: 2 })).toEqual({ ...PLAIN, tabs: true, way: 'app', warn: true });
    expect(page({ got: 2 }, { picked: 'whatsapp' }).warn).toBe(false);
    expect(page({ got: 2 }, { full: true }).warn).toBe(false);
  });
});

describe('while nobody knows', () => {
  it('grey, with the button off; the tabs of the page before stay, so nothing jumps', () => {
    expect(page(null)).toEqual({ ...PLAIN, waits: true, grey: true, way: 'app' });
    expect(page(null, { before: { tabs: true, way: 'app' } })).toEqual({ ...PLAIN, waits: true, grey: true, tabs: true, way: 'app' });
    expect(page(null, { before: { tabs: true, way: 'app' }, picked: 'whatsapp' }).way).toBe('whatsapp');
    expect(page(null, { before: { tabs: false, way: 'whatsapp' }, picked: 'app' })).toEqual({ ...PLAIN, waits: true, grey: true });
    expect(page('app', { auto: 'waiting' }).grey).toBe(true);
  });

  it('after 2 seconds WhatsApp works; the answer that comes later adds the tabs and stays on WhatsApp', () => {
    expect(page(null, { slow: true, before: { tabs: true, way: 'app' } })).toEqual({ ...PLAIN, waits: true, line: LOOKING });
    expect(page('app', { slow: true, auto: 'waiting' })).toEqual({ ...PLAIN, waits: true, line: LOOKING });
    expect(page('app', { slow: true })).toEqual({ ...PLAIN, tabs: true });
    expect(page('app', { slow: true, picked: 'app' }).way).toBe('app');
    expect(page(null, { slow: true, held })).toEqual({ ...PLAIN, waits: true, note: NOT_SAVED }); // one line is enough
  });

  it('no answer, or today’s reminders were not read: WhatsApp, the line and "Try again"', () => {
    const failed = { ...PLAIN, line: NO_ANSWER, again: true };
    expect(page(null, { end: 'failed' })).toEqual(failed);
    expect(page('app', { auto: 'failed' })).toEqual(failed);
    expect(page(null, { end: 'failed', held })).toEqual({ ...failed, note: NOT_SAVED });
  });

  it('no answer: today’s reminder counts only for a member whose app was seen', () => {
    const seen = (yes: boolean) => (_: MemberView, reachedOnly?: boolean) => (reachedOnly && !yes ? null : ('fees' as const));
    expect(page(null, { end: 'failed', auto: seen(true) }).note).toBe(AUTO);
    expect(page(null, { end: 'failed', auto: seen(false) }).note).toBeNull();
  });

  it('what a send said about them stays true when the next question fails', () => {
    expect(page('told', { end: 'failed' }).line).toContain('already got this message');
    expect(page('app', { end: 'failed' })).toMatchObject({ line: NO_ANSWER, tabs: false });
  });

  it('a server without messages in the app: WhatsApp as before, and not one word more', () => {
    expect(page(null, { end: 'old', held, auto: 'failed', stopped: true })).toEqual(PLAIN);
  });
});

describe('the desk’s own words', () => {
  it('only when they were changed; spaces at the ends are no change', () => {
    expect(ownWords('Hi Asha.', 'Hi Asha.')).toBeNull();
    expect(ownWords(' Hi Asha.\n', 'Hi Asha.')).toBeNull();
    expect(ownWords(' Hi Asha, see you. ', 'Hi Asha.')).toBe('Hi Asha, see you.');
  });

  it('400 letters fit, counted as the server counts; the words of the server are never too long', () => {
    expect([lettersOver('a'.repeat(400), 400), lettersOver('a'.repeat(412), 400), lettersOver('💪'.repeat(400), 400), lettersOver(null, 400)]).toEqual([0, 12, 0, 0]);
    expect(tooLongLine(12)).toBe('This is too long for the app. Take out 12 letters, or send it on WhatsApp.');
    expect(tooLongLine(1)).toBe('This is too long for the app. Take out 1 letter, or send it on WhatsApp.');
  });
});

describe('"Sent" only when this message went', () => {
  const sent = (n: number, again = false) => ({ ok: true, sent: n, notSent: [], ...(again ? { again } : {}) });
  it('0 people is no send; the first answer given again counts only for the same message', () => {
    expect([itWent(sent(1), true), itWent(sent(0), true), itWent(sent(1, true), true)]).toEqual([true, false, true]);
    expect([itWent(sent(1, true), false), itWent(sent(1), false)]).toEqual([false, true]);
  });
});
