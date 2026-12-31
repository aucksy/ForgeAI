/**
 * R-870 (openspec/changes/plus-buying-safe, design D4 and D9): the Plan page sells only when the check says "nothing is
 * owned"; every other answer has its own line and one button. "Write to us" opens the help page with the help code in the
 * box. "Delete my account" names the store that goes on charging. The pages are drawn for real (test/helpers/draw.ts) on the
 * app's own playBilling and plan store; the store module, the server and the phone are made up. Android and iPhone.
 */
import Module from 'node:module';

import { createElement } from 'react';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Drawn } from '../helpers/draw';

const h = vi.hoisted(() => {
  process.env.EXPO_PUBLIC_IPHONE_STOREKIT_TEST = '1';
  const prices = JSON.stringify({ monthly: '₹99', yearly: '₹599', lifetime: '₹2,499' });
  const s = {
    iphone: false,
    live: true,
    appleTest: true,
    server: null as unknown,
    /** The words after "?plus=" in the address of the help page. */
    plus: undefined as string | undefined,
    went: [] as string[],
    told: [] as string[],
    asked: [] as { title: string; body: string }[],
  };
  return {
    s,
    ownedTokens: vi.fn<(...a: string[]) => Promise<string>>(async () => '[]'),
    prices: vi.fn<(...a: string[]) => Promise<string>>(async () => prices),
    buy: vi.fn<(...a: string[]) => Promise<string>>(async () => 'cancelled'),
    finish: async () => 'finished',
    acknowledgeOwned: async () => '',
    storeKitTestLaunch: () => s.appleTest,
    askPlusCheck: vi.fn<(t: unknown) => Promise<unknown>>(async () => s.server),
  };
});

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('react-native-svg', () => ({ default: 'View', Path: () => null }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-router', () => {
  const router = { push: (to: string) => void h.s.went.push(to), back: () => undefined, canGoBack: () => false };
  return { useRouter: () => router, useLocalSearchParams: () => ({ plus: h.s.plus }), useFocusEffect: () => undefined, Redirect: () => createElement('Text', null, 'left the page') };
});
vi.mock('@forgeai/theme', async (orig) => ({
  ...((await orig()) as object),
  get MEMBER_PAYMENTS_LIVE() {
    return h.s.live;
  },
}));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => h.s.iphone }));
vi.mock('@/lib/tell', () => ({ tell: async (words: string) => void h.s.told.push(words) }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, warn: () => undefined, thud: () => undefined }));
vi.mock('@/plan/plusServer', () => ({ currentUserId: async () => 'u1', askPlusCheck: h.askPlusCheck, askPlanDay: async () => null, askPlusLife: async () => null, lifeUserId: async () => null }));
vi.mock('@/db', () => ({ initDb: async () => undefined, getDb: () => { throw new Error('not used here'); }, getMeta: async () => null, setMeta: async () => undefined }));
vi.mock('@/shop/gymStore', async () => ({ useGymShop: Object.assign((await (await import('../helpers/draw')).storePart({ link: null })) as object, { persist: { hasHydrated: () => true } }) }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ active: false, hydrated: true }), subscribe: () => () => undefined } }));
vi.mock('@/tracker/services/restCard', () => ({ setWatchLock: () => undefined }));
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
// The member card of the gift (R-1425) has its own tests: plusLifeHostDrawn.test.ts.
vi.mock('@/plan/life/LifeCard', () => ({ LifeCard: () => null, lifeCardHeight: () => 200 }));
vi.mock('@/plan/life/useLifeCard', () => ({ useLifeCard: () => ({ ready: false }) }));
vi.mock('@/components/ui', async () => ({
  ...(await import('../helpers/draw')).kitPart(),
  // She reads the question and says no.
  askConfirm: async (q: { title: string; body: string }) => {
    h.s.asked.push({ title: q.title, body: q.body });
    return false;
  },
}));

