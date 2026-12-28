/**
 * R-1403 (plan desk-types-the-code): the card "MettleUp’s WhatsApp is not working now" on Today. Here: what the boxes send,
 * what each answer becomes, when Today asks whether the card may show, and the line "Number verified at the desk by Meera".
 * The card itself in a browser: e2e/desk-code-uat.spec.mjs. The server: deploy/panel/deskCode.test.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ALL_OFF, askSwitchesIfOlder, checkPagesOpen, setSwitchesForTests, switchesFrom, switchesNow, TODAY_GAP_MS } from '../../src/crm/gympage/pagesOpen';
import { confirmDeskCode, DESK_CODE_ERRORS, deskCodeAnswerFrom, deskCodeErrorWords, deskCodeInput, deskPeopleLines } from '../../src/crm/logic/deskCode';
import { appMemberFromRow, splitAppMembers } from '../../src/crm/shop/logic';
import type { MemberView } from '../../src/crm/types';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('the two boxes', () => {
  it('takes the number and the code as people type them', () => {
    expect(deskCodeInput('98290 11003', '123 456')).toEqual({ phone: '9829011003', code: '123456' });
    expect(deskCodeInput('+91 98290 11003', ' 123456 ')).toEqual({ phone: '9829011003', code: '123456' });
  });
  it('is not complete with a short number, a short or long code, or a gym code', () => {
    expect(deskCodeInput('98290 1100', '123456').phone).toBeNull();
    for (const c of ['', '12345', '1234567', 'QA0002', '12345a']) expect(deskCodeInput('9829011003', c).code, c).toBeNull();
  });
});

describe('the answers of POST /api/desk-code', () => {
  it('a yes has the name', () => {
    expect(deskCodeAnswerFrom({ ok: true, name: 'Asha Verma' })).toEqual({ ok: true, name: 'Asha Verma' });
  });
  it('two people: the list, without broken rows; with nobody to pick it is a failed answer', () => {
    const people = [{ id: 'a', name: 'Asha' }, { id: 'b', name: 'Rohan' }];
    expect(deskCodeAnswerFrom({ error: 'WHO', people: [...people, { id: 1 }, null] })).toEqual({ ok: false, error: 'WHO', people, id: null });
    expect(deskCodeAnswerFrom({ error: 'WHO', people: [] })).toMatchObject({ error: 'FAILED' });
  });
  it('an ended plan brings the id for "Open member"', () => {
    expect(deskCodeAnswerFrom({ error: 'OLD', id: 'm1', name: 'Asha' })).toEqual({ ok: false, error: 'OLD', people: [], id: 'm1' });
  });
  it('an answer that is no answer is a failed one', () => {
    for (const raw of [null, undefined, 'x', [], {}, { ok: 'true' }]) expect(deskCodeAnswerFrom(raw)).toMatchObject({ ok: false, error: 'FAILED' });
  });
  it('each word of the server has its own line, and an unknown word says "try again"', () => {
    const words = ['OFF', 'PAUSED', 'TOO_MANY', 'LATER', 'NO_MATCH', 'WRONG_PAGE', 'NOT_ON_LIST', 'IN_USE', 'OLD', 'FAILED'];
    expect(Object.keys(DESK_CODE_ERRORS).sort()).toEqual([...words].sort());
    expect(new Set(words.map(deskCodeErrorWords)).size).toBe(words.length);
    for (const w of ['BAD_REQUEST', 'NEW_WORD', 'toString']) expect(deskCodeErrorWords(w), w).toBe(DESK_CODE_ERRORS.FAILED);
  });
  it('near "WhatsApp" the card says "verify", never "check"', () => {
    for (const line of Object.values(DESK_CODE_ERRORS)) expect(line).not.toMatch(/\bcheck/i);
  });
});

describe('the call', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it('sends the sign-in, the number and the code; the person only after a tap on a name', async () => {
    const sent: unknown[] = [];
    const server = (async (url: string, init: RequestInit) => {
      sent.push([url, init.method, JSON.parse(String(init.body))]);
      return json({ ok: true, name: 'Asha' });
    }) as unknown as typeof fetch;
    expect(await confirmDeskCode('key-1', '9829011003', '123456', undefined, server)).toEqual({ ok: true, name: 'Asha' });
    await confirmDeskCode('key-1', '9829011003', '123456', 'p2', server);
    expect(sent).toEqual([
      ['/api/desk-code', 'POST', { key: 'key-1', phone: '9829011003', code: '123456' }],
      ['/api/desk-code', 'POST', { key: 'key-1', phone: '9829011003', code: '123456', person: 'p2' }],
    ]);
  });
  it('reads the word of an answer that is not 200, and no answer or a web page is FAILED', async () => {
    const say = (r: () => Response) => confirmDeskCode('k', '9829011003', '123456', undefined, (async () => r()) as unknown as typeof fetch);
    expect(await say(() => json({ error: 'SIGN_IN' }, 401))).toMatchObject({ error: 'SIGN_IN' });
    expect(await say(() => json({ error: 'FAILED' }, 503))).toMatchObject({ error: 'FAILED' });
    expect(await say(() => new Response('<!doctype html>', { status: 502 }))).toMatchObject({ error: 'FAILED' });
    expect(
      await say(() => {
        throw new TypeError('Failed to fetch');
      }),
    ).toMatchObject({ error: 'FAILED' });
  });
  it('writes no number, code or sign-in into the log', async () => {
    const lines: unknown[][] = [];
    vi.spyOn(console, 'warn').mockImplementation((...a) => void lines.push(a));
    await confirmDeskCode('key-1', '9829011003', '123456', undefined, (async () => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch);
    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines)).not.toMatch(/9829011003|123456|key-1/);
  });
});

describe('two people on one number', () => {
  const view = (id: string, planName: string | null, coversUntil: string | null, endsOn = coversUntil) =>
    ({ member: { id }, current: planName ? { planName, endsOn } : null, coversUntil }) as unknown as MemberView;
  const views = [view('a', 'Monthly', '2026-10-30'), view('b', 'Yearly', null, '2026-09-01'), view('c', null, null)];

  it('two names: the names are enough', () => {
    const lines = deskPeopleLines([{ id: 'a', name: 'Asha Verma' }, { id: 'b', name: 'Rohan Verma' }], views, '2026-10-17');
    expect(lines.map((l) => l.plan)).toEqual([null, null]);
  });
  it('the same name: each has the plan and its last day', () => {
    const lines = deskPeopleLines([{ id: 'a', name: 'Asha Verma' }, { id: 'b', name: 'asha verma ' }, { id: 'c', name: 'Asha Verma' }], views, '2026-10-17');
    expect(lines.map((l) => l.plan)).toEqual([
      { name: 'Monthly', endsOn: '2026-10-30', ended: false },
      { name: 'Yearly', endsOn: '2026-09-01', ended: true },
      { name: null, endsOn: null, ended: false },
    ]);
  });
});

describe('when the card may show (GET /api/switches)', () => {
  let asks = 0;
  let said: Record<string, unknown> = {};
  const server = (async () => {
    asks += 1;
    return json(said);
  }) as unknown as typeof fetch;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse('2026-12-28T10:00:00+05:30'));
    asks = 0;
    said = {};
    setSwitchesForTests(undefined);
  });
  afterEach(() => {
    setSwitchesForTests(undefined);
    vi.useRealTimers();
  });

  it('is closed until the server says exactly true: the closed door sends no word at all', async () => {
    expect(ALL_OFF.deskCode).toBe(false);
    for (const raw of [{}, null, { deskCode: 'true' }, { deskCode: 1 }, { gymPages: true }]) expect(switchesFrom(raw).deskCode).toBe(false);
    await checkPagesOpen(server);
    expect(switchesNow()?.deskCode).toBe(false);
  });
  it('opens and closes with the answer, also when no other switch changed', async () => {
    said = { deskCode: true };
    await checkPagesOpen(server);
    expect(switchesNow()?.deskCode).toBe(true);
    said = {};
    await checkPagesOpen(server);
    expect(switchesNow()?.deskCode).toBe(false);
  });
  it('Today asks when the last answer is 5 minutes old, not before', async () => {
    await askSwitchesIfOlder(TODAY_GAP_MS, server);
    expect(asks).toBe(1);
    vi.setSystemTime(Date.now() + TODAY_GAP_MS - 1000);
    await askSwitchesIfOlder(TODAY_GAP_MS, server);
    expect(asks).toBe(1);
    said = { deskCode: true };
    vi.setSystemTime(Date.now() + 1000);
    await askSwitchesIfOlder(TODAY_GAP_MS, server);
    expect(asks).toBe(2);
    expect(switchesNow()?.deskCode).toBe(true);
  });
});

describe('"Number verified at the desk by Meera" (owner_app_members, last column)', () => {
  const app = { member_id: 'app-1', name: 'Priya Shah', phone: '9829011003', roster_id: 'm1', joined_at: '2026-12-28T10:00:00Z', last_seen: '2026-12-28T10:00:00Z', orders: 0, spent_p: 0 };

  it('keeps the name of the person at the desk', () => {
    expect(appMemberFromRow({ ...app, confirmed_by: 'Meera Joshi' }).confirmedBy).toBe('Meera Joshi');
  });
  it('has no line for a member who verified with WhatsApp, and none from a server without the column', () => {
    for (const row of [app, { ...app, confirmed_by: null }, { ...app, confirmed_by: ' ' }, { ...app, confirmed_by: 7 }]) expect('confirmedBy' in appMemberFromRow(row)).toBe(false);
  });
  it('the page of the member on the list finds it', () => {
    const split = splitAppMembers([appMemberFromRow({ ...app, confirmed_by: 'Meera Joshi' })], [{ id: 'm1', phone: '+919829011003' }, { id: 'm2', phone: '+919829011004' }]);
    expect(split.byRosterId.get('m1')?.confirmedBy).toBe('Meera Joshi');
    expect(split.byRosterId.get('m2')).toBeUndefined();
  });
});
