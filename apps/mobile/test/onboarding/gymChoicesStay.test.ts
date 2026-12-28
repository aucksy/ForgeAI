/**
 * R-1278, gym settings after set-up: what a member chose on the join page (trainers, machines, messages) stays when they
 * finish the set-up. The name on the leaderboard and the workouts for gym mates go off there: no join page sets them. The
 * demo load changes no gym setting, because the phone stays in the gym. An erase starts all of them again.
 *
 * Real here: the welcome's store, the phone's clean-up (phoneSync.ts), the saved settings and the gym link. Stand-ins: the
 * database and the phone's own parts (Health Connect, widgets, reminders).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = vi.hoisted(() => new Map<string, string>());
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));
vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => undefined }) }, Platform: { OS: 'android' } }));

const ran = vi.hoisted(() => ({ steps: [] as string[] }));
vi.mock('@/onboarding/db/dataActions', () => ({
  ExistingDataError: class ExistingDataError extends Error {},
  hasMemberProfile: async () => true,
  isDemoData: async () => false,
  completeOnboarding: async () => void ran.steps.push('profile saved'),
  eraseAllData: async () => {
    ran.steps.push('erased');
    return [];
  },
  loadDemoData: async () => void ran.steps.push('demo loaded'),
}));
vi.mock('@/onboarding/eraseDevice', () => ({
  retryForgetPushAddress: async () => undefined,
  forgetPushRetryNote: async () => undefined,
  keepEraseLeft: async () => undefined,
  retryEraseLeft: async () => undefined,
  eraseWatchCopy: async () => [],
}));
vi.mock('@/onboarding/connectGym', () => ({ markWelcomeDone: () => undefined }));
vi.mock('@/onboarding/db/memberSchema', () => ({ initMemberSchema: async () => undefined }));
vi.mock('@/db', () => ({ initDb: async () => undefined, isStaleDbHandle: () => false, reopenDb: async () => undefined, resetDb: async () => undefined, getDb: () => ({}) }));
vi.mock('@/cloud/copyLocal', () => ({ initCloudCopySchema: async () => undefined }));
vi.mock('@/cloud/unitKeeper', () => ({ takeWaitingUnit: async () => undefined }));
vi.mock('@/store/settingsStore', () => ({ useSettings: { getState: () => ({ setUnitSystem: () => undefined }) } }));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/tracker/catalog/catalogSync', () => ({ syncExerciseCatalog: async () => undefined }));
vi.mock('@/tracker/db/historyIndexes', () => ({ ensureHistoryIndexes: async () => undefined }));
vi.mock('@/tracker/db/trackerSchema', () => ({ initTrackerSchema: async () => undefined }));
vi.mock('@/tracker/db/workoutPhotoRepo', () => ({ initWorkoutPhotoSchema: async () => undefined }));
vi.mock('@/tracker/db/routineRepo', () => ({ getRoutine: async () => null }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { setState: () => undefined, getState: () => ({ active: false, discard: async () => undefined }) } }));
vi.mock('@/tracker/store/restTimerStore', () => ({ useRestTimer: { getState: () => ({ skip: () => undefined }) } }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({ useTrackerPrefs: { getState: () => ({ setBodyFigure: () => undefined }) } }));
vi.mock('@/tracker/phone/healthConnect', () => ({ removeWorkoutFromHealth: async () => undefined, retryOwedHealth: async () => undefined, sendWorkoutToHealth: async () => undefined }));
vi.mock('@/tracker/phone/healthRead', () => ({ readHealthWeights: async () => undefined }));
vi.mock('@/tracker/phone/native', () => ({ phoneNative: () => null }));
vi.mock('@/tracker/phone/reminders', () => ({ refreshReminders: async () => undefined }));
vi.mock('@/tracker/phone/widgets', () => ({ clearShortcuts: () => undefined, refreshWidgets: async () => undefined }));
vi.mock('expo-notifications', async () => (await import('./eraseFakes')).fakeNative);
vi.mock('@/theme/appearance', () => ({ setLookChoice: () => undefined }));

import type { OnboardingInput } from '@/onboarding/form';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { useGymShop } from '@/shop/gymStore';
import { applyJoinSharing } from '@/shop/joinSharing';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

const INPUT = {
  name: 'Asha Rao',
  phoneE164: null,
  goal: 'muscle',
  experience: 'beginner',
  age: 0,
  heightCm: 0,
  gymName: 'Iron Temple Fitness',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
} as unknown as OnboardingInput;

const LINK = { memberKey: 'k'.repeat(48), memberId: 'm1', gymId: 'g1', gymName: 'Iron Temple Fitness', joinCode: 'IRON01', name: 'Asha' };
const prefs = () => usePhonePrefs.getState();

/** The switches that the join page saves. */
const joinSwitches = (): Record<string, boolean> => ({
  trainers: prefs().shareWithTrainers,
  trainersToTell: prefs().trainerSharePending,
  machines: prefs().shareMachineUse,
  messages: prefs().gymMessagesOn,
});
/** The switches that a member finds later, in Settings. */
const laterSwitches = (): Record<string, boolean> => ({
  name: prefs().showNameOnBoard,
  nameToTell: prefs().boardNamePending,
  mates: prefs().shareWorkoutsWithGym,
  matesToTell: prefs().mateSharePending,
  reminders: prefs().gymRemindersOn,
});
const JOIN_DEFAULTS = { trainers: false, trainersToTell: false, machines: true, messages: true };
const LATER_DEFAULTS = { name: false, nameToTell: false, mates: false, matesToTell: false, reminders: true };

