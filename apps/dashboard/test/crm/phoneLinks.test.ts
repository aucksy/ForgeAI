/**
 * 0048 (R-287): "Numbers to confirm" on Today. Reading the server, the words, the card staying hidden
 * until the server has 0048, and the card sitting on Today.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const callMock = vi.fn();
vi.mock('../../src/crm/shop/api', () => ({ call: (...a: unknown[]) => callMock(...a) }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));

import {
  linkErrorWords,
  linkQuestion,
  linkWho,
  pendingLinks,
  PHONE_LINK_WORDS,
  phoneLinkRowFrom,
  phoneLinkRowsFrom,
  type PhoneLinkRow,
} from '../../src/crm/logic/phoneLinks';
import { decidePhoneLink, listPhoneLinks, phoneLinkServer, resetPhoneLinksForTest } from '../../src/crm/shop/phoneLinkApi';
import * as links from '../../src/crm/logic/phoneLinks';

const row = (over: Partial<PhoneLinkRow> = {}): PhoneLinkRow => ({
  id: 'l1', rosterId: 'mem_1', phone: '+919829048001', status: 'pending', memberName: 'Asha Verma', appName: 'Asha app',
  createdAt: 10, decidedAt: null, decidedBy: null, ...over,
});

describe('reading the server', () => {
  it('keeps the rows it can read', () => {
    const rows = phoneLinkRowsFrom([
      { id: 'a', rosterId: 'm1', phone: '+919829048001', status: 'pending', memberName: 'Asha Verma', appName: 'Asha', createdAt: 5 },
      { id: 'b', rosterId: 'm2', phone: '+919829048002', status: 'approved', memberName: '', appName: null, createdAt: 1, decidedAt: 9, decidedBy: 'Ravi' },
      { id: 'c', rosterId: 'm3', phone: '+919829048003', status: 'maybe' },
      { id: 'd', phone: '+919829048004', status: 'pending' },
      { id: 'e', rosterId: 'm5', status: 'pending' },
      'junk',
      null,
    ]);
    expect(rows.map((r) => r.id)).toEqual(['a', 'b']);
    expect(rows[0]).toMatchObject({ memberName: 'Asha Verma', appName: 'Asha', createdAt: 5, decidedAt: null, decidedBy: null });
    expect(rows[1]).toMatchObject({ memberName: 'A member', appName: '', decidedAt: 9, decidedBy: 'Ravi' });
    expect(phoneLinkRowsFrom(null)).toEqual([]);
    expect(phoneLinkRowsFrom({ id: 'a' })).toEqual([]);
    expect(phoneLinkRowFrom([])).toBeNull();
  });

  it('the card shows only the ones still waiting, oldest first', () => {
    const rows = [row({ id: 'new', createdAt: 30 }), row({ id: 'done', status: 'approved', createdAt: 1 }), row({ id: 'old', createdAt: 20 }), row({ id: 'no', status: 'declined' })];
    expect(pendingLinks(rows).map((r) => r.id)).toEqual(['old', 'new']);
    expect(pendingLinks([])).toEqual([]);
  });
});

describe('the words', () => {
  it('says who, the number, and asks plainly', () => {
    expect(linkWho(row())).toBe('Asha Verma · +91 98290 48001');
    expect(linkQuestion(row())).toBe('The app user “Asha app” typed this number at check-in. Is it their number?');
    expect(linkQuestion(row({ appName: '' }))).toBe('Someone in the app typed this number at check-in. Is it their number?');
    expect(PHONE_LINK_WORDS.title).toBe('Numbers to confirm');
    expect(PHONE_LINK_WORDS.yes).toBe('Yes, it’s theirs');
    expect(PHONE_LINK_WORDS.no).toBe('No');
    expect(PHONE_LINK_WORDS.why).toContain('someone else’s number');
  });

  it('R-653 (Q3 = A): the desk says yes only with the member there, and the line quotes what the app shows them', () => {
    expect(PHONE_LINK_WORDS.why).toContain('Tap “Yes, it’s theirs” only when the member is at the desk with you.');
    expect(PHONE_LINK_WORDS.why).toContain('Not at the desk? Leave it for later.');
    const quoted = /“(go to the front desk[^”]*)”/.exec(PHONE_LINK_WORDS.why)?.[1];
    expect(quoted).toBeTruthy();
    // The member app's own words on that check-in (apps/mobile/src/shop/checkIn.ts, DESK_CHECK).
    const app = readFileSync(fileURLToPath(new URL('../../../mobile/src/shop/checkIn.ts', import.meta.url)), 'utf8');
    expect(app).toContain(quoted!);
  });

  it('turns the server’s refusals into plain words', () => {
    expect(linkErrorWords(new Error('ALREADY_DECIDED'))).toContain('already answered');
    expect(linkErrorWords({ message: 'GONE' })).toContain('no longer there');
    expect(linkErrorWords('SUSPENDED')).toContain('on hold');
    expect(linkErrorWords(new Error('BAD_KEY'))).toContain('signed out');
    expect(linkErrorWords(new Error('INVALID'))).toBe(PHONE_LINK_WORDS.failed);
    expect(linkErrorWords(new TypeError('Failed to fetch'))).toBe(PHONE_LINK_WORDS.failed);
  });

  it('never uses the words members must not see', () => {
    const all = [...Object.values(PHONE_LINK_WORDS), linkQuestion(row()), linkQuestion(row({ appName: '' }))];
    expect(all.filter((s) => /\b(volume|PR|session)\b/i.test(s))).toEqual([]);
  });
});

describe('the server calls', () => {
  beforeEach(() => {
    callMock.mockReset();
    resetPhoneLinksForTest();
  });
  afterEach(() => vi.restoreAllMocks());

  it('reads the list with the key', async () => {
    callMock.mockResolvedValueOnce([{ id: 'a', rosterId: 'm1', phone: '+919829048001', status: 'pending' }]);
    const r = await listPhoneLinks('k1');
    expect(callMock).toHaveBeenCalledWith('owner_phone_links', { p_key: 'k1' });
    expect(r).not.toBe('missing');
    expect((r as PhoneLinkRow[]).map((x) => x.id)).toEqual(['a']);
    expect(phoneLinkServer()).toBe('yes');
  });

  it('before 0048 is live: hidden quietly, and not asked again', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    callMock.mockRejectedValueOnce({ code: 'PGRST202', message: 'Could not find the function public.owner_phone_links(p_key)' });
    expect(await listPhoneLinks('k1')).toBe('missing');
    expect(phoneLinkServer()).toBe('no');
    expect(await listPhoneLinks('k1')).toBe('missing');
    expect(callMock).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('any other failure is thrown and asked again next time', async () => {
    callMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(listPhoneLinks('k1')).rejects.toThrow('Failed to fetch');
    expect(phoneLinkServer()).toBe('unknown');
    callMock.mockResolvedValueOnce([]);
    expect(await listPhoneLinks('k1')).toEqual([]);
  });

  it('sends the desk’s yes or no', async () => {
    callMock.mockResolvedValue({ id: 'l1', status: 'approved' });
    await decidePhoneLink('k1', 'l1', 'approved');
    await decidePhoneLink('k1', 'l1', 'declined');
    expect(callMock.mock.calls).toEqual([
      ['owner_decide_phone_link', { p_key: 'k1', p_link: 'l1', p_decision: 'approved' }],
      ['owner_decide_phone_link', { p_key: 'k1', p_link: 'l1', p_decision: 'declined' }],
    ]);
  });
});

describe('the card', () => {
  const src = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

  it('sits on Today, after the app requests', () => {
    const today = src('../../src/crm/ui/screens/Today.tsx');
    expect(today).toContain('<PhoneLinksCard />');
    expect(today.indexOf('<PhoneLinksCard />')).toBeGreaterThan(today.indexOf('<PlanRequestsCard />'));
  });

  it('shows pending ones only, hides itself when there are none, and is read again with Today', () => {
    const card = src('../../src/crm/ui/PhoneLinksCard.tsx');
    expect(card).toContain('pendingLinks(linkRows)');
    expect(card).toContain("if (!key || !rows || rows.length === 0) return null;");
    // R-522: the rows come from "Needs you" (read there once a minute, only while the tab is in view): no poll of its own.
    expect(card).toContain('useNeedsYou()');
    expect(card).not.toContain('usePoll(');
    // R-539: the poll runs the normal look (not the full Refresh read), only while the tab is in view, once a minute.
    const needs = src('../../src/crm/ui/NeedsYou.tsx');
    expect(needs).toMatch(/startVisiblePoll\(async \(\) => \{\s*await look\(\);\s*\}, NEEDS_POLL_MS\)/);
    expect(needs.match(/startVisiblePoll\(/g)).toHaveLength(1);
    expect(needs).not.toMatch(/setInterval\(/);
    expect(src('../../src/crm/logic/needsPoll.ts')).toContain('export const NEEDS_POLL_MS = 60_000;');
    // Owner and desk alike: no role check.
    expect(card).not.toMatch(/useRole|canEdit|role ===/);
  });

  it('the server file answers what the card reads', () => {
    const sql = src('../../../../supabase/migrations/0048_security_fixes.sql');
    for (const k of ["'id'", "'rosterId'", "'phone'", "'status'", "'memberName'", "'appName'", "'createdAt'", "'decidedAt'", "'decidedBy'"]) {
      expect(sql).toContain(k);
    }
    expect(sql).toMatch(/owner_decide_phone_link\(p_key text, p_link uuid, p_decision text\)/);
  });
});

// R-687 round 5 (item 19f, 30 Nov 2026): a member who checks in at the poster is sent to the desk, and the desk's Yes
// only stored the number, so that first trip was never a visit ("Last visit: never"). Now the Yes also checks them
// in for today (the desk's own check-in, one per member per day); a No records nothing.
type Answer = (
  r: Pick<PhoneLinkRow, 'id' | 'rosterId'>,
  decision: 'approved' | 'declined',
  deps: { decide: (id: string, d: 'approved' | 'declined') => Promise<unknown>; checkIn: (memberId: string) => Promise<void> },
) => Promise<void>;
const answer = (): Answer => {
  const f = (links as unknown as Record<string, unknown>).answerPhoneLink;
  if (typeof f !== 'function') throw new Error('answerPhoneLink is missing');
  return f as Answer;
};

describe('round 5: the desk’s Yes counts today’s visit', () => {
  it.fails('Yes: the number is stored first, then the member is checked in once, for their own id', async () => {
    const order: string[] = [];
    const decide = vi.fn(async (id: string, d: string) => void order.push(`decide ${id} ${d}`));
    const checkIn = vi.fn(async (m: string) => void order.push(`checkIn ${m}`));
    await answer()(row(), 'approved', { decide, checkIn });
    expect(order).toEqual(['decide l1 approved', 'checkIn mem_1']);
  });

  it.fails('No: the answer is stored and nobody is checked in', async () => {
    const decide = vi.fn(async () => undefined);
    const checkIn = vi.fn(async () => undefined);
    await answer()(row(), 'declined', { decide, checkIn });
    expect(decide).toHaveBeenCalledWith('l1', 'declined');
    expect(checkIn).not.toHaveBeenCalled();
  });

  it.fails('a Yes the server refuses (someone already answered) checks nobody in, and the error reaches the card', async () => {
    const checkIn = vi.fn(async () => undefined);
    await expect(
      answer()(row(), 'approved', { decide: async () => { throw new Error('ALREADY_DECIDED'); }, checkIn }),
    ).rejects.toThrow('ALREADY_DECIDED');
    expect(checkIn).not.toHaveBeenCalled();
  });

  it.fails('a check-in that fails after the Yes leaves the Yes standing (logged, no error line for the desk)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await expect(
        answer()(row(), 'approved', { decide: async () => undefined, checkIn: async () => { throw new Error('offline'); } }),
      ).resolves.toBeUndefined();
      expect(warn).toHaveBeenCalledWith('[ForgeErr] numbers to confirm: check-in', expect.any(Error));
    } finally {
      warn.mockRestore();
    }
  });

  it.fails('the card answers through it, checking in with the desk’s own check-in (source app, as the poster does)', () => {
    const card = readFileSync(fileURLToPath(new URL('../../src/crm/ui/PhoneLinksCard.tsx', import.meta.url)), 'utf8');
    expect(card).toContain('answerPhoneLink(r, decision,');
    expect(card).toContain("checkIn(m, 'app')");
    expect(card).toContain('useCrm()');
    // No new words on the card.
    expect(card).not.toMatch(/Checked in|checked in today/);
  });
});
