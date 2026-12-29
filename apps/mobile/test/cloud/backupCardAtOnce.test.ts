/**
 * openspec/changes/small-true-repairs, backup-truth (R-1343, F490): the Workout page's card "Your workouts are not being
 * backed up" and "Backup and restore" change in the moment the app learns that the sign-in was lost or works again. Both
 * parts are drawn for real (test/helpers/draw.ts); the phone's storage and the account are made up.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  /** How often the mark was read. */
  reads: 0,
  /** While these stand, an answer of getMeta, or a queued save, waits for them. */
  answer: null as Promise<void> | null,
  save: null as Promise<void> | null,
}));
/** Is the page in front of her? set(false) = she goes to another page, set(true) = she comes back. */
const focus = vi.hoisted(() => {
  const heard = new Set<() => void>();
  return {
    on: true,
    set(v: boolean): void {
      this.on = v;
      for (const f of [...heard]) f();
    },
    listen(f: () => void): () => void {
      heard.add(f);
      return () => void heard.delete(f);
    },
  };
});

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-router', async () => {
  const { useEffect, useSyncExternalStore } = await import('react');
  const router = { push: () => undefined };
  return {
    useRouter: () => router,
    useFocusEffect: (fn: () => (() => void) | undefined) => {
      const on = useSyncExternalStore(focus.listen, () => focus.on);
      useEffect(() => (on ? fn() : undefined), [on, fn]);
    },
  };
});
vi.mock('@/db', () => ({
  getMeta: async (k: string) => {
    if (k === 'cloud_copy_needs_sign_in') db.reads += 1;
    // The phone reads now; only the answer comes later.
    const v = db.meta.get(k) ?? null;
    if (db.answer) await db.answer;
    return v;
  },
  setMeta: async (k: string, v: string) => void db.meta.set(k, v),
}));
vi.mock('@/db/writeQueue', () => ({
  enqueueWrite: async (job: () => Promise<unknown>) => {
    if (db.save) await db.save;
    return job();
  },
}));
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), askConfirm: async () => false }));
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/components/settings/PhoneBackup', () => ({ PhoneBackup: () => null }));
vi.mock('@/components/settings/Under18Status', () => ({ Under18Status: () => null, useUnder18State: () => [null, async () => undefined] }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, warn: () => undefined }));
vi.mock('@/onboarding/phoneSignInApi', () => ({ usePhoneSignInShown: () => true }));
vi.mock('@/onboarding/components/SignFirst', () => ({ AppleButton: () => null }));
vi.mock('@/plan/memberPlan', () => ({ iphonePaymentsLiveHere: () => false }));
vi.mock('@/plan/memberPlanStore', async () => ({ useMemberPlan: await (await import('../helpers/draw')).storePart({ bought: null }) }));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: null }) }));
vi.mock('@/shop/JoinAgreement', () => ({ JoinAgreement: () => null }));
vi.mock('@/shop/useTermsAgreement', () => ({ useTermsAgreement: () => ({ ask: false, ticked: true, tick: () => undefined, check: async () => null }) }));
vi.mock('@/theme/appearance', async () => ({ useAppearance: await (await import('../helpers/draw')).storePart({ scheme: 'dark' }) }));
vi.mock('@/store/accountStore', async () => {
  const { create } = await import('zustand');
  const { getMeta } = await import('@/db');
  const useAccount = create<Record<string, unknown>>()((set) => {
    // As cloud/copySync.ts copyStatus: the stored mark decides.
    const refreshStatus = async (): Promise<void> => {
      const needsSignIn = (await getMeta('cloud_copy_needs_sign_in')) === '1';
      set({ status: { waiting: 0, lastAt: null, needsSignIn, full: false } });
    };
    return {
      configured: true,
      account: { userId: 'u1', email: null, name: null, since: 1, phoneEnd: '43' },
      status: null,
      busy: false,
      note: null,
      init: refreshStatus,
      refreshStatus,
    };
  });
  return { useAccount, followCopyStatus: () => () => undefined };
});

import { markSignIn } from '@/cloud/accountMeta';
import { ACCOUNT_WORDS } from '@/cloud/accountWords';
import { BACKUP_STOPPED_WORDS as W } from '@/cloud/backupStopped';
import { BackupStoppedCard } from '@/components/BackupStoppedCard';
import { AccountCard } from '@/components/settings/AccountCard';
import { useAccount } from '@/store/accountStore';

