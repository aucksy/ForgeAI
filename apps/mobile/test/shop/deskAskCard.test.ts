// 1b R-1082 (design E9, E11, E12, W9; task 2.6): the Gym tab's "My membership" card while her "Ask the desk to add
// me" request waits, after the desk closed it, and for a verified member. The app's tests have no screen renderer
// (open-from-build D), so the card's view (membershipView + shop/deskAskCard.ts) is tested directly and
// MembershipCard.tsx by its source. Scenarios: "Gym tab while waiting (owner's case F426)", "app killed while
// waiting", "still works: Gym tab for a verified member".
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { COME_BACK_WORDS } from '@/shop/comeBack';
import { pendingGymWords } from '@/onboarding/pendingGym';
import { DESK_DECLINED_WORDS, deskAskLines, deskAskWaiting, deskDeclinedButtons, deskTryAgainStep } from '@/shop/deskAskCard';
import { FRONT_DESK_WORDS } from '@/shop/frontDesk';
import { membershipFromRow, membershipToRow, membershipView, type MembershipAnswer } from '@/shop/membership';

const read = (rel: string): string => readFileSync(path.join(__dirname, '../../src', rel), 'utf8');
const GYM = 'Crispy Curves';

const waiting = membershipFromRow({ ok: false, error: 'NOT_ON_ROSTER', gymName: GYM, deskAsk: { at: 1_766_000_000_000 } })!;
const member: MembershipAnswer = {
  ok: true,
  gymName: GYM,
  memberName: 'Asha',
  day: '2026-12-18',
  current: { planName: 'Quarterly', startsOn: '2026-12-01', endsOn: '2027-02-28', ptSessions: 0, ptUsed: 0, trainer: null },
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 4,
};

describe('E12 Gym tab while her desk request waits (owner case F426)', () => {
  it('reads the server answer as waiting', () => {
    expect(waiting).toMatchObject({ ok: false, problem: 'NOT_ON_ROSTER', deskAsk: { at: 1_766_000_000_000 } });
    expect(deskAskWaiting(waiting)).toBe(true);
  });

  it('ONE card: the waiting title and line, no verify button, no desk button', () => {
    const v = membershipView(waiting);
    expect(v.title).toBe('Your request is with the Crispy Curves desk');
    expect(v.lines).toEqual(['We sent your name and number to the desk. You will see it here as soon as they reply.']);
    expect(v.action).toBeUndefined();
    expect(v.desk).toBeUndefined();
    expect(v.tone).toBe('none');
  });

  it('the buttons\' words are final: Refresh, Refreshing…, Use a different number (R-1103 #5)', () => {
    // Owner, 19 Dec 2026: "I went to the try again screen" on a request that WAS sent. A waiting request says Refresh.
    expect(COME_BACK_WORDS.refresh).toBe('Refresh');
    expect(COME_BACK_WORDS.refreshing).toBe('Refreshing…');
    expect(FRONT_DESK_WORDS.useAnother).toBe('Use a different number');
  });

  it('app killed while waiting: the kept copy keeps the request, so the next open shows the same card', () => {
    const kept = membershipFromRow(membershipToRow(waiting))!;
    expect(deskAskWaiting(kept)).toBe(true);
    expect(membershipView(kept).title).toBe('Your request is with the Crispy Curves desk');
  });
});

describe('E9 on the Gym tab: what "Try again" does with each answer', () => {
  it("'waiting' -> the not-yet line in place of the waiting line (the card stays)", () => {
    const s = deskTryAgainStep('waiting');
    expect(s).toEqual({ reload: false, line: 'The desk has not replied yet. You will see it here as soon as they do.' });
    expect(deskAskLines(waiting, membershipView(waiting).lines, s.line)).toEqual([s.line]);
  });

  it("'offline' -> the offline line; NEGATIVE: never a reload that would drop the card", () => {
    expect(deskTryAgainStep('offline')).toEqual({ reload: false, line: COME_BACK_WORDS.offline });
  });

  it("'in' (W9: the plan shows here), 'declined' (E11) and 'notSent' -> the card reads again", () => {
    for (const r of ['in', 'declined', 'notSent'] as const) expect(deskTryAgainStep(r)).toEqual({ reload: true, line: null });
  });

  it('a Try again line never replaces the lines of any other card', () => {
    const v = membershipView(member);
    expect(deskAskLines(member, v.lines, COME_BACK_WORDS.deskNotYet)).toEqual(v.lines);
    expect(deskAskLines(waiting, ['a'], null)).toEqual(['a']);
  });
});

