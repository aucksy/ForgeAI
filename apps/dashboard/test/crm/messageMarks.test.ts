// R-1199: who opened WhatsApp for a member. The words (logic/messageMarks.ts), and the one reading and writing of the
// whole panel (shop/messageMarks.ts). The server half is supabase/tests/0196_member_told_right.sql, part "marks".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setLang } from '../../src/crm/lang/lang';
import { newerLine } from '../../src/crm/logic/appNotice';
import { MARK_KEEP_MS, markLine, marksFromAnswer, newestMarks, writtenLast, wroteAbout, type MessageMark } from '../../src/crm/logic/messageMarks';

const listMessageMarks = vi.fn();
const markMessage = vi.fn();
const listNotices = vi.fn();
vi.mock('../../src/crm/shop/api', () => ({ listMessageMarks, markMessage }));
vi.mock('../../src/crm/shop/appNoticeApi', async (real) => ({ ...(await real<object>()), listNotices }));

const ist = (s: string) => Date.parse(`${s}+05:30`);
const NOW = ist('2026-12-24T10:42:00');
const mark = (over: Partial<MessageMark> = {}): MessageMark => ({ memberId: 'm1', kind: 'ending', at: ist('2026-12-24T10:40:00'), byName: 'Meena', ...over });

describe('the words', () => {
  afterEach(() => setLang('en'));

  it('today: the name, the message and the time; an empty chat and a sign-in with no person have less to say', () => {
    expect(markLine(mark(), NOW)).toBe('Meena opened WhatsApp with “Plan ending” (today, 10:40 am)');
    expect(markLine(mark({ kind: 'other' }), NOW)).toBe('Meena opened WhatsApp (today, 10:40 am)');
    expect(markLine(mark({ byName: null }), NOW)).toBe('WhatsApp opened with “Plan ending” (today, 10:40 am)');
    expect(markLine(mark({ byName: null, kind: 'other' }), NOW)).toBe('WhatsApp opened (today, 10:40 am)');
    expect(markLine(mark({ at: ist('2026-12-24T00:05:00') }), NOW)).toContain('(today, 12:05 am)');
    expect(markLine(mark({ at: ist('2026-12-24T12:30:00') }), ist('2026-12-24T18:00:00'))).toContain('(today, 12:30 pm)');
  });

  it('yesterday, then the date; days are days in India', () => {
    expect(markLine(mark({ at: ist('2026-12-23T23:59:00') }), NOW)).toBe('Meena opened WhatsApp with “Plan ending” (yesterday)');
    expect(markLine(mark({ at: ist('2026-12-22T11:00:00') }), NOW)).toBe('Meena opened WhatsApp with “Plan ending” (22 Dec)');
    // Two minutes across midnight in India (18:29 and 18:31 in UTC, the same UTC day).
    expect(markLine(mark({ at: ist('2026-12-23T23:59:00') }), ist('2026-12-24T00:01:00'))).toContain('(yesterday)');
  });

  it('F687: of the two lines the newer one shows', () => {
    const opened = mark();
    const told = { memberId: 'm1', kind: 'fees' as const, at: opened.at + 60_000, byName: 'Ravi' };
    expect(newerLine(opened, told, NOW)).toBe('Ravi told them in the app: “Fees reminder” (today, 10:41 am)');
    expect(newerLine(opened, { ...told, at: opened.at - 60_000 }, NOW)).toBe(markLine(opened, NOW));
    expect(newerLine(opened, null, NOW)).toBe(markLine(opened, NOW));
    expect(newerLine(null, null, NOW)).toBeNull();
  });

  it('gone after 3 days, and no line without a mark', () => {
    const m = mark({ at: NOW - MARK_KEEP_MS + 1 });
    expect(markLine(m, NOW)).toBe('Meena opened WhatsApp with “Plan ending” (21 Dec)');
    expect(markLine(m, NOW + 1)).toBeNull();
    expect(markLine(null, NOW)).toBeNull();
  });

  it('Hinglish', () => {
    setLang('hinglish');
    expect(markLine(mark({ kind: 'other', at: ist('2026-12-23T09:00:00') }), NOW)).toBe('Meena ne WhatsApp khola (kal)');
    expect(markLine(mark({ byName: null, kind: 'other' }), NOW)).toBe('WhatsApp khola gaya (aaj, 10:40 am)');
  });
});

describe('the lines of the server and of this device', () => {
  it('the newest one of each member wins, from either side', () => {
    const older = mark({ at: 1, byName: 'Ravi' });
    const newer = mark({ at: 2 });
    expect(newestMarks([older], [newer]).get('m1')).toBe(newer);
    expect(newestMarks([newer], [older]).get('m1')).toBe(newer);
    expect(newestMarks([mark({ memberId: 'm2' })], [newer]).size).toBe(2);
  });

  it('an answer that is not readable gives no lines; a kind this panel does not know is a plain one', () => {
    expect(marksFromAnswer(null)).toEqual([]);
    expect(marksFromAnswer([{ memberId: 'm1' }, null, { memberId: 'm1', kind: 'new-kind', at: 5, byName: ' ' }])).toEqual([{ memberId: 'm1', kind: 'other', at: 5, byName: null }]);
  });
});