// The help page: only its box and its button matter here.
vi.mock('@/components/feedback/FeedbackComposer', () => ({
  AiPrivacyLine: () => null,
  FeedbackComposer: (p: { text: string; onText: (t: string) => void }) => createElement('TextInput', { testID: 'box', value: p.text, onChangeText: p.onText } as object),
}));
vi.mock('@/components/feedback/HelpQuestions', () => ({ HelpQuestions: () => null }));
vi.mock('@/components/feedback/WatchLogSwitch', () => ({ WatchLogSwitch: () => null, useWatchLog: () => ({ available: false, on: false, setOn: () => undefined }) }));
vi.mock('@/components/HelpVideoRow', () => ({ HelpVideosSection: () => null }));
vi.mock('@/components/settings/SettingRow', () => ({ ToggleRow: () => null }));
vi.mock('@/components/settings/SettingsPage', () => ({ SettingsPage: (p: { children?: unknown }) => p.children, useHoldLeave: () => undefined }));
vi.mock('@/lib/feedback', () => ({ FEEDBACK_WORDS: { intro: '', placeholder: '' }, sendFeedback: async () => ({ ok: true }), sentNote: () => null }));
vi.mock('@/lib/feedbackButtonStore', async () => ({ useFeedbackButton: await (await import('../helpers/draw')).storePart({ enabled: true, load: async () => undefined, setEnabled: () => undefined }) }));
vi.mock('@/lib/helpHistory', () => ({ HELP_HISTORY_WORDS: { sending: '' } }));
vi.mock('@/lib/watchDiag', () => ({ sendWatchLog: async () => 'none', WATCH_LOG_WORDS: { sent: '', notSent: '' } }));

// The two places that delete the account.
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/components/ui/PressScale', () => ({ PressScale: 'Pressable' }));
vi.mock('@/components/LookBadge', () => ({ Badge: () => null }));
vi.mock('@/components/DangerLink', () => {
  const link = (p: { label: string; onPress: () => void }) => createElement('Pressable', { onPress: p.onPress } as object, createElement('Text', null, p.label));
  return { DangerLink: link, PlainLink: link };
});
vi.mock('@/components/settings/PhoneBackup', () => ({ PhoneBackup: () => null }));
vi.mock('@/components/settings/Under18Status', () => ({ Under18Status: () => null, useUnder18State: () => [null, async () => undefined] }));
vi.mock('@/components/settings/sendFirst', () => ({ sendFirst: async () => ({ unsent: false, hasMedia: false }) }));
vi.mock('@/onboarding/phoneSignInApi', () => ({ usePhoneSignInShown: () => true }));
vi.mock('@/onboarding/components/SignFirst', () => ({ AppleButton: () => null }));
vi.mock('@/onboarding/db/dataActions', () => ({ countOwnWorkouts: async () => 0 }));
vi.mock('@/onboarding/demoRemoval', () => ({ confirmAndRemoveDemo: async () => false }));
vi.mock('@/onboarding/eraseDevice', () => ({ eraseGymNote: () => null, healthConnectWasUsed: async () => false }));
vi.mock('@/onboarding/store/onboardingStore', async () => ({ useOnboarding: await (await import('../helpers/draw')).storePart({ demo: false, loadDemo: async () => undefined, erase: async () => [], refreshDemoFlag: async () => undefined }) }));
vi.mock('@/shop/installReferrer', () => ({ closeReferrer: async () => undefined }));
vi.mock('@/shop/JoinAgreement', () => ({ JoinAgreement: () => null }));
vi.mock('@/shop/useTermsAgreement', () => ({ useTermsAgreement: () => ({ ask: false, ticked: true, tick: () => undefined, check: async () => null }) }));
vi.mock('@/store/backupStore', () => ({ driveUsedOnThisPhone: async () => false }));
vi.mock('@/theme/appearance', async () => ({ useAppearance: await (await import('../helpers/draw')).storePart({ scheme: 'dark' }) }));
vi.mock('@/store/accountStore', async () => ({
  useAccount: await (await import('../helpers/draw')).storePart({
    configured: true,
    account: { userId: 'u1', email: null, name: null, since: 1, phoneEnd: '43' },
    status: null,
    busy: false,
    note: null,
    init: async () => undefined,
    refreshStatus: async () => undefined,
    deleteAccount: async () => {
      throw new Error('she said no');
    },
  }),
  followCopyStatus: () => () => undefined,
}));

