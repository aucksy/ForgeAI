/**
 * QR self check-in (15 Oct 2026): the gym's poster link opens "Check in at <gym>". The pure half
 * (which URLs are a check-in poster's, member_check_in's answer, the mobile number, every word the
 * screen shows), the action's handling of a lost key, and that the link is wired into Android in
 * BOTH app.json and the committed AndroidManifest.xml.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));
const sent: { key: string; code: string; phone: string | null }[] = [];
let answer: unknown = null;
let now = 1_000_000;
/** How long the call takes before it fails (ms on the clock of the app). */
let takes = 0;
/** What the phone has (test/lib/noAnswer.test.ts tests how it is read). */
let phoneHas: 'internet' | 'a network with no internet' | 'no network' = 'internet';
let phoneAsked = 0;
vi.mock('@/lib/noAnswer', () => ({
  whyNoAnswer: async (noNetworkOnly = false) => {
    phoneAsked++;
    return phoneHas === 'no network' || (phoneHas === 'a network with no internet' && !noNetworkOnly) ? 'offline' : 'noAnswer';
  },
}));
vi.mock('@/shop/gymApi', () => ({
  apiCheckIn: async (key: string, code: string, phone: string | null) => {
    sent.push({ key, code, phone });
    now += takes;
    return answer;
  },
}));
vi.mock('@/theme/logoPrefetch', () => ({ prefetchGymLogo: () => undefined }));

import {
  afterCheckIn,
  checkInCodeFromUrl,
  checkInErrorText,
  checkInFromRow,
  checkInIsOld,
  checkInStanding,
  checkInTime,
  checkInTitle,
  checkInUrl,
  doneDetail,
  doneHeadline,
  formatMobile,
  isRealFailure,
  mobileDigits,
  notMemberText,
  problemText,
} from '@/shop/checkIn';
import { checkInAtGym } from '@/shop/gymActions';
import { useGymShop } from '@/shop/gymStore';
import { programByKey } from '@/tracker/plans/programs';
import { setPendingCheckIn, takePendingCheckIn } from '@/shop/pendingInvite';

describe('check-in URLs', () => {
  it('reads the code from the poster link and the app link', () => {
    expect(checkInCodeFromUrl('https://forgeai.aakashpahuja.in/c/RAMS01')).toBe('RAMS01');
    expect(checkInCodeFromUrl('https://forgeai.aakashpahuja.in/c/rams01?src=qr')).toBe('RAMS01');
    expect(checkInCodeFromUrl('https://FORGEAI.aakashpahuja.in/c/FORGE1/')).toBe('FORGE1');
    expect(checkInCodeFromUrl('forgeai://c/FORGE1')).toBe('FORGE1');
  });

  it('ignores links that are not a check-in poster', () => {
    expect(checkInCodeFromUrl('https://forgeai.aakashpahuja.in/j/RAMS01')).toBeNull();
    expect(checkInCodeFromUrl('https://evil.example.com/c/RAMS01')).toBeNull();
    expect(checkInCodeFromUrl('https://forgeai.aakashpahuja.in/c/RAMS')).toBeNull();
    expect(checkInCodeFromUrl('https://forgeai.aakashpahuja.in/c/%E0%A4')).toBeNull();
    expect(checkInCodeFromUrl(null)).toBeNull();
    expect(checkInCodeFromUrl('')).toBeNull();
  });

  it('builds the same link the panel prints', () => {
    expect(checkInUrl('rams01')).toBe('https://app.mettleup.fit/c/RAMS01');
    expect(checkInCodeFromUrl(checkInUrl('FORGE1'))).toBe('FORGE1');
  });

  it('keeps a poster scanned before setup, once', () => {
    setPendingCheckIn('RAMS01');
    expect(takePendingCheckIn()).toBe('RAMS01');
    expect(takePendingCheckIn()).toBeNull();
  });
});

describe('where the phone stands', () => {
  it('is fresh, same or other', () => {
    expect(checkInStanding(null, 'RAMS01')).toBe('fresh');
    expect(checkInStanding({ joinCode: 'rams01' }, 'RAMS01')).toBe('same');
    expect(checkInStanding({ joinCode: 'FORGE1' }, 'RAMS01')).toBe('other');
    // A saved link without a code is never taken for the poster's gym.
    expect(checkInStanding({ joinCode: '' }, 'RAMS01')).toBe('other');
  });
});