/** A join on the first pages: the choices are saved first, then the phone is in the gym (gymFirstApi.ts, phoneSignInApi.ts). */
function join(trainers: boolean, machines: boolean, messages: boolean): void {
  applyJoinSharing({ trainers, machines, messages }, prefs());
  useGymShop.getState().setLink(LINK);
}
/** Every gym setting away from its default, as the person before may have left them. */
function personBefore(): void {
  usePhonePrefs.setState({
    shareWithTrainers: true,
    trainerSharePending: true,
    shareMachineUse: false,
    gymMessagesOn: false,
    showNameOnBoard: true,
    boardNamePending: true,
    shareWorkoutsWithGym: true,
    mateSharePending: true,
    gymRemindersOn: false,
  });
}

beforeEach(() => {
  mem.clear();
  ran.steps.length = 0;
  useGymShop.getState().unlink(null);
  prefs().reset();
  useOnboarding.setState({ status: 'welcome', demo: false, busy: false });
});

describe('a gym joined on the first pages, then the set-up ends', () => {
  it('C1: trainers stay on, and the gym is still to be told', async () => {
    join(true, true, true);
    await useOnboarding.getState().complete(INPUT);
    expect(ran.steps).toEqual(['profile saved']);
    expect(joinSwitches()).toEqual({ trainers: true, trainersToTell: true, machines: true, messages: true });
    expect(laterSwitches()).toEqual(LATER_DEFAULTS);
  });

  it('C2: machines and messages that were switched off stay off', async () => {
    join(false, false, false);
    await useOnboarding.getState().complete(INPUT);
    expect(joinSwitches()).toEqual({ trainers: false, trainersToTell: true, machines: false, messages: false });
  });

  it("C4: the next person on the phone joins: only that person's choices count; the name and the gym mates are off, and the gym is told", async () => {
    personBefore();
    join(false, true, true);
    await useOnboarding.getState().complete(INPUT);
    expect(joinSwitches()).toEqual({ trainers: false, trainersToTell: true, machines: true, messages: true });
    expect(laterSwitches()).toEqual({ name: false, nameToTell: true, mates: false, matesToTell: true, reminders: true });
  });

  it('still works: the next person on the phone joins no gym: nothing of the person before is left', async () => {
    personBefore();
    await useOnboarding.getState().complete(INPUT);
    expect(joinSwitches()).toEqual(JOIN_DEFAULTS);
    expect(laterSwitches()).toEqual(LATER_DEFAULTS);
  });

  it("still works: the phone's own settings start again (workout reminders, Health Connect)", async () => {
    join(true, true, true);
    usePhonePrefs.setState({ remindersOn: true, healthConnect: true, healthWeightOn: true });
    await useOnboarding.getState().complete(INPUT);
    expect(prefs()).toMatchObject({ remindersOn: false, healthConnect: false, healthWeightOn: false });
  });
});

describe('the demo is loaded', () => {
  it('C3: in a gym, every gym setting stays as it was; the workout reminders stop', async () => {
    useGymShop.getState().setLink(LINK);
    personBefore();
    usePhonePrefs.setState({ remindersOn: true });
    await useOnboarding.getState().loadDemo();
    expect(ran.steps).toEqual(['demo loaded']);
    expect(joinSwitches()).toEqual({ trainers: true, trainersToTell: true, machines: false, messages: false });
    expect(laterSwitches()).toEqual({ name: true, nameToTell: true, mates: true, matesToTell: true, reminders: false });
    expect(prefs().remindersOn).toBe(false);
  });

  it('still works: in no gym, every gym setting starts again', async () => {
    personBefore();
    await useOnboarding.getState().loadDemo();
    expect(joinSwitches()).toEqual(JOIN_DEFAULTS);
    expect(laterSwitches()).toEqual(LATER_DEFAULTS);
  });
});

describe('still works: an erase', () => {
  it('starts every gym setting again, also when the gym link is still there', async () => {
    useGymShop.getState().setLink(LINK);
    personBefore();
    await useOnboarding.getState().erase();
    expect(ran.steps).toEqual(['erased']);
    expect(joinSwitches()).toEqual(JOIN_DEFAULTS);
    expect(laterSwitches()).toEqual(LATER_DEFAULTS);
  });
});