// The native module is loaded with require() inside a function, which vi.mock does not reach (as f462PlusStays).
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'expo-modules-core') return { requireOptionalNativeModule: (n: string) => (n === 'ForgeBilling' ? h : null) };
  return realLoad.call(this, request, ...rest);
};
afterAll(() => {
  loader._load = realLoad;
});

const NOTHING = { ok: true, owned: null, known: false, until: null, today: '2026-12-30' };
const YEAR = { ok: true, owned: 'yearly', known: true, until: '2027-06-01', today: '2026-12-30' };
const CODE = '1a2b3c4d-9f8e7d6c';
const OTHER = { ...NOTHING, other: true, help: CODE };
const WAITS = { ...NOTHING, waiting: true };
const SAY = {
  notChecked: 'We could not check if you already have MettleUp Plus. Try again before you buy, so you do not pay two times.',
  elsewhere: 'A payment for MettleUp Plus is still waiting. Plus opens when it goes through.',
  other: {
    play: "This Google account's MettleUp Plus belongs to another MettleUp account. Sign in to that account, or write to us from Settings > Help.",
    apple: "This Apple Account's MettleUp Plus belongs to another MettleUp account. Sign in to that account, or write to us from Settings > Help.",
  },
  google: 'Deleting your account does not stop your Google Play subscription. Cancel it in Google Play, or Google keeps charging you.',
  appleGoesOn: 'Deleting your account does not stop your Apple subscription. Cancel it in your Apple Account settings, or Apple keeps charging you.',
};

let page: Drawn | null = null;
let plan: typeof import('@/plan/memberPlanStore');

/** Draws one page of the app, loaded fresh with the switches as they stand now. */
async function open(what: 'plan' | 'help' | 'account' | 'erase', bought: Record<string, unknown> | null = null): Promise<Drawn> {
  vi.resetModules();
  const { draw, phone } = await import('../helpers/draw');
  phone.reset();
  phone.os = h.s.iphone ? 'ios' : 'android';
  plan = await import('@/plan/memberPlanStore');
  await plan.useMemberPlan.persist.rehydrate();
  // The free month ended long ago.
  plan.useMemberPlan.setState({ trialStartedOn: '2026-10-01', bought: bought as never });
  const part =
    what === 'plan'
      ? (await import('@/app/plus')).default
      : what === 'help'
        ? (await import('@/app/settings/feedback')).default
        : what === 'account'
          ? (await import('@/components/settings/AccountCard')).AccountCard
          : (await import('@/components/settings/DataCard')).DataCard;
  const p = draw(createElement(part as () => null));
  page = p;
  await p.settle();
  return p;
}
async function pass(p: Drawn, ms: number): Promise<void> {
  vi.advanceTimersByTime(ms);
  await p.settle();
}
const LINES = ['plus-checking', 'plus-waiting', 'plus-other-account', 'plus-unclear', 'plus-not-checked', 'plus-buy'];
/** Exactly this one part of the buying section shows. */
function only(p: Drawn, testID: string): void {
  expect(LINES.filter((id) => p.has(id))).toEqual([testID]);
}
const silence = (): void => {
  h.ownedTokens.mockImplementation(() => new Promise<string>(() => undefined));
};
const waitingHere = (): string =>
  JSON.stringify([h.s.iphone ? { kind: 'subscription', product: 'mettleup_plus_yearly', token: 'a.b.c', state: 'pending' } : { kind: 'subscription', product: 'mettleup_plus', token: 't1', state: 'pending' }]);

