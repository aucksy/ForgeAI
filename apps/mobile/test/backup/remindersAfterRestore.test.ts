/**
 * R-1300 (T2, T2b): after a restore whose file has workout reminders on, the member hears when the phone keeps them
 * silent: the phone's own question first, then one notice. Nothing in every other case. The four places that restore
 * call it, each after the app shows the restored data.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  steps: [] as string[],
  blocked: [] as ('all' | 'kind' | null)[],
  fail: false,
  on: true,
  status: 'ready',
  answer: false,
  opens: true,
  /** Another question of the app stands on the screen. */
  other: false,
  closed: [] as (() => void)[],
  asked: [] as { title: string; body?: string; confirmLabel: string; cancelLabel?: string }[],
}));
vi.mock('@/tracker/phone/reminders', () => ({
  remindersBlockedBy: async () => {
    if (h.fail) throw new Error('the phone does not say');
    return h.blocked.length > 1 ? h.blocked.shift() : (h.blocked[0] ?? null);
  },
  refreshReminders: async () => void h.steps.push('reminders set'),
}));
vi.mock('@/tracker/services/workoutAlerts', () => ({ ensureAlertPermission: async () => void h.steps.push('phone asks') }));
vi.mock('@/tracker/services/restCard', () => ({
  openChannelSettings: (id: string) => {
    h.steps.push(`opens the switch ${id}`);
    return h.opens;
  },
}));
vi.mock('@/tracker/services/restAlertAccess', () => ({ openFixFor: (s: string) => void h.steps.push(`opens ${s}`) }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: { getState: () => ({ remindersOn: h.on }) } }));
vi.mock('@/onboarding/store/onboardingStore', () => ({ useOnboarding: { getState: () => ({ status: h.status }) } }));
vi.mock('@/components/ui/confirmStore', () => ({
  useConfirmStore: {
    getState: () => ({ request: h.other ? { id: 1 } : null }),
    subscribe: (fn: (s: { request: null }) => void) => {
      h.closed.push(() => {
        h.other = false;
        fn({ request: null });
      });
      return () => undefined;
    },
  },
  askConfirm: async (o: (typeof h.asked)[number]) => {
    h.asked.push(o);
    return h.answer;
  },
}));

import { askAboutRestoredReminders, noteRestoredReminders } from '@/backup/remindersAfterRestore';

const ON = { 'forgeai-phone-prefs': { remindersOn: true } };
const OFF = { 'forgeai-phone-prefs': { remindersOn: false } };

beforeEach(async () => {
  Object.assign(h, { blocked: [null], fail: false, on: true, status: 'ready', answer: false, opens: true });
  await askAboutRestoredReminders(); // takes a note that an earlier test left
  h.steps.length = 0;
  h.asked.length = 0;
});

describe('G2b, G2c: the reminders stay silent', () => {
  it('all pop-ups are blocked and the member refuses: the phone asks, then one notice says why', async () => {
    h.blocked = ['all'];
    noteRestoredReminders(ON);
    await askAboutRestoredReminders();
    expect(h.steps).toEqual(['phone asks']);
    expect(h.asked).toEqual([
      {
        title: 'Your workout reminders are silent',
        body: 'They were on in your backup, but this phone blocks notifications from MettleUp. Allow them to get your reminders.',
        confirmLabel: 'Open settings',
        cancelLabel: 'Not now',
      },
    ]);
  });

  it('"Open settings" opens the page where pop-ups are allowed', async () => {
    h.blocked = ['all'];
    h.answer = true;
    noteRestoredReminders(ON);
    await askAboutRestoredReminders();
    expect(h.steps).toEqual(['phone asks', 'opens off']);
  });

  it('only "Workout reminders" is off: the notice names it, the phone asks nothing, and the button opens that switch', async () => {
    h.blocked = ['kind'];
    h.answer = true;
    noteRestoredReminders(ON);
    await askAboutRestoredReminders();
    expect(h.steps).toEqual(['opens the switch workout-reminders']);
    expect(h.asked[0]?.body).toBe('They were on in your backup, but “Workout reminders” is off in this phone’s settings. Turn it on to get your reminders.');
  });

  it('a phone that cannot open that switch opens the page above it', async () => {
    Object.assign(h, { blocked: ['kind'], answer: true, opens: false });
    noteRestoredReminders(ON);
    await askAboutRestoredReminders();
    expect(h.steps).toEqual(['opens the switch workout-reminders', 'opens off']);
  });

  it('another question of the app gets its answer first', async () => {
    Object.assign(h, { blocked: ['kind'], other: true });
    noteRestoredReminders(ON);
    const done = askAboutRestoredReminders();
    await vi.waitFor(() => expect(h.closed).toHaveLength(1));
    expect(h.asked).toEqual([]);
    h.closed[0]();
    await done;
    expect(h.asked).toHaveLength(1);
  });

  it('speaks once for one restore', async () => {
    h.blocked = ['all'];
    noteRestoredReminders(ON);
    await askAboutRestoredReminders();
    await askAboutRestoredReminders();
    expect(h.asked).toHaveLength(1);
  });
});