describe('E11 the desk could not find her membership (Gym tab; build 18 Dec 2026: never a dead end)', () => {
  const FIRST = 'If you are already a member, talk to the front desk.';
  const FULL = 'If you are already a member, talk to the front desk. If you are new to Crispy Curves, tap “Become a member”.';
  const DESK = { deskPhone: '+919820012345', deskWhatsApp: true };
  const row = (extra: Record<string, unknown>) => membershipFromRow({ ok: false, error: 'NOT_ON_ROSTER', gymName: GYM, deskAskDeclined: true, ...extra })!;

  it('the gym takes members online + a desk number: the full line, "Become a member", the desk button, "Join a different gym"', () => {
    const a = row({ joinOpen: true, ...DESK });
    expect(deskAskWaiting(a)).toBe(false);
    const v = membershipView(a);
    expect(v.title).toBe('Crispy Curves could not find your membership');
    expect(v.lines).toEqual([FULL]);
    expect(v.desk).toEqual({ phone: '+919820012345', whatsApp: true });
    expect(v.deskWhy).toBe('declined');
    expect(v.action).toBeUndefined();
    expect(deskDeclinedButtons(a)).toEqual({ become: true, otherGym: true });
    expect(DESK_DECLINED_WORDS.verifyFirst).toBe('First, verify your number with WhatsApp.');
    expect(FRONT_DESK_WORDS.become).toBe('Become a member');
    expect(pendingGymWords(GYM).otherGym).toBe('Join a different gym');
  });

  it('the gym takes no members online + a desk number: only the first sentence, the desk button, "Join a different gym"; NEGATIVE: no "Become a member"', () => {
    const a = row({ joinOpen: false, ...DESK });
    const v = membershipView(a);
    expect(v.lines).toEqual([FIRST]);
    expect(v.desk).toEqual({ phone: '+919820012345', whatsApp: true });
    expect(deskDeclinedButtons(a)).toEqual({ become: false, otherGym: true });
    expect(v.lines.join(' ')).not.toContain('Become a member');
  });

  it('no online answer (the read failed, no kept copy says so, or an older server): treated as not online', () => {
    const a = row({ ...DESK });
    expect(a).not.toHaveProperty('joinOpen');
    expect(membershipView(a).lines).toEqual([FIRST]);
    expect(membershipView(a).desk).toEqual({ phone: '+919820012345', whatsApp: true });
    expect(deskDeclinedButtons(a)).toEqual({ become: false, otherGym: true });
    // A word that is not exactly true never opens it.
    expect(deskDeclinedButtons(row({ joinOpen: 'true' }))).toEqual({ become: false, otherGym: true });
  });

  it('no desk number and not online (owner rule: never a dead end): the first sentence and "Join a different gym" only', () => {
    const a = row({ joinOpen: false });
    const v = membershipView(a);
    expect(v.lines).toEqual([FIRST]);
    expect(v.desk).toBeUndefined();
    expect(deskDeclinedButtons(a)).toEqual({ become: false, otherGym: true });
  });

  it('kept on the phone: the online answer comes back the same with no signal (and is never written for other answers)', () => {
    const kept = membershipFromRow(membershipToRow(row({ joinOpen: true, ...DESK })))!;
    expect(deskDeclinedButtons(kept)).toEqual({ become: true, otherGym: true });
    expect(membershipView(kept).lines).toEqual([FULL]);
    expect(membershipToRow(waiting)).not.toHaveProperty('joinOpen');
  });

  it('NEGATIVE: every other card gets neither button', () => {
    for (const a of [waiting, member, { ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM } as MembershipAnswer, null]) {
      expect(deskDeclinedButtons(a)).toEqual({ become: false, otherGym: false });
    }
  });
});

describe('still works: the Gym tab for a verified member', () => {
  it('her plan, no desk-request buttons, no verify button', () => {
    expect(deskAskWaiting(member)).toBe(false);
    const v = membershipView(member);
    expect(v.title).toBe('Quarterly');
    expect(v.action).toBeUndefined();
  });

  it('NEGATIVE: other not-on-list answers are not the waiting card', () => {
    expect(deskAskWaiting({ ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM })).toBe(false);
    expect(deskAskWaiting({ ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM, joinWaiting: { planName: 'Monthly', startsOn: null } })).toBe(false);
    expect(deskAskWaiting({ ok: false, problem: 'NO_PHONE', gymName: GYM })).toBe(false);
    expect(deskAskWaiting(null)).toBe(false);
  });
});