beforeEach(() => {
  Object.assign(h.s, { iphone: false, live: true, appleTest: true, server: NOTHING, plus: undefined, went: [], told: [], asked: [] });
  h.ownedTokens.mockReset();
  h.ownedTokens.mockImplementation(async () => '[]');
  h.buy.mockReset();
  h.buy.mockImplementation(async () => 'cancelled');
  h.prices.mockClear();
  h.askPlusCheck.mockClear();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: new Date(2026, 11, 30, 12, 0, 0) });
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe.each(['play', 'apple'] as const)('R-870: the Plan page (%s)', (store) => {
  beforeEach(() => {
    h.s.iphone = store === 'apple';
  });

  it('nothing is owned: the three buttons', async () => {
    const p = await open('plan');
    only(p, 'plus-buy');
    expect(p.words().filter((w) => w.includes('₹'))).toHaveLength(3);
  });

  it('no answer: it says so, with no buy button; "Try again" asks again and then the buttons come', async () => {
    silence();
    h.s.server = null;
    const p = await open('plan');
    only(p, 'plus-checking');
    await pass(p, 8_000);
    only(p, 'plus-not-checked');
    expect(p.words()).toContain(SAY.notChecked);
    h.ownedTokens.mockImplementation(async () => '[]');
    h.s.server = NOTHING;
    await p.tap('Try again');
    only(p, 'plus-buy');
  });

  it('a payment that waits in this store: the waiting line, no buy button', async () => {
    h.ownedTokens.mockImplementation(async () => waitingHere());
    const p = await open('plan');
    only(p, 'plus-waiting');
    expect(p.words()).not.toContain(SAY.elsewhere);
  });

  it('a payment that waits on another phone: its own line, no buy button', async () => {
    h.s.server = WAITS;
    const p = await open('plan');
    only(p, 'plus-waiting');
    expect(p.words()).toContain(SAY.elsewhere);
  });

  it('the purchase of another account: the line, and "Write to us" opens the help page with the code', async () => {
    h.s.server = OTHER;
    const p = await open('plan');
    only(p, 'plus-other-account');
    expect(p.words()).toContain(SAY.other[store]);
    await p.tap('Write to us');
    expect(h.s.went).toEqual([`/settings/feedback?plus=${CODE}`]);
  });

  it('a purchase with no clear end: no buy button until the check is clear', async () => {
    const p = await open('plan');
    h.buy.mockImplementation(async () => {
      h.s.server = null;
      return 'unclear';
    });
    await p.tap(p.words().find((w) => w.includes('₹599')) ?? '');
    for (let i = 0; i < 8 && h.s.told.length === 0; i += 1) await pass(p, 8_000);
    expect(h.s.told).toHaveLength(1);
    expect(h.s.told[0]).toMatch(/checking your payment/i);
    only(p, 'plus-unclear');
    h.s.server = NOTHING;
    await p.tap('Try again');
    only(p, 'plus-buy');
  });

  it('"I already paid": the button says it works, and the page keeps what the answer was', async () => {
    const p = await open('plan');
    let go: (v: string) => void = () => undefined;
    h.ownedTokens.mockImplementation(() => new Promise<string>((done) => (go = done)));
    h.s.server = OTHER;
    const { plusWordsFor } = await import('@/plan/planWords');
    const W = plusWordsFor(store);
    await p.tap(W.restore);
    expect(p.words()).toContain(W.checking);
    expect(p.words()).not.toContain(W.restore);
    go('[]');
    await p.settle();
    expect(h.s.told).toEqual([SAY.other[store]]);
    only(p, 'plus-other-account');
    expect(p.words()).toContain(W.restore);
  });

  it('"I already paid" with a payment that waits: never "nothing found" and never the buttons', async () => {
    const p = await open('plan');
    h.s.server = WAITS;
    const { plusWordsFor } = await import('@/plan/planWords');
    await p.tap(plusWordsFor(store).restore);
    expect(h.s.told).toEqual([SAY.elsewhere]);
    only(p, 'plus-waiting');
  });

  it('a check in the background changes the page with no tap', async () => {
    silence();
    h.s.server = null;
    const p = await open('plan');
    await pass(p, 8_000);
    only(p, 'plus-not-checked');
    h.ownedTokens.mockImplementation(async () => '[]');
    h.s.server = YEAR;
    const { checkOwned } = await import('@/plan/playBilling');
    void checkOwned(true);
    await p.settle();
    // Plus is open now, so the whole buying section goes.
    expect(LINES.filter((id) => p.has(id))).toEqual([]);
    expect(plan.useMemberPlan.getState().bought?.option).toBe('yearly');
  });

  it('the buttons go when a later check in the background gets no answer: somebody else can be signed in now', async () => {
    const p = await open('plan');
    only(p, 'plus-buy');
    h.s.server = null;
    const { checkOwned } = await import('@/plan/playBilling');
    void checkOwned(true);
    await p.settle();
    only(p, 'plus-not-checked');
  });

  it('a plan of this account that is over, and the server is away: no buy button', async () => {
    h.s.server = null;
    const p = await open('plan', { option: 'monthly', known: true, until: '2026-12-20', checkedOn: '2026-12-19', by: 'u1' });
    await pass(p, 8_000);
    only(p, 'plus-not-checked');
  });

  it('NEGATIVE, buying off: nothing of it shows, and nobody is asked', async () => {
    h.s.live = false;
    h.s.appleTest = false;
    const p = await open('plan');
    await pass(p, 10_000);
    expect(LINES.filter((id) => p.has(id))).toEqual([]);
    expect(p.has('plus-restore')).toBe(false);
    expect(p.text()).not.toContain('₹');
    expect(h.ownedTokens).not.toHaveBeenCalled();
    expect(h.prices).not.toHaveBeenCalled();
    expect(h.askPlusCheck).not.toHaveBeenCalled();
  });
});