import { draw, phone, type Drawn } from '../helpers/draw';

let page: Drawn | null = null;
const open = async (part: () => unknown): Promise<Drawn> => {
  const p = draw(createElement(part as () => null));
  page = p;
  await p.settle();
  return p;
};
const held = (): { wait: Promise<void>; go: () => void } => {
  let go: () => void = () => undefined;
  const wait = new Promise<void>((done) => (go = done));
  return { wait, go: () => go() };
};

beforeEach(() => {
  phone.reset();
  db.meta.clear();
  Object.assign(db, { reads: 0, answer: null, save: null });
  focus.on = true;
  useAccount.setState({ busy: false, status: null });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the card on the Workout page', () => {
  it('the sign-in is lost while the page is open: the card shows with no tap and no new visit', async () => {
    const p = await open(BackupStoppedCard);
    expect(p.words()).toEqual([]);
    await markSignIn(true);
    await p.settle();
    expect(p.words()).toEqual([W.title, W.body, W.signIn, W.notNow]);
  });

  it('the sign-in works again while the page is open: the card goes away with no tap', async () => {
    db.meta.set('cloud_copy_needs_sign_in', '1');
    const p = await open(BackupStoppedCard);
    expect(p.words()).toContain(W.title);
    await markSignIn(false);
    await p.settle();
    expect(p.words()).toEqual([]);
  });

  it('"Not now" in the same moment: a read that began before the tap does not bring the card back', async () => {
    db.meta.set('cloud_copy_needs_sign_in', '1');
    const p = await open(BackupStoppedCard);
    const slow = held();
    db.answer = slow.wait;
    await markSignIn(true);
    await p.tap('backup-stopped-not-now');
    expect(p.words()).toEqual([]);
    slow.go();
    await p.settle();
    expect(p.words()).toEqual([]);
  });

  it('"Not now" in the same moment: the mark written again just after the tap does not bring the card back', async () => {
    db.meta.set('cloud_copy_needs_sign_in', '1');
    const p = await open(BackupStoppedCard);
    const slow = held();
    db.save = slow.wait;
    await p.tap('backup-stopped-not-now');
    await markSignIn(true);
    await p.settle();
    expect(p.words()).toEqual([]);
    slow.go();
    await p.settle();
    expect(p.words()).toEqual([]);
    expect(Number(db.meta.get('backup_stopped_hidden_until'))).toBeGreaterThan(Date.now());
  });

  it('another page is in front: nothing is read there, and the card shows when she comes back', async () => {
    const p = await open(BackupStoppedCard);
    focus.set(false);
    await p.settle();
    const before = db.reads;
    await markSignIn(true);
    await p.settle();
    expect(db.reads).toBe(before);
    expect(p.words()).toEqual([]);
    focus.set(true);
    await p.settle();
    expect(p.words()).toContain(W.title);
  });
});

describe('"Backup and restore" is open', () => {
  const GOOD = 'Backed up with your phone number ending in 43.';

  it('it says "Sign in again" in the moment the sign-in is lost, and the good line when it works again', async () => {
    const p = await open(AccountCard);
    expect(p.words()).toContain(GOOD);
    await markSignIn(true);
    await p.settle();
    expect(p.words()).toContain(ACCOUNT_WORDS.signInAgainTitle);
    expect(p.words()).not.toContain(GOOD);
    await markSignIn(false);
    await p.settle();
    expect(p.words()).toContain(GOOD);
    expect(p.words()).not.toContain(ACCOUNT_WORDS.signInAgainTitle);
  });

  it('never during a sign-in: its own end reads the state', async () => {
    const p = await open(AccountCard);
    useAccount.setState({ busy: true });
    await markSignIn(true);
    await p.settle();
    expect(p.words()).toContain(GOOD);
    expect(p.words()).not.toContain(ACCOUNT_WORDS.signInAgainTitle);
  });
});

it('one listener that fails never stops the next one, and a stopped one hears nothing', async () => {
  const { onSignInMark } = await import('@/cloud/accountMeta');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const heard: string[] = [];
  const stops = [
    onSignInMark(() => {
      throw new Error('broken');
    }),
    onSignInMark(() => void heard.push('second')),
  ];
  await markSignIn(true);
  expect(heard).toEqual(['second']);
  expect(warn).toHaveBeenCalledTimes(1);
  for (const stop of stops) stop();
  await markSignIn(false);
  expect(heard).toEqual(['second']);
  warn.mockRestore();
});