describe('the mobile number', () => {
  it('reads every way a number is typed', () => {
    expect(mobileDigits('9829012345')).toBe('9829012345');
    expect(mobileDigits('+91 98290-12345')).toBe('9829012345');
    expect(mobileDigits('+919829012345')).toBe('9829012345');
    expect(mobileDigits('098290 12345')).toBe('9829012345');
    expect(mobileDigits('919829012345')).toBe('9829012345');
  });

  it('refuses what is not an Indian mobile', () => {
    expect(mobileDigits('12345')).toBeNull();
    expect(mobileDigits('5829012345')).toBeNull();
    expect(mobileDigits('')).toBeNull();
    expect(mobileDigits(null)).toBeNull();
  });

  it('shows it the Indian way', () => {
    expect(formatMobile('+919829012345')).toBe('+91 98290 12345');
    expect(formatMobile('9829012345')).toBe('+91 98290 12345');
    expect(formatMobile('12')).toBe('12');
  });
});

describe("member_check_in's answer", () => {
  it('reads a check-in', () => {
    const a = checkInFromRow({ ok: true, alreadyIn: false, gymName: "RAM'S", memberName: 'Asha Verma', day: '2026-10-15', checkedInAt: 1760531520000 });
    expect(a).toEqual({ ok: true, alreadyIn: false, gymName: "RAM'S", memberName: 'Asha Verma', day: '2026-10-15', checkedInAt: 1760531520000, planOk: null });
    // 0016 says whether a plan covers today; anything but a true/false is "not said".
    expect(checkInFromRow({ ok: true, day: '2026-10-15', checkedInAt: 1, planOk: false })).toMatchObject({ planOk: false });
    expect(checkInFromRow({ ok: true, day: '2026-10-15', checkedInAt: 1, planOk: true })).toMatchObject({ planOk: true });
    expect(checkInFromRow({ ok: true, day: '2026-10-15', checkedInAt: 1, planOk: 'no' })).toMatchObject({ planOk: null });
    // Postgres bigints may arrive as text.
    expect(checkInFromRow({ ok: true, alreadyIn: true, day: '2026-10-15', checkedInAt: '1760531520000' })).toMatchObject({ alreadyIn: true, checkedInAt: 1760531520000, gymName: '' });
  });

  it('reads every problem the server answers', () => {
    for (const p of ['TOO_MANY', 'TOO_MANY_NUMBERS', 'OTHER_GYM', 'BAD_PHONE', 'NO_PHONE', 'GYM_NOT_ONLINE', 'NOT_ON_ROSTER'] as const) {
      expect(checkInFromRow({ error: p, gymName: 'G' })).toEqual({ ok: false, problem: p, gymName: 'G', phone: null });
    }
    expect(checkInFromRow({ error: 'NOT_ON_ROSTER', phone: '+919829012345' })).toMatchObject({ phone: '+919829012345', gymName: null });
  });

  it('reads the desk check (0048): a typed number waits for the front desk', () => {
    expect(checkInFromRow({ error: 'TOO_MANY_NUMBERS', deskCheck: true, gymName: 'G' })).toEqual({ ok: false, problem: 'DESK_CHECK', gymName: 'G', phone: null });
    // deskCheck must be exactly true; anything else stays the old answer.
    expect(checkInFromRow({ error: 'TOO_MANY_NUMBERS', deskCheck: 'yes' })).toMatchObject({ problem: 'TOO_MANY_NUMBERS' });
    expect(checkInFromRow({ error: 'NOT_ON_ROSTER', deskCheck: true })).toMatchObject({ problem: 'NOT_ON_ROSTER' });
    expect(problemText({ problem: 'DESK_CHECK', gymName: 'G', phone: null })).toBe(
      'First check-in: go to the front desk and ask them to confirm your mobile number. When they say it is done, tap Check in below. You do this only once.',
    );
  });

  it('refuses anything else', () => {
    expect(checkInFromRow(null)).toBeNull();
    expect(checkInFromRow({ error: 'SOMETHING_NEW' })).toBeNull();
    expect(checkInFromRow({ ok: true, day: 'today', checkedInAt: 1 })).toBeNull();
    expect(checkInFromRow({ ok: true, day: '2026-10-15', checkedInAt: 'soon' })).toBeNull();
  });
});

