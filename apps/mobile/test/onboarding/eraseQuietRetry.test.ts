/**
 * R-680 (owner, 29 Nov 2026: "if you anticipate an issue, then you may keep a try again button, but do not explain
 * to the user what you're doing"). Design note docs/designs/R-680.md, sections 4 and 11.
 *
 *  - a failed erase step is tried once more at once, quietly, and logged with [ForgeErr];
 *  - no erase result line ever names a step, a folder or what was left (the family guard);
 *  - a step that still fails after "Try again" is kept in a note (ERASE_LEFT) and tried again at every start:
 *    old file names only, so a new member's own photos are never touched; other steps only while the phone is
 *    empty (no profile, no gym link, no sign-in);
 *  - the two choices and their confirms say plainly what each does.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', async () => (await import('./eraseFakes')).fakeNative);
vi.mock('expo-notifications', async () => (await import('./eraseFakes')).fakeNative);

const keys = vi.hoisted(() => ({ groqFails: 0 }));
vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => undefined,
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => {
    if (keys.groqFails > 0) {
      keys.groqFails -= 1;
      throw new Error('keystore locked');
    }
  },
}));

import { mem, resetFakes } from './eraseFakes';
import * as eraseDevice from '@/onboarding/eraseDevice';
import { ERASE_LEFT_KEY, KEPT_STORAGE_KEYS, erasesSavedKey } from '@/onboarding/eraseList';
import { ERASE_WORDS, eraseCardShows, eraseCardState, eraseConfirmBody, eraseDoneLine } from '@/onboarding/eraseWords';

const { fileEraseSteps, keepEraseLeft, retryEraseLeft, runEraseSteps } = eraseDevice;

const src = (rel: string): string => readFileSync(join(__dirname, '../../src', rel), 'utf8');

/**
 * A stand-in phone: folders hold files; a path containing one of `busy` cannot be deleted. Deletes are recorded.
 * The documents and cache folders themselves always exist (empty unless given), as on a real phone.
 */
function phoneFiles(given: Record<string, string[]>, busy: string[] = []) {
  const deleted: string[] = [];
  const folders: Record<string, string[]> = { 'docs/': [], 'cache/': [], ...given };
  const files = {
    documentDirectory: 'docs/',
    cacheDirectory: 'cache/',
    deleted,
    deleteAsync: async (uri: string) => {
      if (busy.some((b) => uri.includes(b))) throw new Error('file is busy');
      deleted.push(uri);
      delete folders[uri];
    },
    readDirectoryAsync: async (uri: string) => {
      const inside = folders[uri];
      if (!inside) throw new Error(`no folder ${uri}`);
      return inside;
    },
  };
  return files;
}

const note = (): { steps: string[]; files: string[] } | null => {
  const raw = mem.get(ERASE_LEFT_KEY);
  return raw ? (JSON.parse(raw) as { steps: string[]; files: string[] }) : null;
};

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  resetFakes();
  keys.groqFails = 0;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('a failed step is tried once more, quietly', () => {
  it('a step that fails once and then works counts as done, and the first failure is logged', async () => {
    let tries = 0;
    const failed = await runEraseSteps([
      {
        name: 'workout-photos',
        run: async () => {
          tries += 1;
          if (tries === 1) throw new Error('busy once');
        },
      },
    ]);
    expect(failed).toEqual([]);
    expect(tries).toBe(2);
    expect(String(warn.mock.calls[0][0])).toMatch(/^\[ForgeErr\] erase step "workout-photos" failed/);
  });

  it('a step that fails twice is returned once, and was tried exactly twice', async () => {
    let tries = 0;
    const failed = await runEraseSteps([
      {
        name: 'cache',
        run: async () => {
          tries += 1;
          throw new Error('stuck');
        },
      },
      { name: 'ok', run: async () => undefined },
    ]);
    expect(failed).toEqual(['cache']);
    expect(tries).toBe(2);
  });

  it('the AI keys: one locked try, then the quiet retry clears them', async () => {
    keys.groqFails = 1;
    expect(await eraseDevice.eraseDeviceData()).not.toContain('ai-keys');
    keys.groqFails = 2;
    expect(await eraseDevice.eraseDeviceData()).toContain('ai-keys');
  });
});