describe('G2: the member allows', () => {
  it('the reminders are set, and nothing more is said', async () => {
    h.blocked = ['all', null];
    noteRestoredReminders(ON);
    await askAboutRestoredReminders();
    expect(h.steps).toEqual(['phone asks', 'reminders set']);
    expect(h.asked).toEqual([]);
  });
});

describe('still works: nothing to say', () => {
  const silent = async (blob: Record<string, unknown> | null): Promise<void> => {
    if (blob) noteRestoredReminders(blob as never);
    await askAboutRestoredReminders();
    expect(h.steps).toEqual([]);
    expect(h.asked).toEqual([]);
  };
  it('no restore, or "Add to what\'s here" (it brings no settings)', async () => {
    h.blocked = ['all'];
    await silent(null);
  });
  it('reminders off in the file, or the file does not say', async () => {
    h.blocked = ['all'];
    await silent(OFF);
    await silent({});
  });
  it('nothing blocks them', async () => silent(ON));
  it('no profile yet: the first pages are still up', async () => {
    h.blocked = ['all'];
    h.status = 'welcome';
    await silent(ON);
  });
  it('switched off since the restore', async () => {
    h.blocked = ['all'];
    h.on = false;
    await silent(ON);
  });
  it('a phone that does not answer never breaks the restore', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    h.fail = true;
    await silent(ON);
  });
});

describe('G2d: every place that restores', () => {
  const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8');
  const CALL = 'askAboutRestoredReminders()';
  it('the settings of a backup leave the note, an Undo leaves none', () => {
    expect(src('backup/backupSettings.ts')).toMatch(/if \(opts\?\.fromBackup && !erased\(\)\) noteRestoredReminders\(/);
  });
  it('a file, in Settings and on the first pages: after the app opened on it', () => {
    const t = src('components/settings/BackupFilePanels.tsx');
    expect(t.indexOf(CALL)).toBeGreaterThan(t.indexOf('await onRestored?.()'));
    expect(t).toContain(`if (mode === 'replace') void ${CALL}`); // "Add to what's here" brings no settings
  });
  it('Google Drive, in Settings: after its done line', () => {
    const t = src('components/settings/BackupCard.tsx');
    expect(t.indexOf(CALL)).toBeGreaterThan(t.indexOf('say(DRIVE_RESTORE_WORDS.done)'));
    expect(t.split(CALL)).toHaveLength(3); // also when the data is back but the tidy-up failed
  });
  it('Google Drive, on the first pages: after the app opened on it', () => {
    const t = src('onboarding/components/WelcomeGoogle.tsx');
    expect(t.indexOf(CALL)).toBeGreaterThan(t.indexOf('await useOnboarding.getState().boot()'));
    expect(t.split(CALL)).toHaveLength(3); // also when the data is back but the tidy-up failed
  });
});
