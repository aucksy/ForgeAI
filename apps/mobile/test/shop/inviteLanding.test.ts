/**
 * join-one-journey F477 (design-answers.md D2; owner's case: the desk added the member, and the phone stayed on "You're
 * already in"): where the invite page goes when the gym has answered. Four causes, each reproduced here first:
 *  a. the phone closed the app while the request waited: only storage knows the join, and the page asked nobody;
 *  b. after a restart the old code of a finished join came back and could open the invite page over the Workout tab;
 *  c. the read at the app's front (deskAskFront) found the add, asked for the card, and left the invite page open;
 *  d. the gym removed the join, and a scan of the QR still said "You're already in".
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => {
  const storage = {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  };
  return { default: storage, ...storage };
});

import type { DeskRead } from '@/shop/membership';
import { finishInvite, PENDING_LINK_STORAGE_KEY, pendingSaved, peekPendingInvite, restorePendingLinks, setPendingCheckIn, setPendingInvite, takePendingCheckIn } from '@/shop/pendingInvite';
import { inviteAsks, inviteLanding, openInvite, OPEN_READ_MS, verifiedMeanwhile, type InviteAsksIn } from '@/shop/inviteLanding';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8').replace(/\r\n/g, '\n');

/** The page of a member who is in the gym, with nothing waiting. */
const plain: InviteAsksIn = { standing: 'same', progress: false, savedJoined: false, deskAsk: false, shown: false };

/** One opening of the page with a faked phone and server. */
async function opens(o: {
  savedJoined?: boolean;
  deskAsk?: boolean;
  shown?: boolean;
  progress?: boolean;
  checkIn?: boolean;
  standing?: InviteAsksIn['standing'];
  answer?: DeskRead | 'never' | 'throws';
}): Promise<{ end: string; reads: number; spinner: boolean[] }> {
  let reads = 0;
  const spinner: boolean[] = [];
  const end = await openInvite(
    { standing: o.standing ?? 'same', progress: o.progress ?? false, checkIn: o.checkIn ?? false },
    {
      saved: async () => ({ savedJoined: o.savedJoined ?? false, deskAsk: o.deskAsk ?? false }),
      shown: () => o.shown ?? false,
      read: () => {
        reads += 1;
        if (o.answer === 'never') return new Promise<DeskRead>(() => undefined);
        if (o.answer === 'throws') return Promise.reject(new Error('no read'));
        return Promise.resolve(o.answer ?? 'offline');
      },
      waiting: (on) => void spinner.push(on),
      limitMs: 20,
    },
  );
  return { end, reads, spinner };
}