describe('the family guard: no result line names what was left', () => {
  const STEP_NAMES = ['exercise-media', 'workout-photos', 'exercise-clip-times', 'progress-photos', 'exports', 'cache', 'ai-keys', 'gym-link', 'member-account', 'drive-link', 'settings', 'shop', 'gym-shop', 'push-address', 'pending-pick', 'saved-keys', 'watch'];
  const RESULTS = [ERASE_WORDS.doneStartOver, ERASE_WORDS.doneDelete, ERASE_WORDS.doneErase, ERASE_WORDS.failed, ERASE_WORDS.accountNotDeleted];

  it('the result lines are the plain ones from the design', () => {
    expect(ERASE_WORDS.doneStartOver).toBe('This phone is cleared.');
    expect(ERASE_WORDS.doneDelete).toBe('Your account is deleted.');
    expect(ERASE_WORDS.doneErase).toBe('Everything erased.');
    // G5 feel review round 2: the button says "Try again", so the line does not say it a second time.
    expect(ERASE_WORDS.failed).toBe('Something went wrong.');
    expect(ERASE_WORDS.failed).not.toMatch(/try again/i);
    // The account-delete line keeps its "Check your internet": it tells the member what to do.
    expect(ERASE_WORDS.accountNotDeleted).toBe('Your account was not deleted. Check your internet and try again.');
    expect(ERASE_WORDS.tryAgain).toBe('Try again');
    expect(eraseDoneLine('phone')).toBe(ERASE_WORDS.doneStartOver);
    expect(eraseDoneLine('phone-and-account')).toBe(ERASE_WORDS.doneDelete);
    expect(eraseDoneLine(null)).toBe(ERASE_WORDS.doneErase);
  });

  it('no result line names a step, a folder, a photo, a key or "left behind"', () => {
    for (const line of RESULTS) {
      for (const name of STEP_NAMES) expect(line).not.toContain(name);
      expect(line).not.toMatch(/photo|video|key|link|settings|left|but not|anyway|folder|Gallery/i);
    }
  });

  it('the old left-behind words are gone from the app (before: "Everything else was erased, but not your ...")', () => {
    expect('eraseLeftBehindText' in eraseDevice).toBe(false);
    expect('eraseStepWords' in eraseDevice).toBe(false);
    const card = src('components/settings/DataCard.tsx');
    expect(card).not.toMatch(/eraseLeftBehindText|LEFT_BEHIND_START_OVER_SUB|Start over anyway|Nothing was deleted/);
    expect(card).toContain('ERASE_WORDS.failed');
    expect(card).toContain('ERASE_WORDS.tryAgain');
  });

  it('Try again runs the same erase, and the second failure goes on to the welcome screen (lastTry)', () => {
    const card = src('components/settings/DataCard.tsx');
    expect(card).toMatch(/lastTry: true/);
    const store = src('onboarding/store/onboardingStore.ts');
    expect(store).toMatch(/keepEraseLeft\(failed\)/);
  });
});

