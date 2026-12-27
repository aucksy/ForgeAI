/**
 * Onboarding night build, integration (15 Dec 2026): the joins between builder S (sign-in, welcome-back mark),
 * builder J (join screen, back mode) and builder G (Gym tab door, Find my gym). Final-merge items 1-7.
 * Both phones: none of this has a Platform branch (checked below where it matters).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const meta = new Map<string, string>();
const complete = vi.fn(async (_p: unknown) => undefined);
let profileSaved = false;

vi.mock('@/db', () => ({
  getMeta: vi.fn(async (k: string) => meta.get(k) ?? null),
  setMeta: vi.fn(async (k: string, v: string) => void meta.set(k, v)),
}));
vi.mock('@/cloud/copySync', () => ({ setCopyPaused: vi.fn(), bringBackCopy: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/cloud/accountMeta', () => ({ MERGE_PENDING_KEY: 'merge_pending' }));
vi.mock('@/onboarding/db/dataActions', () => ({ hasMemberProfile: vi.fn(async () => profileSaved) }));
vi.mock('@/onboarding/store/onboardingStore', () => ({
  useOnboarding: { getState: () => ({ complete: async (p: unknown) => { await complete(p); profileSaved = true; } }) },
}));
vi.mock('@/onboarding/connectGym', () => ({ takeWelcomeDone: vi.fn() }));

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

const PROFILE = { name: 'Priya Shah', gymName: 'Crispy Curves', unitSystem: 'metric', bodyWeightKg: 61, goal: 'strength' };
const mark = (gymName: string | null = 'Crispy Curves') =>
  JSON.stringify({ back: { firstName: 'Priya', workouts: 12, photoUrl: null, gymCode: null, gymName }, profile: PROFILE });

beforeEach(() => {
  meta.clear();
  complete.mockClear();
  profileSaved = false;
});

describe('item 1: the welcome-back details carry her saved gym name', () => {
  it('welcomeBackFrom and a reopened mark both keep the gym name, so her own gym matches', async () => {
    const { welcomeBackFrom, parseWelcomeBackMark } = await import('@/onboarding/welcomeBackMark');
    expect(welcomeBackFrom({ name: 'Priya Shah', gym_name: ' Crispy Curves ' }, 12, null)?.gymName).toBe('Crispy Curves');
    expect(parseWelcomeBackMark(mark())?.back.gymName).toBe('Crispy Curves');
    const { backFindRoute } = await import('@/onboarding/welcomeBack');
    const gym = { gymId: 'g1', gymName: 'Crispy Curves', joinCode: '3A9DE2' };
    const back = parseWelcomeBackMark(mark())!.back;
    // Her own gym is the one found: it joins (no second "confirm your gym" screen).
    expect(backFindRoute({ taken: false, gymName: back.gymName ?? null, gyms: [gym as never] }).kind).toBe('auto');
  });
  it('must not: a solo lifter (no gym name) gets no back mode', async () => {
    const { welcomeBackFrom } = await import('@/onboarding/welcomeBackMark');
    expect(welcomeBackFrom({ name: 'Priya', gym_name: '' }, 4, null)).toBeNull();
  });
});

describe('item 4: every way out of back mode keeps her saved profile (data loss class)', () => {
  it('finishWelcomeBack sets the app up from her SAVED profile, and a join names the new gym', async () => {
    meta.set('welcome_back', mark());
    const { finishWelcomeBack } = await import('@/onboarding/welcomeBackMark');
    expect(await finishWelcomeBack({ gymName: 'Iron Den' })).toBe(true);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete.mock.calls[0]![0]).toEqual({ ...PROFILE, gymName: 'Iron Den' });
    expect(meta.get('welcome_back')).toBe('');
  });
  it('"Verify later" (no gym joined) keeps her saved gym name and body weight', async () => {
    meta.set('welcome_back', mark());
    const { finishWelcomeBack } = await import('@/onboarding/welcomeBackMark');
    expect(await finishWelcomeBack({ gymName: '' })).toBe(true);
    expect(complete.mock.calls[0]![0]).toEqual(PROFILE);
  });
  it('must not: with no mark nothing is set up and the caller goes its own way', async () => {
    const { finishWelcomeBack } = await import('@/onboarding/welcomeBackMark');
    expect(await finishWelcomeBack()).toBe(false);
    expect(complete).not.toHaveBeenCalled();
  });
  it('the straight-in finish (join, Verify later, Back, found gym) leaves through finishWelcomeBack when a mark waits', () => {
    const f = src('onboarding/phoneSignInApi.ts');
    const fn = f.slice(f.indexOf('export async function finishStraightIn'), f.indexOf('export function straightInHeld'));
    const guard = fn.indexOf('readWelcomeBack()');
    expect(guard).toBeGreaterThan(-1);
    // The guard runs before any default profile is made or saved.
    expect(guard).toBeLessThan(fn.indexOf('straightInDraft('));
    expect(guard).toBeLessThan(fn.indexOf('.complete(input)'));
    expect(fn).toMatch(/finishWelcomeBack\(\{ gymName \}\)/);
    expect(fn).not.toMatch(/Platform\.OS/);
  });
});

describe('items 2 and 3: back mode opens from the sign-in and after a kill', () => {
  it('the sign-in back answer and a reopened mark both draw the back-mode join screen; the setup steps wait', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w).toMatch(/const wb = welcomeBackOf\(d\);\s*setBack\(wb\);/);
    expect(w).toMatch(/if \(mark\) setBack\(mark\.back\);/);
    const steps = w.slice(w.indexOf('const stepsNow ='), w.indexOf('useEffect(', w.indexOf('const stepsNow =')));
    expect(steps).toContain('back == null');
    expect(steps).toContain("backHold === 'none'");
    // S's firstScreen says 'steps' once signed in: J's join screen and back mode must still show then.
    expect(w).toContain("const pastSignIn = firstView === 'today' || firstView === 'steps';");
    expect(w).toMatch(/quiet: pastSignIn && quietJoinShown\(\{ android: true,/);
    expect(w).not.toContain("firstView === 'today' &&");
  });
});

describe('item 5: several gyms in back mode open "Pick your gym" with no second WhatsApp', () => {
  const gyms = [
    { gymId: 'a', gymName: 'Iron Den', joinCode: 'AAA111' },
    { gymId: 'b', gymName: 'Crispy Curves', joinCode: 'BBB222' },
  ];
  it('the list is kept once, for Find my gym, while the proof is fresh', async () => {
    const p = await import('@/onboarding/backPick');
    p.holdBackPick(gyms, 'proof-1', '9876543210', 1000);
    expect(p.backPickWaiting(2000)).toBe(true);
    // join-one-journey (4.1): the number that WhatsApp verified goes with the proof, so "Join <gym>" names it.
    expect(p.backPickList(2000)).toEqual({ gyms, proof: 'proof-1', mobile: '9876543210' });
    expect(p.backPickList(2000)).toBeNull();
  });
  it('must not: an expired proof or a single gym gives no list', async () => {
    const p = await import('@/onboarding/backPick');
    p.holdBackPick(gyms, 'proof-1', '9876543210', 0);
    expect(p.backPickWaiting(p.BACK_PICK_MS + 1)).toBe(false);
    expect(p.backPickList(p.BACK_PICK_MS + 1)).toBeNull();
    p.holdBackPick(gyms.slice(0, 1), 'proof-1', '9876543210', 0);
    expect(p.backPickList(1)).toBeNull();
  });
  it('wiring: back mode keeps the list, the app opens Find my gym on it, Find my gym starts on the pick', () => {
    const g = src('onboarding/gymFirstApi.ts');
    expect(g).toContain("if (route.kind === 'pick') holdBackPick(route.gyms, proof, useGymFirst.getState().triedNumber);");
    const l = src('app/_layout.tsx');
    expect(l).toMatch(/if \(backPickWaiting\(\)\) router\.push\(BACK_PICK_PATH as never\);/);
    const f = src('app/find-gym.tsx');
    expect(f).toMatch(/pick === 'back' \? backPickList<FoundGym>\(\) : null/);
    // The join gets the number that the proof is for, never the one that the profile fills into the box.
    expect(f).toContain("{ kind: 'found', gyms: l.gyms, proof: l.proof, mobile: l.mobile }");
    expect(f).toContain("{ kind: 'found', gyms: a.gyms, proof, mobile }");
    expect(f).toContain("if (proof !== 'qa') rememberFound(proof, gym, mobile);");
    expect(f).toContain('join(onlyGym.proof, onlyGym.gyms[0], onlyGym.mobile)');
    expect(f).toContain('join(step.proof, g, step.mobile)');
  });
});

describe('item 6: "Start training" lands by afterSetupPath; an iPhone with a lost gym code opens Find your gym', () => {
  it('the page and the way out of the welcome', async () => {
    // The file mocks connectGym for the account store (takeWelcomeDone); this check needs the real module.
    // join-one-journey A3 (F481): the memory mark is gone (it was lost with a closed app, and a saved profile never set
    // it); connectGym.findGymAskDue decides now (test/onboarding/findGymAsk.test.ts).
    const c = await vi.importActual<typeof import('@/onboarding/connectGym')>('@/onboarding/connectGym');
    expect(c.findGymPath('iphonecode')).toBe('/find-gym?from=iphonecode');
    // R-1103 #1: every way out of the welcome lands on the Workout tab, with or without a gym.
    expect(c.afterSetupPath({ inGym: false })).toBe('/workout');
  });
  it('wiring: the sign-in findGym answer opens the setup steps; the layout asks the rule; no Connect your gym call', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    // F370: the steps start by themselves once the sign-in page let go (stepsNow), on both phones.
    expect(w).toContain('if (stepsNow) beginSteps(draft.name.trim().length > 0);');
    expect(w).toContain('setSignFirstPassed(true);');
    const l = src('app/_layout.tsx');
    expect(l).toContain('void joinPathAtStart({');
    expect(l).not.toContain('connectGymAfterWelcome(');
    expect(w + l + src('onboarding/connectGym.ts')).not.toMatch(/IphoneCodeLost\(/);
  });
});

describe('item 7: Find my gym asks "another account?" first and shows "This number is on another account"', () => {
  it('the proof is checked before the gym search, and a taken number never searches or joins', () => {
    const f = src('app/find-gym.tsx');
    const fn = f.slice(f.indexOf('const search = useCallback('), f.indexOf('// R-1060 (D8)'));
    const ask = fn.indexOf('const check = await numberCheckNow(proof);');
    expect(ask).toBeGreaterThan(-1);
    expect(ask).toBeLessThan(fn.indexOf('await findGyms(proof, first)'));
    expect(fn.slice(ask, fn.indexOf('await findGyms('))).toContain("setStep({ kind: 'taken' });");
  });
  it('the taken card is J\'s NumberTaken component, used as the verify screen uses it (no sign-in button while signed in)', () => {
    const f = src('app/find-gym.tsx');
    expect(f).toContain("import { NumberTaken } from '@/onboarding/components/NumberTaken';");
    expect(f).toMatch(/step\.kind === 'taken' \? \(\s*<NumberTaken shown=\{`\+91 \$\{shownNumber\(mobile10\(phone\) \?\? phone\)\}`\} buttons=\{numberTakenButtons\(1\)\} onAnother=\{anotherNumber\} onLater=\{leave\} \/>/);
  });
  it('must not: "Use another number" keeps no old number and no old error; nothing about a join is kept', () => {
    const f = src('app/find-gym.tsx');
    const fn = f.slice(f.indexOf('const anotherNumber = (): void => {'));
    const body = fn.slice(0, fn.indexOf('};'));
    expect(body).toContain("setPhone('');");
    expect(body).toContain('setError(null);');
    expect(body).toContain("setStep({ kind: 'form' });");
    expect(body).not.toMatch(/rememberFound|router\.replace\(joinPath/);
    expect(f).not.toMatch(/Platform\.OS[^\n]*taken/);
  });
});

describe('J8 app bug: "Change" after a join that the gym list did not confirm keeps the verify form', () => {
  it('a held join that already JOINED stays on the verify screen at the form step (Change / Verify your number again)', async () => {
    const { inviteProgress } = await import('@/onboarding/joinVerified');
    expect(inviteProgress({ heldHere: true, step: 'form', switching: false, joined: true })).toBe(true);
    expect(inviteProgress({ heldHere: true, step: 'notOnList', switching: false, joined: true })).toBe(true);
  });
  it('must not: a fresh join not yet joined shows the Quiet join screen at the form step (D1), and another gym never counts', async () => {
    const { inviteProgress } = await import('@/onboarding/joinVerified');
    expect(inviteProgress({ heldHere: true, step: 'form', switching: false, joined: false })).toBe(false);
    expect(inviteProgress({ heldHere: false, step: 'notOnList', switching: false, joined: true })).toBe(false);
    expect(inviteProgress({ heldHere: true, step: 'form', switching: true, joined: false })).toBe(true);
  });
  it('wiring: InviteScreen uses it with the held join\'s joined flag', () => {
    const i = src('shop/InviteScreen.tsx');
    expect(i).toContain('const progress = inviteProgress({ heldHere, step, switching, joined: held?.joined === true });');
  });
});

describe('item 10: no gym has the number: the Recommend button on one line, "Not now" a text link', () => {
  it('the Recommend button keeps its label on one line (smaller text only in that button), both phones', () => {
    const f = src('app/find-gym.tsx');
    // join-one-journey B1: "Scan the QR code at your gym" is the main button now; Recommend is the plainer one.
    expect(f).toContain('<GhostButton label={RECOMMEND_BUTTON} icon="send" oneLine onPress={recommend} testID="find-gym-recommend" />');
    const b = src('components/ui/GhostButton.tsx');
    expect(b).toContain('numberOfLines={oneLine ? 1 : undefined}');
    expect(b).toContain('adjustsFontSizeToFit={oneLine}');
    expect(b).not.toMatch(/Platform\.OS/);
  });
  it('"Not now" is a text link (prototype findNone), not a third big button', () => {
    const f = src('app/find-gym.tsx');
    expect(f).toContain('<TextLink label={FIND_GYM.notNow} onPress={() => router.replace(iphoneCode ? \'/workout\' : \'/shop\')} testID="find-gym-not-now" />');
    expect(f).not.toContain('<GhostButton label={FIND_GYM.notNow}');
  });
  it('must not: every other button keeps wrapping at large text (oneLine is off by default)', () => {
    for (const p of ['PrimaryButton', 'GhostButton']) expect(src(`components/ui/${p}.tsx`), p).toMatch(/oneLine = false/);
  });
});