beforeEach(async () => {
  setPendingInvite(null);
  setPendingCheckIn(null);
  // Both saves end first: a late one would remove what the test puts into storage.
  await pendingSaved();
  mem.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('cause a: the app was closed while the request waited', () => {
  it('a join that is saved on the phone, and the desk added her: the verified end, with the spinner until then', async () => {
    expect(await opens({ savedJoined: true, answer: 'in' })).toEqual({ end: 'verified', reads: 1, spinner: [true, false] });
  });
  it('the same when only the kept membership answer knows her request', async () => {
    expect((await opens({ deskAsk: true, answer: 'in' })).end).toBe('verified');
  });
  it('the desk has not answered: the Gym tab with its waiting card', async () => {
    expect((await opens({ savedJoined: true, answer: 'waiting' })).end).toBe('gymTab');
  });
  it('the gym removed the join meanwhile: a fresh join of that gym', async () => {
    expect((await opens({ savedJoined: true, answer: 'gone' })).end).toBe('joinAgain');
  });
  it('no internet, no answer, declined, not sent: the page as it was', async () => {
    for (const answer of ['offline', 'noAnswer', 'declined', 'notSent'] as const) expect((await opens({ savedJoined: true, answer })).end).toBe('stay');
  });
  it('a slow answer stops the wait, and a read that fails is no dead end: the page shows, the spinner goes', async () => {
    expect(await opens({ savedJoined: true, answer: 'never' })).toEqual({ end: 'stay', reads: 1, spinner: [true, false] });
    expect(await opens({ savedJoined: true, answer: 'throws' })).toEqual({ end: 'stay', reads: 1, spinner: [true, false] });
    expect(OPEN_READ_MS).toBe(5000);
  });
});

describe('cause b: the old link does not come back (finishInvite)', () => {
  /** What the phone holds after a restart: storage only, nothing in memory. */
  const restarted = (v: { invite: string | null; checkIn: string | null }): void => void mem.set(PENDING_LINK_STORAGE_KEY, JSON.stringify({ ...v, at: Date.now() }));
  it('a finished join drops its saved code, also when the code is only in storage', async () => {
    restarted({ invite: 'CRISPY', checkIn: null });
    await finishInvite('CRISPY');
    await restorePendingLinks();
    expect(peekPendingInvite()).toBeNull();
    expect(mem.has(PENDING_LINK_STORAGE_KEY)).toBe(false);
  });
  it('still works: a waiting check-in code stays', async () => {
    restarted({ invite: 'CRISPY', checkIn: 'CRISPY' });
    await finishInvite('CRISPY');
    expect(peekPendingInvite()).toBeNull();
    expect(JSON.parse(mem.get(PENDING_LINK_STORAGE_KEY) ?? '{}')).toMatchObject({ invite: null, checkIn: 'CRISPY' });
    expect(takePendingCheckIn()).toBe('CRISPY');
  });
  it('negative: the code of another gym stays; small letters are the same code; it returns what it dropped', async () => {
    setPendingInvite('OTHER1');
    expect(await finishInvite('CRISPY')).toBeNull();
    expect(peekPendingInvite()).toBe('OTHER1');
    expect(await finishInvite('other1')).toBe('OTHER1');
    expect(peekPendingInvite()).toBeNull();
  });
});

describe('cause c: the add is found while the page is open', () => {
  it("the verified card of this gym appears while the page says already in: the page leaves", () => {
    expect(verifiedMeanwhile({ before: null, now: 'Crispy Curves', gym: 'Crispy Curves', standing: 'same', progress: false })).toBe(true);
    expect(verifiedMeanwhile({ before: null, now: 'crispy curves ', gym: 'Crispy Curves', standing: 'same', progress: false })).toBe(true);
  });
  it('still works: a card that was open before the scan moves nothing', () => {
    expect(verifiedMeanwhile({ before: 'Crispy Curves', now: 'Crispy Curves', gym: 'Crispy Curves', standing: 'same', progress: false })).toBe(false);
  });
  it('negative: no card, another gym, another page', () => {
    const c = { before: null, now: 'Crispy Curves', gym: 'Crispy Curves', standing: 'same', progress: false } as const;
    expect(verifiedMeanwhile({ ...c, now: null })).toBe(false);
    expect(verifiedMeanwhile({ ...c, gym: 'Iron Paradise' })).toBe(false);
    expect(verifiedMeanwhile({ ...c, standing: 'fresh' })).toBe(false);
    expect(verifiedMeanwhile({ ...c, progress: true })).toBe(false);
  });
});

describe('cause d: the gym removed the join and she scans the QR', () => {
  it('the page shows at once (no spinner), one read behind it, and only "gone" makes it a fresh join', async () => {
    expect(await opens({ answer: 'gone' })).toEqual({ end: 'joinAgain', reads: 1, spinner: [] });
  });
  it('every other answer changes nothing, also "in" (she is a member already)', async () => {
    for (const answer of ['in', 'waiting', 'declined', 'notSent', 'offline', 'noAnswer', 'throws'] as const) {
      expect(await opens({ answer })).toEqual({ end: 'stay', reads: 1, spinner: [] });
    }
  });
});

describe('still works: scan the QR again', () => {
  it('nothing waits: nothing is asked with a spinner; "in" keeps "Check in now"', async () => {
    expect(inviteAsks(plain)).toBe(false);
    expect((await opens({ answer: 'in' })).end).toBe('stay');
  });
  it("this gym's verified card was shown in this run: no ask, and she stays", async () => {
    expect(inviteAsks({ ...plain, savedJoined: true, deskAsk: true, shown: true })).toBe(false);
    expect(await opens({ savedJoined: true, deskAsk: true, shown: true, answer: 'in' })).toEqual({ end: 'stay', reads: 1, spinner: [] });
  });
  it('the card was asked for while the read ran (the front read was faster): "in" counts as stay', async () => {
    let shown = false;
    const end = await openInvite(
      { standing: 'same', progress: false, checkIn: false },
      { saved: async () => ({ savedJoined: true, deskAsk: false }), shown: () => shown, read: async () => ((shown = true), 'in'), waiting: () => undefined, limitMs: 20 },
    );
    expect(end).toBe('stay');
  });
  it('the rule: only "already in", with no card of a running join, and a request that waited', () => {
    expect(inviteAsks({ ...plain, savedJoined: true })).toBe(true);
    expect(inviteAsks({ ...plain, deskAsk: true })).toBe(true);
    expect(inviteAsks({ ...plain, savedJoined: true, progress: true })).toBe(false);
    for (const standing of ['fresh', 'other'] as const) expect(inviteAsks({ ...plain, savedJoined: true, standing })).toBe(false);
  });
  it('a fresh join, a switch and a running join ask nothing', async () => {
    for (const o of [{ standing: 'fresh' }, { standing: 'other' }, { progress: true }] as const) {
      expect(await opens({ ...o, savedJoined: true, answer: 'in' })).toEqual({ end: 'stay', reads: 0, spinner: [] });
    }
  });
});

describe('still works: a check-in start (then=checkin)', () => {
  it('her request still waits: the page stays, because she needs "Check in now"', async () => {
    expect((await opens({ savedJoined: true, checkIn: true, answer: 'waiting' })).end).toBe('stay');
  });
  it('the desk added her: the verified end (the page then goes to the check-in); a removed join is a fresh join', async () => {
    expect((await opens({ savedJoined: true, checkIn: true, answer: 'in' })).end).toBe('verified');
    expect((await opens({ savedJoined: true, checkIn: true, answer: 'gone' })).end).toBe('joinAgain');
  });
  it('nothing waits: no read at the gate', async () => {
    expect(await opens({ checkIn: true, answer: 'gone' })).toEqual({ end: 'stay', reads: 0, spinner: [] });
  });
});

describe('the table of answers (inviteLanding)', () => {
  it('each answer has one end', () => {
    expect((['in', 'waiting', 'gone', 'declined', 'notSent', 'offline', 'noAnswer'] as const).map(inviteLanding)).toEqual([
      'verified', 'gymTab', 'joinAgain', 'stay', 'stay', 'stay', 'stay',
    ]);
  });
});

describe('InviteScreen.tsx (source: no screen renderer in these tests)', () => {
  const S = read('shop/InviteScreen.tsx');
  it('a, d: it opens with the saved join, the kept answer and one read, once for each code', () => {
    expect(S).toContain('openInvite(');
    expect(S).toContain('readSavedHeld(code)');
    expect(S).toContain('readKeptMembership(');
    expect(S).toContain('verifiedShown(');
    expect(S).toContain('openedFor.current === code');
    expect(S).toContain('limitMs: OPEN_READ_MS');
  });
  it('a: each end does what the design says', () => {
    expect(S).toMatch(/end === 'verified'\) \{?[\s\S]{0,120}toVerified\(\)/);
    expect(S).toMatch(/end === 'gymTab'\) \{[\s\S]{0,200}clearJoined\(\);[\s\S]{0,80}requestGymSection\('gym'\);[\s\S]{0,80}router\.replace\('\/shop'\)/);
    // The page's own wrapper gives the promise back: without it the wait above it would be no wait.
    expect(S).toMatch(/const forgetDeadAccount = \(\): Promise<unknown> =>\s*import\('@\/cloud\/account'\)/);
    // The spinner stays while the dead account is forgotten, so she never types in a form that is drawn again; an answer
    // that comes when she left, or joined another gym, lets no gym go.
    expect(S).toMatch(/end === 'joinAgain'\) \{[\s\S]{0,200}setOpening\(true\);\s*try \{\s*await forgetDeadAccount\(\);\s*if \(!stillHere\(\)\) return;[\s\S]{0,160}gymLetGo\(key\);\s*clearJoined\(\);\s*\} finally \{\s*setOpening\(false\);/);
  });
  it('b: the page finishes its own code; the finished join too', () => {
    expect(S).toContain('finishInvite(code)');
    expect(read('onboarding/gymFirstApi.ts')).toContain('await finishInvite(h.code)');
  });
  it('c: it watches the verified card', () => {
    expect(S).toContain('verifiedMeanwhile(');
    // The card that the page asks for itself never moves it a second time, and a page under another one never moves it.
    expect(S).toMatch(/if \(leaving\.current \|\| !navigation\.isFocused\(\)\) return;\s*if \(verifiedMeanwhile\(/);
    expect(S.match(/leaving\.current = true;/g)).toHaveLength(2);
  });
  it('safety: an answer that comes when she left, or while a join is on the screen, changes nothing; "stay" drops nothing', () => {
    const look = S.slice(S.indexOf('const lookOnce = '), S.indexOf('const openedFor = '));
    const ends = look.indexOf("if (end === 'joinAgain')");
    const guards = look.slice(0, ends);
    expect(guards).toContain('if (closed.current || leaving.current || openedFor.current !== code) return false;');
    expect(guards).toContain('if (useGymShop.getState().link?.memberKey !== key || useGymFirst.getState().held) return false;');
    expect(guards).toContain('return navigation.isFocused();');
    expect(guards.trimEnd().endsWith('if (!stillHere()) return;')).toBe(true);
    expect(guards).not.toMatch(/clearJoined|gymLetGo\(key|saveHeld/);
    expect(look).not.toMatch(/end === 'stay'/);
    // The spinner is the one that the page has; it is never an empty page.
    expect(S).toContain("look.state === 'loading' || !hydrated || opening ? (");
  });
  it('still works: verify from the Gym tab ends on the Gym tab', () => {
    expect(S).toMatch(/const toVerified = \(\): void => \{\s*if \(fromDoor\) return toGym\(\);/);
  });
});