describe('ERASE_LEFT: what still fails after Try again is finished at the next start', () => {
  it('is a kept key, so the last erase step does not remove it', () => {
    expect(ERASE_LEFT_KEY).toBe('mettleup-erase-left');
    expect(KEPT_STORAGE_KEYS[ERASE_LEFT_KEY]?.flow).toBe('phone-local-db');
    expect(erasesSavedKey(ERASE_LEFT_KEY)).toBe(false);
  });

  it('a photo folder that stays keeps the names of the old files inside it, not the folder', async () => {
    const fs = phoneFiles({ 'docs/progress-photos/': ['a.jpg', 'b.jpg'], 'docs/photo-backup/': [], 'docs/profile-photo/': [] }, ['docs/progress-photos/']);
    const failed = await runEraseSteps(fileEraseSteps(fs));
    expect(failed).toEqual(['progress-photos']);
    await keepEraseLeft(failed, fs);
    // R-1152: folder and name only, never the whole address (the phone may move the app's folder).
    expect(note()).toEqual({ steps: [], files: ['progress-photos/a.jpg', 'progress-photos/b.jpg'] });
  });

  it('a folder that cannot even be read keeps the step name instead', async () => {
    const fs = phoneFiles({}, ['docs/workout-photos/']);
    const failed = await runEraseSteps(fileEraseSteps(fs));
    expect(failed).toEqual(['workout-photos']);
    await keepEraseLeft(failed, fs);
    expect(note()).toEqual({ steps: ['workout-photos'], files: [] });
  });

  it('the next start deletes only those old names, even after a new member set the app up', async () => {
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: [], files: ['docs/progress-photos/a.jpg'] }));
    const fs = phoneFiles({ 'docs/progress-photos/': ['a.jpg', 'new-member.jpg'] });
    await retryEraseLeft({ hasProfile: true, fs });
    expect(fs.deleted).toEqual(['docs/progress-photos/a.jpg']);
    expect(note()).toBeNull();
  });

  it('a file that is still busy stays in the note for the start after', async () => {
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: [], files: ['docs/progress-photos/a.jpg', 'docs/progress-photos/b.jpg'] }));
    const fs = phoneFiles({}, ['b.jpg']);
    await retryEraseLeft({ hasProfile: false, fs });
    expect(note()).toEqual({ steps: [], files: ['progress-photos/b.jpg'] });
    expect(String(warn.mock.calls.at(-1)?.[0])).toMatch(/^\[ForgeErr\]/);
  });

  it('a step without file names runs again only while the phone is empty', async () => {
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: ['ai-keys'], files: [] }));
    keys.groqFails = 2; // both tries at this start fail: kept
    await retryEraseLeft({ hasProfile: false, fs: phoneFiles({}) });
    expect(note()).toEqual({ steps: ['ai-keys'], files: [] });
    await retryEraseLeft({ hasProfile: false, fs: phoneFiles({}) });
    expect(note()).toBeNull();
  });

  it('once a new member has a profile, such a step is dropped and logged, never run over their data', async () => {
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: ['saved-keys'], files: [] }));
    mem.set('mettleup-new-members-setting', '1');
    await retryEraseLeft({ hasProfile: true, fs: phoneFiles({}) });
    expect(mem.get('mettleup-new-members-setting')).toBe('1');
    expect(note()).toBeNull();
    expect(warn.mock.calls.some((c) => /^\[ForgeErr\] erase: dropped/.test(String(c[0])))).toBe(true);
  });

  it('a signed-in phone also counts as not empty', async () => {
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: ['saved-keys'], files: [] }));
    mem.set('sb-abcd-auth-token', '{"v":1}');
    await retryEraseLeft({ hasProfile: false, fs: phoneFiles({}) });
    expect(mem.get('sb-abcd-auth-token')).toBe('{"v":1}');
    expect(note()).toBeNull();
  });

  it('review G5 #1: a sign-in the failed erase itself left is not "someone new": the step still runs next start', async () => {
    mem.set('sb-abcd-auth-token', '{"v":1}');
    await keepEraseLeft(['saved-keys'], phoneFiles({}));
    expect(note()).toEqual({ steps: ['saved-keys'], files: [], leftSignIn: true });
    await retryEraseLeft({ hasProfile: false, fs: phoneFiles({}) });
    expect(mem.has('sb-abcd-auth-token')).toBe(false);
    expect(note()).toBeNull();
  });

  it('review G5 #1: a left-over sign-in never shields a new profile: the step is still dropped', async () => {
    mem.set('sb-abcd-auth-token', '{"v":1}');
    await keepEraseLeft(['saved-keys'], phoneFiles({}));
    await retryEraseLeft({ hasProfile: true, fs: phoneFiles({}) });
    expect(mem.get('sb-abcd-auth-token')).toBe('{"v":1}');
    expect(note()).toBeNull();
  });

  it('no note: nothing is touched; a broken note never throws', async () => {
    const fs = phoneFiles({ 'docs/progress-photos/': ['a.jpg'] });
    await retryEraseLeft({ hasProfile: false, fs });
    expect(fs.deleted).toEqual([]);
    mem.set(ERASE_LEFT_KEY, 'not json');
    await expect(retryEraseLeft({ hasProfile: false, fs })).resolves.toBeUndefined();
    expect(note()).toBeNull();
  });
});