describe('MembershipCard.tsx (source: no screen renderer in these tests)', () => {
  const c = read('shop/MembershipCard.tsx');

  it('the card and its buttons carry the test names the phone flows use', () => {
    expect(c).toContain("testID={deskWaiting ? 'gym-desk-ask-card' : undefined}");
    expect(c).toContain('testID="gym-desk-ask-try-again"');
    expect(c).toContain('testID="gym-desk-ask-other-number"');
    expect(c).toContain('const deskWaiting = deskAskWaiting(shown.answer);');
    expect(c).toMatch(/\{deskWaiting \? \(\s*<View/);
  });

  it('Refresh reads the request (apiDeskRead), says "Refreshing…" and is off while it runs; a second tap does nothing', () => {
    expect(c).toContain('deskTryAgainStep(await apiDeskRead(link.memberKey))');
    expect(c).toContain('label={deskReading ? COME_BACK_WORDS.refreshing : COME_BACK_WORDS.refresh}');
    expect(c).not.toContain('COME_BACK_WORDS.tryAgain');
    expect(c).toContain('disabled={deskReading}');
    expect(c).toMatch(/if \(deskBusy\.current\) return;/);
  });

  it('an answer that changes the card reads it again (W9: quiet, so no Workout tab card); its line shows in place of the waiting line', () => {
    expect(c).toContain('if (step.reload) setTries((n) => n + 1);');
    expect(c).toContain('asked.current.tries !== tries');
    expect(c).toContain('[link.memberId, link.memberKey, refreshKey, comeBacks, tries]');
    expect(c).toContain('deskAskLines(shown.answer, v.lines, deskLine).map(');
    expect(c).toContain('void keepMembership(link.memberId, answer, { quiet: true, stillMine })');
  });

  it('Use a different number: the verify screen at its number step, back to the Gym tab when found', () => {
    expect(c).toMatch(/const otherNumber = \(\): void => \{\s*tryAnotherNumber\(\);\s*router\.push\('\/verify-gym\?from=gym' as never\);/);
    expect(c).toContain('accessibilityLabel={FRONT_DESK_WORDS.useAnother}');
  });

  it('E11 build: "Become a member" (gym-desk-declined-become) opens the verify screen, with the verify-first line under it', () => {
    expect(c).toContain('const declined = deskDeclinedButtons(shown.answer);');
    expect(c).toMatch(/\{declined\.become \? \(/);
    expect(c).toContain(`<PrimaryButton label={FRONT_DESK_WORDS.become} onPress={() => router.push('/verify-gym?from=gym' as never)} testID="gym-desk-declined-become" />`);
    expect(c).toContain('{DESK_DECLINED_WORDS.verifyFirst}');
  });

  it('E11 build: the desk button stays as before (membership-desk, the declined message)', () => {
    expect(c).toContain('testID="membership-desk"');
    expect(c).toContain("openDesk(v.desk, shown.answer.gymName, link.name, v.deskWhy ?? 'renew')");
  });

  it('E11 build: "Join a different gym" (1a words, gym-door-other-gym) opens the join card under the card, then goes', () => {
    expect(c).toContain('{declined.otherGym && !otherOpen ? (');
    expect(c).toContain('<TextLink label={pendingGymWords(shown.answer.gymName).otherGym} onPress={() => setOtherOpen(true)} testID="gym-door-other-gym" />');
    expect(c).toMatch(/\{declined\.otherGym && otherOpen \? \(\s*<View[^>]*>\s*<JoinGymCard scan \/>/);
    // Under the card, not inside it; a new member on this screen starts closed.
    expect(c.indexOf('<JoinGymCard scan />')).toBeGreaterThan(c.indexOf('</Card>'));
    expect(c).toMatch(/setShown\(null\);\s*setOtherOpen\(false\);/);
  });

  it('the join card is safe for a member already in a gym: a code, the poster and Find my gym all open the join screen', () => {
    const card = read('components/settings/JoinGymCard.tsx');
    expect(card).toContain('const path = joinPathFromSettings(code);');
    expect(card).toContain("router.push(findGymPath() as never)");
    expect(card).toContain("router.push('/scan')");
    // The join screen asks a member of another gym: "Switch to <gym>" or "Stay at <gym>" (nothing moves by itself).
    const invite = read('shop/InviteScreen.tsx');
    expect(invite).toContain("standing === 'other' ? GYM_FIRST_WORDS.switchTo(look.gym.gymName)");
    expect(invite).toContain('GYM_FIRST_WORDS.stayAt(link.gymName)');
  });

  it('app killed while waiting: every visit reads her request again (relink, then the membership read)', () => {
    expect(c).toMatch(/r\.data\.problem !== 'NO_PHONE' && r\.data\.problem !== 'NOT_ON_ROSTER'/);
    expect(c).toContain('return (await apiRelink(key)) ? apiMembership(key) : r;');
  });
});