describe('the words', () => {
  it('says the time like the register', () => {
    const at = new Date(2026, 9, 15, 18, 42).getTime();
    expect(checkInTime(at)).toBe('6:42 pm');
    expect(checkInTime(new Date(2026, 9, 15, 0, 5).getTime())).toBe('12:05 am');
    expect(checkInTime(new Date(2026, 9, 15, 12, 0).getTime())).toBe('12:00 pm');
    expect(doneHeadline({ checkedInAt: at })).toBe("You're checked in at 6:42 pm");
    expect(doneHeadline({ checkedInAt: NaN })).toBe("You're checked in");
  });

  it('says where and as whom', () => {
    expect(doneDetail({ alreadyIn: false, gymName: "RAM'S", memberName: 'Asha Verma' })).toBe("Checked in at RAM'S as Asha Verma. Have a good workout.");
    expect(doneDetail({ alreadyIn: true, gymName: "RAM'S", memberName: 'Asha Verma' })).toBe("You were already checked in at RAM'S today. Nothing more to do.");
    expect(checkInTitle("RAM'S")).toBe("Check in at RAM'S");
    expect(checkInTitle(null)).toBe('Check in');
  });

  it('tells a member the gym does not have their number, with the number', () => {
    expect(problemText({ problem: 'NOT_ON_ROSTER', gymName: 'G', phone: '+919829012345' })).toBe(
      'The gym does not have +91 98290 12345 on its member list yet. Ask the front desk to add it, then tap Check in.',
    );
    expect(problemText({ problem: 'NOT_ON_ROSTER', gymName: 'G', phone: null }, '9829054321')).toContain('+91 98290 54321');
    expect(problemText({ problem: 'NOT_ON_ROSTER', gymName: 'G', phone: null })).toContain('does not have your number');
  });

  it('has plain words for every other problem', () => {
    expect(problemText({ problem: 'GYM_NOT_ONLINE', gymName: "RAM'S", phone: null })).toBe("RAM'S doesn't take check-ins in the app yet. Check in at the desk today.");
    expect(problemText({ problem: 'TOO_MANY', gymName: null, phone: null })).toMatch(/Wait one minute, then tap Check in/);
    // Too many NUMBERS is not "wait a minute": the limit lasts the day, so it sends them to the desk.
    expect(problemText({ problem: 'TOO_MANY_NUMBERS', gymName: null, phone: null })).toBe(
      'Too many numbers were tried today. Check in at the desk, and ask them to check your mobile number.',
    );
    expect(problemText({ problem: 'BAD_PHONE', gymName: null, phone: null })).toMatch(/10-digit/);
    expect(problemText({ problem: 'OTHER_GYM', gymName: 'G', phone: null })).toBe("You're not a member of G in the app.");
    expect(notMemberText('fresh', "RAM'S", null)).toBe("Join RAM'S in the app first, then scan again to check in.");
    expect(notMemberText('other', "RAM'S", 'Iron Temple')).toBe("This phone is joined to Iron Temple, not RAM'S. Join RAM'S in the app first, then scan again.");
  });

  it('says offline and slow plainly, and logs only the unplanned', () => {
    expect(checkInErrorText({ kind: 'offline' })).toBe('Your phone is offline. Check in at the front desk, or tap Check in when you are back online.');
    expect(checkInErrorText({ kind: 'timeout' })).toMatch(/could not reach the gym/);
    expect(checkInErrorText({ kind: 'other' })).toMatch(/Couldn't check you in/);
    expect(isRealFailure({ kind: 'offline' })).toBe(false);
    expect(isRealFailure({ kind: 'timeout' })).toBe(false);
    expect(isRealFailure({ kind: 'other' })).toBe(true);
  });
});

describe("the page shows only today's check-in at the gym of this poster (R-1142)", () => {
  it('a check-in of another day is old', () => {
    expect(checkInIsOld(true, '2026-12-24', '2026-12-25')).toBe(true);
    expect(checkInIsOld(true, '2026-12-31', '2027-01-01')).toBe(true);
    // The phone's clock went back over midnight: still not today's.
    expect(checkInIsOld(true, '2026-12-25', '2026-12-24')).toBe(true);
  });

  it('the same day stays, and a page that shows no check-in is never old', () => {
    expect(checkInIsOld(true, '2026-12-24', '2026-12-24')).toBe(false);
    expect(checkInIsOld(false, '2026-12-24', '2026-12-25')).toBe(false);
    expect(checkInIsOld(false, '', '2026-12-25')).toBe(false);
  });

  it("another poster makes a new page, and the day is the one of the tap, not of the answer", () => {
    const screen = readFileSync(join(__dirname, '../../src/shop/CheckInScreen.tsx'), 'utf8');
    expect(screen).toContain("<CheckInPage key={code ?? 'none'} code={code} go={params.go} />");
    expect(screen).toMatch(/dayOfRun\.current = todayISO\(\);\s*setView\(\{ state: 'working' \}\);\s*const out = await checkInAtGym/);
    expect(screen).toContain('checkInIsOld(checkedIn, dayOfRun.current, todayISO())');
  });
});

describe('checking in (the action)', () => {
  const link = { memberKey: 'k'.repeat(48), memberId: 'm1', gymId: 'g1', gymName: "RAM'S", joinCode: 'RAMS01', name: 'Asha' };
  beforeEach(() => {
    sent.length = 0;
    answer = null;
    takes = 0;
    phoneAsked = 0;
    phoneHas = 'internet';
    useGymShop.getState().setLink(link);
  });

  it('sends the key, the cleaned code and a typed number', async () => {
    answer = { ok: true, data: { ok: true, alreadyIn: false, gymName: "RAM'S", memberName: 'Asha', day: '2026-10-15', checkedInAt: 1 } };
    const out = await checkInAtGym('rams01', '9829012345');
    expect(sent).toEqual([{ key: link.memberKey, code: 'RAMS01', phone: '9829012345' }]);
    expect(out).toMatchObject({ kind: 'answer', answer: { ok: true } });
  });

  it('unlinks the phone when the gym no longer knows its key', async () => {
    answer = { ok: false, error: { kind: 'BAD_KEY' } };
    expect(await checkInAtGym('RAMS01', null)).toEqual({ kind: 'unlinked' });
    expect(useGymShop.getState().link).toBeNull();
  });

  it('passes a failed call on, and asks nothing of a phone in no gym', async () => {
    phoneHas = 'no network';
    answer = { ok: false, error: { kind: 'offline' } };
    expect(await checkInAtGym('RAMS01', null)).toEqual({ kind: 'failed', error: { kind: 'offline' } });
    useGymShop.getState().unlink(null);
    sent.length = 0;
    expect(await checkInAtGym('RAMS01', null)).toEqual({ kind: 'not-joined' });
    expect(sent).toEqual([]);
  });

  // R-1142, TF-595: on an iPhone the page said "Your phone is offline" on a phone with internet, because the phone itself
  // ended the line that stood still ("The network connection was lost") before our own limit.
  describe('"Your phone is offline" is only for a phone with no internet', () => {
    const OFFLINE = 'Your phone is offline. Check in at the front desk, or tap Check in when you are back online.';
    const NO_ANSWER = 'We could not reach the gym. Wait a moment, then tap Check in.';
    let clock: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    });
    afterEach(() => clock.mockRestore());
    const words = async (): Promise<string> => {
      const out = await checkInAtGym('RAMS01', null);
      if (out.kind !== 'failed') throw new Error(`not a failed call: ${out.kind}`);
      expect(isRealFailure(out.error)).toBe(false);
      return checkInErrorText(out.error);
    };

    it('the line stood still for 14 seconds, then the phone ended it: the gym did not answer', async () => {
      answer = { ok: false, error: { kind: 'offline' }, unreached: true };
      takes = 14_500;
      expect(await words()).toBe(NO_ANSWER);
      // Also when the phone's own look at the internet stands still on the same line, and so says "no internet".
      phoneHas = 'a network with no internet';
      expect(await words()).toBe(NO_ANSWER);
      expect(sent).toHaveLength(2); // one call for each tap: nothing is sent again by itself
    });

    it('the line had stood still before the tap, so the call ended soon: the gym did not answer', async () => {
      answer = { ok: false, error: { kind: 'offline' }, unreached: true };
      takes = 900;
      expect(await words()).toBe(NO_ANSWER);
      expect(phoneAsked).toBe(1);
    });

    it('airplane mode and a sign-in that must be renewed: the call ends after 25 seconds, and the phone is offline', async () => {
      answer = { ok: false, error: { kind: 'offline' }, unreached: true };
      takes = 25_500;
      phoneHas = 'no network';
      expect(await words()).toBe(OFFLINE);
    });

    it('no internet: the phone is offline', async () => {
      answer = { ok: false, error: { kind: 'offline' }, unreached: true };
      takes = 20;
      phoneHas = 'no network';
      expect(await words()).toBe(OFFLINE);
      phoneHas = 'a network with no internet';
      expect(await words()).toBe(OFFLINE);
    });

    it('every other failure keeps its own words, and the phone is not asked', async () => {
      for (const error of [{ kind: 'timeout' }, { kind: 'offline', answered: true }, { kind: 'SUSPENDED' }, { kind: 'other' }] as const) {
        answer = { ok: false, error };
        expect(await checkInAtGym('RAMS01', null)).toEqual({ kind: 'failed', error });
      }
      expect(phoneAsked).toBe(0);
    });
  });
});