describe("R-1152: the old files are found after the phone moved the app's folder", () => {
  const OLD = 'file:///var/mobile/Containers/Data/Application/AAAA-1111/Documents/';
  const NEW = 'file:///var/mobile/Containers/Data/Application/BBBB-2222/Documents/';
  const ALL = ['exercise-media/', 'workout-photos/', 'progress-photos/', 'photo-backup/', 'profile-photo/', 'profile-backup/'];
  /** The stand-in phone with its documents folder at `docs`; one old file in each photo folder. */
  const phoneAt = (docs: string | null) => ({ ...phoneFiles(Object.fromEntries(ALL.map((f) => [`${docs ?? ''}${f}`, ['old.jpg']]))), documentDirectory: docs });

  it('the erase notes folder and name; after the move the next start deletes them, in every photo folder', async () => {
    await keepEraseLeft(['exercise-media', 'workout-photos', 'progress-photos'], phoneAt(OLD));
    expect(note()).toEqual({ steps: [], files: ALL.map((f) => `${f}old.jpg`) });
    const fs = phoneAt(NEW);
    await retryEraseLeft({ hasProfile: true, fs });
    expect(fs.deleted).toEqual(ALL.map((f) => `${NEW}${f}old.jpg`));
    expect(note()).toBeNull();
  });

  it('a note of an older version, with whole addresses, works too', async () => {
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: [], files: ALL.map((f) => `${OLD}${f}old.jpg`) }));
    const fs = phoneAt(NEW);
    await retryEraseLeft({ hasProfile: true, fs });
    expect(fs.deleted).toEqual(ALL.map((f) => `${NEW}${f}old.jpg`));
    expect(note()).toBeNull();
  });

  it('Android, the folder did not move: a whole address is deleted at that same address', async () => {
    const docs = 'file:///data/user/0/com.mettleup.app/files/';
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: [], files: [`${docs}photo-backup/old.jpg`] }));
    const fs = phoneAt(docs);
    await retryEraseLeft({ hasProfile: true, fs });
    expect(fs.deleted).toEqual([`${docs}photo-backup/old.jpg`]);
  });

  it('a line that is not one file in a photo folder deletes nothing, is dropped and is logged', async () => {
    const bad = ['', '../other.db', 'SQLite/forgeai.db', `${NEW}SQLite/forgeai.db`, 'progress-photos/', 'progress-photos/.', 'progress-photos/..', 'progress-photos/../SQLite/forgeai.db', 'progress-photos/%2e%2e', 'progress-photos/..%2FSQLite', 'progress-photos/sub/a.jpg', 'my-progress-photos/a.jpg'];
    for (const line of bad) {
      mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: [], files: [line] }));
      const before = warn.mock.calls.length;
      const fs = phoneAt(NEW);
      await retryEraseLeft({ hasProfile: false, fs });
      expect([line, fs.deleted]).toEqual([line, []]);
      expect(note()).toBeNull();
      expect(warn.mock.calls.length).toBe(before + 1);
    }
  });

  it('the documents folder is not known at this start: nothing is deleted and the note stays', async () => {
    mem.set(ERASE_LEFT_KEY, JSON.stringify({ steps: [], files: ['progress-photos/old.jpg'] }));
    const fs = phoneAt(null);
    await retryEraseLeft({ hasProfile: false, fs });
    expect(fs.deleted).toEqual([]);
    expect(note()).toEqual({ steps: [], files: ['progress-photos/old.jpg'] });
  });
});

