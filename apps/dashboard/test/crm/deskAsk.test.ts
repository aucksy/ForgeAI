/**
 * R-1082 (change 1b, tasks 3.1, 3.2 and 3.4; build answer D): the desk request on an enquiry, Today's "Members not on
 * your list" rows as a pure view-model (by role, offline, old record, same name, in use), the claim rule copy, the two
 * saves, and the card's wiring and words (source text: the dashboard has no render tests).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import {
  LATE_SAVE_WORDS,
  askSaveError,
  changeNumberOnRecord,
  claimRecentOk,
  closeAsNotMember,
  deskAskBeforeSave,
  deskAskOf,
  deskAskRow,
  markEnquiryJoined,
  markJoinedLater,
  nameKey,
  notesWithLine,
  numberChangeNote,
  recordInUse,
  sameNameOthers,
  waitingDeskAsks,
  type AppMemberLite,
} from '../../src/crm/logic/deskAsk';
import { openDeskAskIds } from '../../src/crm/logic/needsYou';
import { hasSelfJoinBlock } from '../../src/crm/logic/selfJoin';
import type { Enquiry, EnquiryPatch, Member, Membership } from '../../src/crm/types';

const SRC = (p: string) => readFileSync(fileURLToPath(new URL(`../../src/crm/${p}`, import.meta.url)), 'utf8');

const TODAY = '2026-12-18';
const NOW = Date.parse('2026-12-18T10:00:00+05:30');
const DAY = 24 * 60 * 60 * 1000;

const ASK = { at: NOW - 60_000, appMember: 'am-1', name: 'Sita Sharma', oldRecord: null };

const enquiry = (over: Partial<Enquiry> = {}): Enquiry =>
  ({
    id: 'ask-1',
    gymId: 'g',
    name: 'Sita Sharma',
    phone: '+919876543210',
    interest: 'Says they are a member. Their number is not on your list.',
    followUpOn: TODAY,
    status: 'open',
    memberId: null,
    deskAsk: ASK,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  }) as Enquiry;

const member = (over: Partial<Member> = {}): Member =>
  ({
    id: 'm-1',
    gymId: 'g',
    fullName: 'Sita Sharma',
    phone: '+919123456780',
    email: null,
    gender: null,
    dateOfBirth: null,
    address: null,
    emergencyName: null,
    emergencyPhone: null,
    joinedOn: '2025-01-10',
    photoUri: null,
    notes: null,
    archived: false,
    appUserId: null,
    createdAt: NOW - 400 * DAY,
    updatedAt: NOW,
    ...over,
  }) as Member;

const plan = (memberId: string, endsOn: string, over: Partial<Membership> = {}): Membership =>
  ({ id: `ms-${memberId}-${endsOn}`, gymId: 'g', memberId, planId: 'p', planName: 'Monthly', startsOn: '2024-01-01', endsOn, cancelled: false, ...over }) as Membership;

describe('deskAskOf: the block, read defensively', () => {
  it('missing or damaged: null', () => {
    expect(deskAskOf(enquiry({ deskAsk: undefined }))).toBeNull();
    expect(deskAskOf(enquiry({ deskAsk: null }))).toBeNull();
    expect(deskAskOf(enquiry({ deskAsk: 'x' as never }))).toBeNull();
    expect(deskAskOf(enquiry({ deskAsk: { appMember: 'am-1' } as never }))).toBeNull();
    expect(deskAskOf(enquiry({ deskAsk: { at: -5 } as never }))).toBeNull();
  });
  it('after the 30-day tidy (no app member, no name) it still reads', () => {
    expect(deskAskOf(enquiry({ deskAsk: { at: 5 } as never }))).toEqual({ at: 5, appMember: null, name: null, oldRecord: null });
  });
});

describe('waitingDeskAsks', () => {
  it('open ones with the block, newest first; closed, typed and "Become a member" ones are left out', () => {
    const rows = waitingDeskAsks([
      enquiry({ id: 'a', deskAsk: { ...ASK, at: 1 } }),
      enquiry({ id: 'b', deskAsk: { ...ASK, at: 3 } }),
      enquiry({ id: 'c', status: 'lost' }),
      enquiry({ id: 'd', deskAsk: null }),
      enquiry({ id: 'e', selfJoin: { v: 1, planId: 'p', planName: 'Monthly', priceP: 1, totalP: 1, startsOn: TODAY, at: 9 } as never }),
    ]);
    expect(rows.map((r) => r.enquiry.id)).toEqual(['b', 'a']);
    expect(waitingDeskAsks(undefined)).toEqual([]);
  });
});

describe('sameNameOthers', () => {
  it('same first and last name with another number; case and extra spaces ignored', () => {
    expect(nameKey('  sita  SHARMA ')).toBe('sita|sharma');
    expect(sameNameOthers([member()], enquiry({ name: 'sita  SHARMA' })).map((m) => m.id)).toEqual(['m-1']);
  });
  it('the same number, an archived record, another name: excluded; at most 3', () => {
    expect(sameNameOthers([member({ phone: '+919876543210' })], enquiry())).toEqual([]);
    expect(sameNameOthers([member({ archived: true })], enquiry())).toEqual([]);
    expect(sameNameOthers([member({ fullName: 'Sita Verma' })], enquiry())).toEqual([]);
    const many = [1, 2, 3, 4].map((n) => member({ id: `m-${n}`, phone: `+91912345678${n}` }));
    expect(sameNameOthers(many, enquiry())).toHaveLength(3);
  });
});

describe('claimRecentOk: the copy of 0133 _claim_recent_ok', () => {
  it('a plan that ended within 12 months, or a later one: yes; over 12 months ago: no', () => {
    expect(claimRecentOk(member(), [plan('m-1', '2026-01-05')], TODAY, NOW)).toBe(true);
    expect(claimRecentOk(member(), [plan('m-1', '2025-12-18')], TODAY, NOW)).toBe(true);
    expect(claimRecentOk(member(), [plan('m-1', '2025-12-17')], TODAY, NOW)).toBe(false);
    expect(claimRecentOk(member(), [plan('m-1', '2027-01-05', { cancelled: true })], TODAY, NOW)).toBe(false);
  });
  it('no plan: added within 90 days; a pass member always', () => {
    expect(claimRecentOk(member({ createdAt: NOW - 10 * DAY }), [], TODAY, NOW)).toBe(true);
    expect(claimRecentOk(member({ createdAt: NOW - 100 * DAY }), [], TODAY, NOW)).toBe(false);
    expect(claimRecentOk(member({ passCompany: 'FITPASS' }), [], TODAY, NOW)).toBe(true);
  });
});

describe('recordInUse (review S2)', () => {
  it('an app account, an app member matched to it or holding its number, a poster number not declined', () => {
    expect(recordInUse(member({ appUserId: 'u' }), [], [])).toBe(true);
    expect(recordInUse(member(), [{ memberId: 'x', phone: null, rosterId: 'm-1' }], [])).toBe(true);
    expect(recordInUse(member(), [{ memberId: 'x', phone: '+91 91234 56780', rosterId: null }], [])).toBe(true);
    expect(recordInUse(member(), [], [{ rosterId: 'm-1', phone: '+919123456780', status: 'pending' }])).toBe(true);
    expect(recordInUse(member(), [], [{ rosterId: 'm-1', phone: '+919123456780', status: 'declined' }])).toBe(false);
    expect(recordInUse(member(), null, null)).toBe(false);
  });
  it('the asking member herself never counts', () => {
    expect(recordInUse(member(), [{ memberId: 'am-1', phone: null, rosterId: 'm-1' }], [], 'am-1')).toBe(false);
  });
});

describe('deskAskRow: what a row shows (the card\'s render tests, build answer D)', () => {
  // The app members list has been read (none): "Update number" needs a known list (review fix).
  const base = { members: [] as Member[], memberships: [] as Membership[], today: TODAY, nowMs: NOW, role: 'owner' as const, offline: false, appMembers: [] as AppMemberLite[] };
  const row = (e = enquiry()) => waitingDeskAsks([e])[0]!;

  it('a plain request: Add as member, no same-name line', () => {
    const v = deskAskRow({ ...base, row: row() });
    expect(v.showAdd).toBe(true);
    expect(v.oldRecord).toBeNull();
    expect(v.sameName).toEqual([]);
    expect(v.buttonsOff).toBe(false);
  });
  it('old record: no Add as member, the record and its plan', () => {
    const old = member({ id: 'old-1', phone: '+919876543210' });
    const v = deskAskRow({ ...base, members: [old], memberships: [plan('old-1', '2024-06-30')], row: row(enquiry({ deskAsk: { ...ASK, oldRecord: 'old-1' } })) });
    expect(v.showAdd).toBe(false);
    expect(v.oldRecord?.id).toBe('old-1');
    expect(v.oldRecordPlan).toEqual({ kind: 'ended', planName: 'Monthly', endsOn: '2024-06-30' });
  });
  it('same name, owner: Update number under the claim rule, Open record when refused, nothing when in use', () => {
    const recent = deskAskRow({ ...base, members: [member()], memberships: [plan('m-1', '2026-11-30')], row: row() });
    expect(recent.sameName.map((s) => s.action)).toEqual(['update']);
    const old = deskAskRow({ ...base, members: [member()], memberships: [plan('m-1', '2024-11-30')], row: row() });
    expect(old.sameName.map((s) => s.action)).toEqual(['open']);
    const used = deskAskRow({ ...base, members: [member({ appUserId: 'u' })], memberships: [plan('m-1', '2026-11-30')], row: row() });
    expect(used.sameName.map((s) => [s.action, s.inUse])).toEqual([[null, true]]);
  });
  it('same name, desk (staff, trainers too: build answer A1): the line without any button', () => {
    const v = deskAskRow({ ...base, role: 'staff', members: [member()], memberships: [plan('m-1', '2026-11-30')], row: row() });
    expect(v.sameName).toHaveLength(1);
    expect(v.sameName[0]!.action).toBeNull();
    expect(v.showAdd).toBe(true);
  });
  it('offline: the buttons are off', () => {
    expect(deskAskRow({ ...base, offline: true, row: row() }).buttonsOff).toBe(true);
  });
  it('review fix: app members not known yet (loading, failed read, cloud off): no Update number; a known empty list: Update number', () => {
    const at = (appMembers: AppMemberLite[] | null | undefined) =>
      deskAskRow({ ...base, members: [member()], memberships: [plan('m-1', '2026-11-30')], row: row(), appMembers, linkRows: [] }).sameName.map((s) => s.action);
    expect(at(undefined)).toEqual([null]);
    expect(at(null)).toEqual([null]);
    expect(at([])).toEqual(['update']);
    expect(at([{ memberId: 'x', phone: null, rosterId: 'm-1' }])).toEqual([null]);
  });
  it('review item 8: Update number only when the record passes the claim rule the server checks (0167 -> _claim_recent_ok)', () => {
    const at = (memberships: Membership[], over: Partial<Member> = {}) =>
      deskAskRow({ ...base, members: [member(over)], memberships, row: row(), appMembers: [] }).sameName[0]!.action;
    expect(at([plan('m-1', '2025-12-18')])).toBe('update'); // ended exactly 12 months ago
    expect(at([plan('m-1', '2025-12-17')])).toBe('open'); // a day older: the server would not link her
    expect(at([plan('m-1', '2027-03-01', { cancelled: true })])).toBe('open'); // only a cancelled plan, old record
    expect(at([], { passCompany: 'FITPASS' })).toBe('update');
  });
});

describe('review fix: one rule for "also has a Become a member request"', () => {
  it('a damaged selfJoin block (an object without a readable plan) keeps the request off the card, as the server does', () => {
    const damaged = enquiry({ selfJoin: { at: 5 } as never });
    expect(hasSelfJoinBlock(damaged)).toBe(true);
    expect(waitingDeskAsks([damaged])).toEqual([]);
    expect(openDeskAskIds([damaged])).toEqual([]);
    expect(hasSelfJoinBlock(enquiry({ selfJoin: 'x' as never }))).toBe(false);
    expect(hasSelfJoinBlock(enquiry({ selfJoin: [] as never }))).toBe(false);
    expect(hasSelfJoinBlock(enquiry({ selfJoin: null as never }))).toBe(false);
    // A truthy non-object is NOT a join request: the card and "Needs you" still show the desk request.
    const odd = enquiry({ selfJoin: 'x' as never });
    expect(waitingDeskAsks([odd]).map((r) => r.enquiry.id)).toEqual(['ask-1']);
    expect(openDeskAskIds([odd])).toEqual(['ask-1']);
  });
});

describe('the saves', () => {
  function fakeStore(status: Enquiry['status'] = 'open') {
    const calls: [string, string, unknown][] = [];
    let open = status === 'open';
    return {
      calls,
      closeNow: () => (open = false),
      saves: {
        updateEnquiry: async (id: string, patch: EnquiryPatch) => {
          calls.push(['enquiry', id, patch]);
          if (patch.onlyIfOpen && !open) throw new Error('ALREADY_DONE: Another desk already approved or declined this request.');
          if (patch.status && patch.status !== 'open') open = false;
        },
        updateMember: async (id: string, patch: unknown) => {
          calls.push(['member', id, patch]);
        },
      },
    };
  }
  const NOTE = 'Number changed from +91 91234 56780 on 18 Dec 2026 after a request from the member app.';

  it('Change number: checked first, then the number and the note, then joined to the record', async () => {
    const s = fakeStore();
    await changeNumberOnRecord(s.saves, { enquiry: enquiry(), record: member({ notes: 'Morning batch' }), noteLine: NOTE });
    expect(s.calls).toEqual([
      ['enquiry', 'ask-1', { onlyIfOpen: true }],
      ['member', 'm-1', { phone: '+919876543210', notes: `Morning batch\n${NOTE}` }],
      ['enquiry', 'ask-1', { status: 'joined', memberId: 'm-1', onlyIfOpen: true }],
    ]);
    expect(notesWithLine(null, NOTE)).toBe(NOTE);
  });
  it('someone else acted first: refused before the number changes', async () => {
    const s = fakeStore('lost');
    await expect(changeNumberOnRecord(s.saves, { enquiry: enquiry(), record: member(), noteLine: NOTE })).rejects.toThrow(/^ALREADY_DONE/);
    expect(s.calls.filter((c) => c[0] === 'member')).toEqual([]);
  });
  it('the server closed the request after the number change (design E3): done, not an error', async () => {
    const s = fakeStore();
    const saves = { ...s.saves, updateMember: async (id: string, patch: unknown) => (s.calls.push(['member', id, patch]), s.closeNow()) };
    await expect(changeNumberOnRecord(saves, { enquiry: enquiry(), record: member(), noteLine: NOTE })).resolves.toBeUndefined();
  });
  it('review fix: the number-change note is the spec\'s English line, whatever the desk\'s language', () => {
    expect(numberChangeNote('+91 91234 56780', '18 Dec 2026')).toBe(NOTE);
    // The card stores this line, never the translated one.
    const card = SRC('ui/DeskAskCard.tsx');
    expect(card).toContain('noteLine: numberChangeNote(formatPhone(record.phone), formatDay(today))');
    expect(card).not.toContain("t('Number changed from");
  });
  it('review fix: "Add as member" for a desk request is refused before saving when another desk closed it', async () => {
    const s = fakeStore();
    const before = deskAskBeforeSave(s.saves, enquiry());
    expect(before).toBeTypeOf('function');
    await expect(before!()).resolves.toBeUndefined();
    s.closeNow(); // desk A closed the request while desk B's form was open
    await expect(before!()).rejects.toThrow(/^ALREADY_DONE/);
    // A typed enquiry (no desk request) saves as before: no check.
    expect(deskAskBeforeSave(s.saves, enquiry({ deskAsk: null }))).toBeUndefined();
  });
  it('review fix: after the save, a desk request is joined only while open; closed by the server itself is done', async () => {
    const s = fakeStore();
    await markEnquiryJoined(s.saves, enquiry(), 'm-9');
    expect(s.calls).toEqual([['enquiry', 'ask-1', { status: 'joined', memberId: 'm-9', onlyIfOpen: true }]]);
    const closed = fakeStore('lost');
    await expect(markEnquiryJoined(closed.saves, enquiry(), 'm-9')).resolves.toBeUndefined();
    const typed = fakeStore('lost');
    await markEnquiryJoined(typed.saves, enquiry({ deskAsk: null }), 'm-9');
    expect(typed.calls).toEqual([['enquiry', 'ask-1', { status: 'joined', memberId: 'm-9' }]]);
  });
  it('R-1191: no internet at "Done": the request is marked joined by itself later; a refusal ends the tries', async () => {
    const off = (e: unknown) => e instanceof Error && e.message === 'off';
    const waits: number[] = [];
    const wait = async (ms: number) => void waits.push(ms);
    let n = 0;
    const third = async () => {
      n += 1;
      if (n < 3) throw new Error('off');
    };
    await expect(markJoinedLater(third, off, wait)).resolves.toBe(true);
    expect([n, waits]).toEqual([3, [10_000, 10_000, 10_000]]);
    await expect(markJoinedLater(async () => { throw new Error('ALREADY_DONE'); }, off, wait)).resolves.toBe(false);
    waits.length = 0;
    await expect(markJoinedLater(async () => { throw new Error('off'); }, off, wait)).resolves.toBe(false);
    expect(waits).toHaveLength(360); // one hour, then it stops
  });
  it('Close request: the usual decline with no reason and no note, only while open', async () => {
    const s = fakeStore();
    await closeAsNotMember(s.saves, { enquiry: enquiry(), nowMs: NOW, byName: 'Sunita' });
    expect(s.calls[0]![2]).toEqual({ status: 'lost', lostReason: null, declined: { reason: null, note: null, at: NOW, byName: 'Sunita', gaveBackP: null }, onlyIfOpen: true });
    await expect(closeAsNotMember(s.saves, { enquiry: enquiry(), nowMs: NOW, byName: null })).rejects.toThrow(/^ALREADY_DONE/);
  });
});

describe('the card on Today (source text)', () => {
  const card = SRC('ui/DeskAskCard.tsx');
  const today = SRC('ui/screens/Today.tsx');

  it('sits right below "Joined online" in its own section the bell scrolls to', () => {
    const joined = today.indexOf('<JoinedOnlineCard open={joinToOpen} show={joinToShow} />');
    const desk = today.indexOf('<div id="needs-desk-asks">');
    expect(joined).toBeGreaterThan(0);
    expect(desk).toBeGreaterThan(joined);
    expect(today.indexOf('<DeskAskCard open={deskToOpen} />')).toBeGreaterThan(desk);
  });
  it('is hidden when nobody waits, and has its test names', () => {
    // Review fix: hidden once the last row has gone, even with a "Someone else already handled" line or an error,
    // and that line is cleared so it never comes back with the next request. R-1189 (D7): only the line that says what
    // the desk's own answer did keeps the card, with its title, when no row is left.
    expect(card).toContain('const noRows = rows.length === 0;');
    expect(card).toContain('if (noRows && !making && !result) return null;');
    expect(card).toMatch(/if \(noRows\) \{\s*setError\(null\);\s*setNotice\(null\);/);
    expect(card).toContain('{!noRows || result ? (');
    expect(card).not.toContain('rows.length > 0 || error || notice');
    for (const id of ['desk-ask-card', 'desk-ask-row', 'desk-ask-add', 'desk-ask-open-record', 'desk-ask-same-name', 'desk-ask-update-number', 'desk-ask-same-open', 'desk-ask-close', 'desk-ask-change-confirm', 'desk-ask-change-keep', 'desk-ask-close-confirm', 'desk-ask-close-keep']) {
      expect(card, id).toContain(`data-testid="${id}"`);
    }
  });
  it('R-1189: a good answer says what happened; any tap in the card takes the line away', () => {
    expect(card).toMatch(/await save\(\);\s*setConfirm\(null\);\s*onSaved\(said\);/);
    expect(card).toContain("askResult('changed', row.enquiry.name)");
    expect(card).toContain("askResult('closed', row.enquiry.name)");
    expect(card).toContain('data-testid="desk-ask-result"');
    expect(card).toContain('<div data-testid="desk-ask-card" onClickCapture={() => setResult(null)}>');
    expect(card.match(/setResult\(/g)).toHaveLength(2);
  });
  it('the owner-only button follows the role, saves through the store, and someone else acting shows its line', () => {
    expect(card).toContain('const role = useRole();');
    expect(card).toContain('changeNumberOnRecord(');
    expect(card).toContain('closeAsNotMember(');
    expect(card).toContain("if (isAlreadyDone(e)) onHandledElsewhere();");
    expect(card).toContain("t('Someone else already handled this request.')");
    expect(card).toContain('onError(t(askSaveError(e)))');
    expect(card).toContain("t('You are offline. These buttons work when you are back online.')");
    expect(card).toContain('<MakeMemberFlow');
    // "Add as member" marks the number verified in the one member form.
    expect(SRC('ui/screens/Enquiries.tsx')).toContain('phoneChecked: deskAskOf(enquiry) !== null');
  });
  it('R-1189: another change went through first: the card says to look at the screen, not to try again', () => {
    expect(askSaveError(new Error(LATE_SAVE_WORDS))).toBe(LATE_SAVE_WORDS);
    expect(HINGLISH[LATE_SAVE_WORDS]).toBeTruthy();
    for (const e of [new Error('500'), 'x', undefined]) expect(askSaveError(e)).toBe('We could not save your change. Please try again.');
    expect(SRC('data/cloud.ts').match(/new Error\(LATE_SAVE_WORDS\)/g)).toHaveLength(2);
  });
  it('the Hinglish twins the design gives, exactly', () => {
    expect(HINGLISH['Members not on your list']).toBe('Aapki list mein nahi hain');
    expect(HINGLISH['Add as member']).toBe('Member banao');
    expect(HINGLISH['Update number on this record']).toBe('Is record ka number badlo');
    expect(HINGLISH['Close as not a member']).toBe('Member nahi hai, band karo');
    expect(HINGLISH['Change number']).toBe('Number badlo');
    expect(HINGLISH['Close request']).toBe('Request band karo');
    expect(HINGLISH['Keep old number']).toBe('Purana number rakho');
    expect(HINGLISH['Says they are a member']).toBe('Kehte hain ki member hain');
  });
});