describe('F592: who counts as written to, and the order of a list', () => {
  it('only the same ready message of the last 3 days: never a notice to the whole gym, an empty chat or another message', () => {
    expect(wroteAbout(mark(), 'ending', NOW)).toBe(true);
    expect(wroteAbout(mark({ kind: 'birthday' }), 'birthday', NOW)).toBe(true);
    for (const kind of ['other', 'fees', 'birthday'] as const) expect(wroteAbout(mark({ kind }), 'ending', NOW), kind).toBe(false);
    for (const kind of ['other', 'ending'] as const) expect(wroteAbout(mark({ kind }), 'birthday', NOW), kind).toBe(false);
    expect(wroteAbout(mark({ at: NOW - MARK_KEEP_MS + 1 }), 'ending', NOW)).toBe(true);
    expect(wroteAbout(mark({ at: NOW - MARK_KEEP_MS }), 'ending', NOW)).toBe(false);
    expect(wroteAbout(null, 'ending', NOW)).toBe(false);
  });

  it('people somebody wrote to go to the end; both parts keep their order', () => {
    const list = ['a', 'b', 'c', 'd'];
    expect(writtenLast(list, (x) => x, new Set(['a', 'c', 'gone']))).toEqual(['b', 'd', 'a', 'c']);
    expect(writtenLast(list, (x) => x, new Set())).toEqual(list);
    expect(writtenLast(list, (x) => x, new Set(list))).toEqual(list);
    expect(list).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('one reading and writing for the whole panel', () => {
  let shop: typeof import('../../src/crm/shop/messageMarks');
  const opened = (memberId = 'm1') => shop.noteMessageOpened('k1', { memberId, kind: 'ending', byName: 'Meena' });
  const settle = () => vi.advanceTimersByTimeAsync(0);
  const later = (ms: number) => vi.setSystemTime(Date.now() + ms);

  beforeEach(async () => {
    // A new page load each time; loaded before the pretend browser below, which has only what the timer needs.
    vi.resetModules();
    shop = await import('../../src/crm/shop/messageMarks');
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const quiet = { addEventListener: () => undefined, removeEventListener: () => undefined };
    vi.stubGlobal('document', { visibilityState: 'visible', documentElement: {}, ...quiet });
    vi.stubGlobal('window', { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (id: number) => clearTimeout(id), ...quiet });
    listMessageMarks.mockReset().mockResolvedValue([]);
    markMessage.mockReset().mockResolvedValue(true);
    listNotices.mockReset().mockResolvedValue([]);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('ten that open on one page make one reading; opening again within 10 seconds makes none', async () => {
    const leave = Array.from({ length: 10 }, () => shop.openMessageMarks('k1'));
    await settle();
    expect(listMessageMarks).toHaveBeenCalledTimes(1);
    for (const f of leave) f();
    later(shop.READ_GAP_MS - 1);
    shop.openMessageMarks('k1')();
    await settle();
    expect(listMessageMarks).toHaveBeenCalledTimes(1);
    later(1);
    shop.openMessageMarks('k1')();
    await settle();
    expect(listMessageMarks).toHaveBeenCalledTimes(2);
  });

  it('a page that stays open reads every 5 minutes, and stops when it closes', async () => {
    const leave = shop.openMessageMarks('k1');
    await settle();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(listMessageMarks).toHaveBeenCalledTimes(2);
    leave();
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(listMessageMarks).toHaveBeenCalledTimes(2);
  });

  it('a tap shows the line at once and writes it down', async () => {
    markMessage.mockReturnValue(new Promise(() => undefined));
    opened();
    expect(shop.messageMarkOf('k1', 'm1')).toMatchObject({ kind: 'ending', byName: 'Meena', at: NOW });
    expect(markMessage).toHaveBeenCalledWith('k1', { memberId: 'm1', kind: 'ending', once: expect.stringMatching(/^[A-Za-z0-9_-]{8,64}$/), agoS: 0 });
  });

  it('no answer: sent again at the next reading with the same once id and a larger age, a whole number; then never again', async () => {
    markMessage.mockRejectedValueOnce(new Error('timed out'));
    opened();
    await settle();
    expect(shop.messageMarkOf('k1', 'm1')).not.toBeNull();
    later(61_400);
    await shop.readMessageMarks('k1');
    expect(markMessage).toHaveBeenCalledTimes(2);
    const [first, second] = markMessage.mock.calls.map((c) => c[1] as { once: string; agoS: number });
    expect(second.once).toBe(first.once);
    expect(second.agoS).toBe(61);
    later(60_000);
    await shop.readMessageMarks('k1');
    expect(markMessage).toHaveBeenCalledTimes(2);
  });

  it('refused for good (ok false, INVALID, BAD_KEY): not sent again, and the line stays', async () => {
    markMessage.mockResolvedValueOnce(false).mockRejectedValueOnce({ message: 'INVALID' }).mockRejectedValueOnce({ message: 'BAD_KEY' });
    for (const id of ['m1', 'm2', 'm3']) opened(id);
    await settle();
    later(60_000);
    await shop.readMessageMarks('k1');
    expect(markMessage).toHaveBeenCalledTimes(3);
    for (const id of ['m1', 'm2', 'm3']) expect(shop.messageMarkOf('k1', id)).not.toBeNull();
  });

  it('a newer line of another desk takes the place of this one', async () => {
    opened();
    await settle();
    later(60_000);
    listMessageMarks.mockResolvedValue([mark({ at: NOW + 30_000, byName: 'Ravi' })]);
    await shop.readMessageMarks('k1');
    expect(shop.messageMarkOf('k1', 'm1')?.byName).toBe('Ravi');
  });

  it('F687: who was told in the app comes with the same reading, and after a send at once', async () => {
    const told = { memberId: 'm1', kind: 'fees' as const, at: NOW, byName: 'Ravi' };
    listNotices.mockResolvedValue([told]);
    shop.openMessageMarks('k1')();
    await settle();
    expect(listNotices).toHaveBeenCalledTimes(1);
    expect(shop.noticeMarkOf('k1', 'm1')).toEqual(told);
    expect(shop.noticeMarkOf('k2', 'm1')).toBeNull();
    expect(shop.noticesOff('k1')).toBe(false);
    listNotices.mockResolvedValue([told, { ...told, memberId: 'm2' }]);
    await shop.readNotices('k1');
    expect(shop.noticeMarkOf('k1', 'm2')).not.toBeNull();
    expect(listMessageMarks).toHaveBeenCalledTimes(1);
  });

  it('F687: for a trainer there are no messages in the app, and the WhatsApp lines stay', async () => {
    listNotices.mockRejectedValueOnce(new Error('NOT_ALLOWED'));
    listMessageMarks.mockResolvedValueOnce([mark()]);
    expect(await shop.readMessageMarks('k1')).toBe(true);
    expect(shop.noticesOff('k1')).toBe(true);
    expect(shop.messageMarkOf('k1', 'm1')).not.toBeNull();
  });

  it('F687: a server without messages in the app keeps the WhatsApp lines, and the other way round', async () => {
    const no = { code: 'PGRST202', message: 'Could not find the function' };
    listNotices.mockRejectedValueOnce(no);
    listMessageMarks.mockResolvedValueOnce([mark()]);
    expect(await shop.readMessageMarks('k1')).toBe(true);
    expect(shop.noticesOff('k1')).toBe(true);
    expect(shop.messageMarkOf('k1', 'm1')).not.toBeNull();
    // The server got 0242 meanwhile, and now the WhatsApp lines are the ones that are missing.
    later(60_000);
    listNotices.mockResolvedValueOnce([{ memberId: 'm1', kind: 'fees', at: NOW, byName: null }]);
    listMessageMarks.mockRejectedValueOnce(no);
    expect(await shop.readMessageMarks('k1')).toBe(true);
    expect(shop.noticesOff('k1')).toBe(false);
    expect(shop.noticeMarkOf('k1', 'm1')).not.toBeNull();
    // No answer: what was read stays, and the Refresh button learns it.
    later(60_000);
    listNotices.mockRejectedValueOnce(new Error('timed out'));
    expect(await shop.readMessageMarks('k1')).toBe(false);
    expect(shop.noticeMarkOf('k1', 'm1')).not.toBeNull();
  });

  it('a server without these functions: no line and no error', async () => {
    const no = { code: 'PGRST202', message: 'Could not find the function' };
    listMessageMarks.mockRejectedValue(no);
    markMessage.mockRejectedValue(no);
    opened();
    await settle();
    expect(shop.messageMarkOf('k1', 'm1')).toBeNull();
    expect(await shop.readMessageMarks('k1')).toBe(true);
    opened();
    expect(shop.messageMarkOf('k1', 'm1')).toBeNull();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('another branch: only its own lines, a late answer is dropped, and a line that waits is kept for its branch', async () => {
    let answer: (v: MessageMark[]) => void = () => undefined;
    listMessageMarks.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    markMessage.mockRejectedValueOnce(new Error('timed out'));
    opened('m9');
    await settle();
    const late = shop.readMessageMarks('k1');
    await settle();
    await shop.readMessageMarks('k2');
    answer([mark()]);
    await late;
    expect(shop.messageMarkOf('k2', 'm1')).toBeNull();
    expect(shop.messageMarkOf('k2', 'm9')).toBeNull();
    expect(shop.messageMarkOf('k1', 'm1')).toBeNull(); // k2 is on screen
    expect(markMessage.mock.calls.every((c) => c[0] === 'k1')).toBe(true);
  });
});