describe('the two choices and their confirms', () => {
  const base = { withCoach: false, driveUsed: false, healthConnectUsed: false, gymNote: '', hasMedia: false, unsent: false, neverSaved: false };
  // R-680 fix 4 and fix 6 (G5, 30 Nov 2026): "your gym link" is never named; a gym member reads "You will leave <gym>." first.
  const WHAT = 'This erases from this phone: every workout, record, routine, body entry, photo and video, and your settings. The app will be like new.';

  it('the choice: two plain options, each with one line that says what it does', () => {
    expect(ERASE_WORDS.chooseTitle).toBe('What do you want to do?');
    expect(ERASE_WORDS.startOver).toBe('Start over on this phone');
    expect(ERASE_WORDS.startOverSub).toBe('It clears this phone. Your workouts stay saved in your MettleUp account for when you sign in again.');
    expect(ERASE_WORDS.deleteAccount).toBe('Delete my account');
    expect(ERASE_WORDS.deleteAccountSub).toBe('This choice deletes your MettleUp account and clears this phone. You can get your saved data back within 7 days if you write to us.');
    expect(ERASE_WORDS.cancel).toBe('Cancel');
  });

  it('Start over: what goes, then that the workouts are still saved in the account', () => {
    expect(ERASE_WORDS.startOverTitle).toBe('Start over on this phone?');
    expect(ERASE_WORDS.startOverConfirm).toBe('Start over');
    expect(eraseConfirmBody({ ...base, scope: 'phone' })).toBe(`${WHAT} Your workouts are still saved in your MettleUp account. Sign in again to get them back.`);
  });

  it('Start over with photos or meals on the phone: says signing in will not bring them back', () => {
    expect(eraseConfirmBody({ ...base, scope: 'phone', hasMedia: true })).toContain(
      'Progress photos, videos and meals are not saved in your MettleUp account, so signing in will not bring them back.',
    );
    expect(eraseConfirmBody({ ...base, scope: 'phone' })).not.toContain('meals');
  });

  it('Start over with changes not saved yet: says so (never "saved" while they are not)', () => {
    expect(eraseConfirmBody({ ...base, scope: 'phone', unsent: true })).toContain(
      'Some of your latest changes are not saved to your account yet. Connect to the internet first, or they will be lost.',
    );
    // The card asks sendFirst.ts (R-1132 moved it there); cloudCopy.test.ts runs it.
    expect(src('components/settings/DataCard.tsx')).toMatch(/left = await sendFirst\(\)/);
    const first = src('components/settings/sendFirst.ts');
    expect(first).toMatch(/copyNow\('before start over', \{ force: true \}\)/);
    expect(first).toMatch(/copyStatus\(\)/);
  });

  it('Delete my account: deleted, kept 7 days and how to get it back, then what goes and the gym records line', () => {
    expect(ERASE_WORDS.deleteTitle).toBe('Delete your account?');
    expect(ERASE_WORDS.deleteConfirm).toBe('Delete my account');
    const b = eraseConfirmBody({ ...base, scope: 'phone-and-account', gymNote: eraseDevice.eraseGymNote('Iron Temple Fitness') });
    expect(b).toBe(
      `This deletes your MettleUp account. Everything saved in it is deleted permanently after 7 days. To get it back, write to contact@mettleup.fit within those 7 days. You will leave Iron Temple Fitness. If you are offline, the gym is told when your phone is back online. Your gym keeps its own records of your membership and visits. ${WHAT}`,
    );
    expect(b).not.toContain('still saved');
  });

  it('the gym records line is on Delete only, never on Start over', () => {
    const b = eraseConfirmBody({ ...base, scope: 'phone', gymNote: eraseDevice.eraseGymNote('Iron Gym') });
    expect(b).toContain('You will leave Iron Gym.');
    expect(b).not.toContain('own records');
  });

  it('not signed in: "cannot bring them back" only on a phone never signed in and with no Drive', () => {
    const line = 'Your workouts are not saved in a MettleUp account, so we cannot bring them back.';
    expect(eraseConfirmBody({ ...base, scope: null, neverSaved: true })).toBe(`${WHAT} ${line} To save a backup file first, tap Cancel, then go to Settings, Backup and restore.`);
    expect(eraseConfirmBody({ ...base, scope: null, neverSaved: false })).toBe(WHAT);
    expect(eraseConfirmBody({ ...base, scope: null, neverSaved: true, driveUsed: true })).not.toContain(line);
    expect(eraseConfirmBody({ ...base, scope: 'phone', neverSaved: true })).not.toContain(line);
  });

  it('the AI keys are named only when the member used them', () => {
    expect(eraseConfirmBody({ ...base, scope: null, withCoach: true })).toContain('photo and video, your AI keys, and your settings.');
    expect(eraseConfirmBody({ ...base, scope: null, withCoach: true, gymNote: 'You will leave Iron Gym.' })).toContain('photo and video, your AI keys, and your settings.');
  });

  it('R-680 fix 4 and 6: "your gym link" is never named (a gym member read "You will leave <gym>." first); the Drive link reads as one link', () => {
    expect(eraseConfirmBody({ ...base, scope: null })).not.toContain('gym link');
    expect(eraseConfirmBody({ ...base, scope: 'phone' })).not.toContain('gym');
    expect(eraseConfirmBody({ ...base, scope: null, driveUsed: true })).toContain('photo and video, your Google Drive link, and your settings.');
    expect(eraseConfirmBody({ ...base, scope: null, driveUsed: true, gymNote: 'You will leave Iron Gym.' })).toContain('photo and video, your Google Drive link, and your settings.');
    expect(eraseConfirmBody({ ...base, scope: 'phone', gymNote: 'You will leave Iron Gym.' })).not.toContain('gym link');
    // fix 6: "also" pointed at nothing once the gym line came first.
    expect(eraseDevice.eraseGymNote('Iron Gym')).not.toMatch(/\balso\b/);
  });

  it('R-680 fix 5: the gym line comes first (after the account line on Delete), word for word; it says "will leave" (feel review round 2)', () => {
    const note = eraseDevice.eraseGymNote('QA Test Gym');
    const erase = eraseConfirmBody({ ...base, scope: null, gymNote: note });
    expect(erase.startsWith('You will leave QA Test Gym. If you are offline, the gym is told when your phone is back online. This erases')).toBe(true);
    // The phone flow uat-e reads it with this pattern.
    expect(erase).toMatch(/You will leave QA Test Gym\..*the gym is told/i);
    const startOver = eraseConfirmBody({ ...base, scope: 'phone', gymNote: note });
    expect(startOver.startsWith(`${note} ${WHAT}`)).toBe(true);
    const del = eraseConfirmBody({ ...base, scope: 'phone-and-account', gymNote: note });
    expect(del.startsWith(`${ERASE_WORDS.deleteWarn} ${note} ${ERASE_WORDS.gymRecords} `)).toBe(true);
  });
});