describe('R-870: the Plan page on an iPhone whose buyer must ask a parent', () => {
  it('the waiting line stays, and no buy button comes back, although the list of Apple is empty', async () => {
    h.s.iphone = true;
    const p = await open('plan');
    h.buy.mockImplementation(async () => 'pending');
    await p.tap(p.words().find((w) => w.includes('₹599')) ?? '');
    await p.settle();
    only(p, 'plus-waiting');
    const { checkOwned } = await import('@/plan/playBilling');
    void checkOwned(true);
    await p.settle();
    only(p, 'plus-waiting');
    expect(p.words()).not.toContain(SAY.elsewhere);
  });
});

describe('R-870: the help page', () => {
  it('a good code fills the box once; she can change it', async () => {
    h.s.plus = CODE;
    const p = await open('help');
    expect(p.value('box')).toBe(`My MettleUp Plus is on another MettleUp account. My code is ${CODE}.`);
    await p.type('box', 'My own words');
    expect(p.value('box')).toBe('My own words');
  });

  it.each([undefined, '', 'hello', `${CODE}x`, `${CODE} and more`, '1A2B3C4D-9F8E7D6C'])('NEGATIVE: "%s" leaves the box empty', async (word) => {
    h.s.plus = word;
    const p = await open('help');
    expect(p.value('box')).toBe('');
  });
});

describe.each(['android', 'iphone'] as const)('R-870: "Delete my account" names the store that goes on (%s)', (os) => {
  const question = async (where: 'account' | 'erase', bought: Record<string, unknown> | null): Promise<string> => {
    h.s.asked = [];
    page?.unmount();
    const p = await open(where, bought);
    if (where === 'erase') await p.tap('Erase all data');
    await p.tap('Delete my account');
    expect(h.s.asked).toHaveLength(1);
    return h.s.asked[0].body;
  };
  const bought = (option: string, store: 'apple' | null): Record<string, unknown> => ({ option, known: true, until: '2027-06-01', checkedOn: '2026-12-30', by: 'u1', ...(store ? { store } : {}) });
  beforeEach(() => {
    h.s.iphone = os === 'iphone';
  });

  it.each(['account', 'erase'] as const)('%s: a plan of Google, a plan of Apple, whatever phone this is', async (where) => {
    const google = await question(where, bought('monthly', null));
    expect(google).toContain(SAY.google);
    expect(google).not.toContain(SAY.appleGoesOn);
    const apple = await question(where, bought('yearly', 'apple'));
    expect(apple).toContain(SAY.appleGoesOn);
    expect(apple).not.toContain(SAY.google);
  });

  it.each(['account', 'erase'] as const)('NEGATIVE, %s: Plus for life, no plan, or buying off: neither line', async (where) => {
    const said = [await question(where, bought('lifetime', null)), await question(where, null)];
    h.s.live = false;
    h.s.appleTest = false;
    said.push(await question(where, bought('monthly', null)), await question(where, bought('yearly', 'apple')));
    for (const body of said) {
      expect(body).not.toContain(SAY.google);
      expect(body).not.toContain(SAY.appleGoesOn);
    }
  });

  it('NEGATIVE: "Start over" keeps the account, so it says nothing about the store', async () => {
    const p = await open('erase', bought('monthly', null));
    await p.tap('Erase all data');
    await p.tap('Start over on this phone');
    expect(h.s.asked).toHaveLength(1);
    expect(h.s.asked[0].body).not.toContain(SAY.google);
  });
});