describe('Android opens the app for the poster link', () => {
  const root = join(__dirname, '..', '..');
  it('in app.json', () => {
    const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'));
    const filters = app.expo.android.intentFilters as { autoVerify?: boolean; data: { host: string; pathPrefix: string }[] }[];
    // MettleUp (R-105): the new address first, the old one kept for printed posters.
    const hosts = filters.filter((f) => f.autoVerify === true && f.data.some((d) => d.pathPrefix === '/c/')).map((f) => f.data[0].host);
    expect(hosts).toEqual(['app.mettleup.fit', 'forgeai.aakashpahuja.in']);
  });

  it('in the committed AndroidManifest.xml (the cloud build does not regenerate it)', () => {
    const xml = readFileSync(join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
    expect(xml).toMatch(/<intent-filter android:autoVerify="true">[\s\S]*?android:host="forgeai\.aakashpahuja\.in" android:pathPrefix="\/c\/"[\s\S]*?<\/intent-filter>/);
    expect(xml).toMatch(/<intent-filter android:autoVerify="true">[\s\S]*?android:host="app\.mettleup\.fit" android:pathPrefix="\/c\/"[\s\S]*?<\/intent-filter>/);
  });
});

describe('afterCheckIn (OWNER-INBOX #12 step 1)', () => {
  const base = { resumable: false, status: 'next' as const, nextId: 'r1', nextName: 'Push' };
  it('offers today’s routine by name and id', () => {
    expect(afterCheckIn(base)).toEqual({ kind: 'start', label: 'Start Push', routineId: 'r1' });
  });
  it('an open workout comes first', () => {
    expect(afterCheckIn({ ...base, resumable: true })).toEqual({ kind: 'resume', label: 'Back to your workout' });
  });
  it('no routines: the ready Push Pull Legs plan, which exists', () => {
    for (const status of ['noPlan', 'emptyPlan'] as const) {
      const a = afterCheckIn({ ...base, status, nextId: null, nextName: null });
      expect(a.kind).toBe('program');
      if (a.kind === 'program') {
        expect(a.label).toBe('Add Push Pull Legs');
        expect(programByKey(a.programKey)?.name).toBe('Push Pull Legs');
      }
    }
  });
  it('nothing more once today’s workout is done', () => {
    expect(afterCheckIn({ ...base, status: 'doneToday' })).toEqual({ kind: 'none' });
  });
  it('a nameless routine still reads well', () => {
    expect(afterCheckIn({ ...base, nextName: '  ' })).toMatchObject({ label: 'Start your next workout' });
  });
});