describe('R-680: the older "Delete my account" (Settings, Backup and restore) says the same 7 days', () => {
  it('says the account is deleted, kept 7 days, how to get it back, and that this phone keeps its workouts', async () => {
    const { ACCOUNT_WORDS } = await import('@/cloud/accountWords');
    expect(ACCOUNT_WORDS.deleteBody).toBe(
      'This deletes your MettleUp account. Everything saved in it is deleted permanently after 7 days. To get it back, write to contact@mettleup.fit within those 7 days. The workouts on this phone stay.',
    );
  });
});

describe('R-680 fix 1 and 2 (G5 pictures, 30 Nov 2026): the erase card says one thing at a time', () => {
  // Before: while the done line showed, the card still said "Erasing…", "Deletes everything on this phone…",
  // "Everything erased." and "Your training is stored on this phone." at once (rel-r632-07); after a failure
  // it still said "Deletes everything…" and "Your training is stored on this phone." (rel-r632-03 / -04).
  it('picks one state: done beats erasing beats failed beats normal', () => {
    expect(eraseCardState({ erasing: false, done: false, failed: false })).toBe('normal');
    expect(eraseCardState({ erasing: true, done: false, failed: false })).toBe('erasing');
    expect(eraseCardState({ erasing: true, done: true, failed: false })).toBe('done');
    expect(eraseCardState({ erasing: false, done: false, failed: true })).toBe('failed');
    expect(eraseCardState({ erasing: true, done: false, failed: true })).toBe('erasing');
  });

  it('normal: the link, both grey lines (the hidden demo hold line too) and the demo part', () => {
    expect(eraseCardShows('normal')).toEqual({ link: true, captions: true, demo: true });
  });

  it('erasing: only "Erasing…" (no grey lines, no demo part)', () => {
    expect(eraseCardShows('erasing')).toEqual({ link: true, captions: false, demo: false });
  });

  it('done: only the done line (no "Erasing…", no grey lines)', () => {
    expect(eraseCardShows('done')).toEqual({ link: false, captions: false, demo: false });
  });

  it("failed: the link, the owner's line and Try again; the two grey lines are hidden, and nothing about what is left", () => {
    expect(eraseCardShows('failed')).toEqual({ link: true, captions: false, demo: true });
    expect(ERASE_WORDS.failed).toBe('Something went wrong.');
    expect(ERASE_WORDS.tryAgain).toBe('Try again');
  });

  it("the card draws from these, keeps the hold line for the hidden demo switch, and stops the phone's back while erasing", () => {
    const card = src('components/settings/DataCard.tsx');
    expect(card).toMatch(/eraseCardState\(\{ erasing: working === 'erase', done: done != null, failed: retry != null && retry\.phoneTouched \}\)/);
    expect(card).toMatch(/shows\.link \?/);
    expect(card).toMatch(/shows\.captions \?/);
    expect(card).toMatch(/demo && shows\.demo/);
    expect(card).toMatch(/onLongPress=\{\(\) => void onHiddenDemo\(\)\}/);
    // G5 code review fix 1: the page holds every way out while the phone is erased, not only the phone's back button.
    expect(card).toMatch(/useHoldLeave\(holdBack\)/);
    expect(card).toMatch(/const holdBack = erasingPhone \|\| done != null;/);
    expect(card).not.toMatch(/BackHandler/);
    const page = src('components/settings/SettingsPage.tsx');
    expect(page).toMatch(/BackHandler\.addEventListener\('hardwareBackPress', \(\) => true\)/);
    expect(page).toMatch(/gestureEnabled: false/);
    expect(page).toMatch(/if \(!held\) goBack\(router, '\/settings'\);/);
    // G5 code review fix 2: a new try and a failure both clear the done line, so the card never sticks in "done".
    expect((card.match(/setDone\(null\)/g) ?? []).length).toBeGreaterThanOrEqual(2);
    // G5 code review fix 3: "Your account was not deleted" touched nothing on the phone, so the card keeps its lines.
    expect(card).toMatch(/setRetry\(\{ scope, phoneTouched: false \}\)/);
    // G5 feel review round 2: Try again has a circular arrow, never the bin (a bin read as "delete again").
    expect(card).toMatch(/<TryAgainButton onPress=\{onTryAgain\} \/>/);
    expect(card).not.toMatch(/ERASE_WORDS\.tryAgain\} icon="trash"/);
    const tryAgain = card.slice(card.indexOf('function TryAgainButton'));
    expect(tryAgain).toMatch(/<Svg width=\{18\} height=\{18\} viewBox="0 0 24 24">/);
    expect(tryAgain).toMatch(/d="M19\.8 12a7\.8 7\.8 0 1 1-2\.3-5\.5"/);
    expect(tryAgain).toMatch(/\{ERASE_WORDS\.tryAgain\}/);
    expect(tryAgain).not.toMatch(/trash/);
    // Still never the old way out (owner design: the second failure goes on to the welcome screen).
    expect(card).not.toMatch(/Start over anyway/);
  });
});
