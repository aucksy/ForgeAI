/**
 * R-1054 part B (owner, 14 Dec 2026: "A"; design note docs/designs/R-1054.md B4, B8, B9): a phone restored from
 * Android's backup (the workout database and the stored account came back, the sign-in did not) shows the
 * sign-in-first screen "Welcome back" before Home. Then the terms sheet only if the terms changed, then Home.
 *
 * Covers: the pure gate for every case and every must-not case (iPhone and Android sides), the start-up runner with
 * fakes (when the install mark is written, the 5 s limit, no sign-in read for a normal start), and source tests that
 * the root layout holds every screen-opening step until the gate opens, draws the restore screen, and never flashes
 * Home first. The module is loaded inside each test so a missing module fails the test, not the whole file.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import type { StoredAccount } from '@/cloud/accountMeta';
import type { SignInState } from '@/cloud/signInState';

/** The module's shape (written here first, so the tests-first commit type-checked before the module existed). */
type View = 'signFirst' | 'open';
interface Facts {
  android: boolean;
  canSignIn: boolean;
  mark: 'here' | 'missing' | 'unreadable';
  storedAccount: boolean;
  under18: boolean;
  signIn: SignInState;
}
interface Deps {
  android: boolean;
  canSignIn: boolean;
  readMark: () => Promise<boolean>;
  writeMark: () => Promise<void>;
  storedAccount: () => Promise<StoredAccount | null>;
  under18: () => Promise<boolean>;
  signInState: () => Promise<SignInState>;
  limitMs?: number;
}
interface RestoreGateModule {
  restoreGate: (f: Facts) => View;
  decideRestoreGate: (d: Deps) => Promise<{ view: View; account: StoredAccount | null }>;
  gatedStatus: (status: string, gate: 'checking' | View) => string;
  gateDue: (i: { status: string; asked: boolean; welcomeSeen: boolean }) => boolean;
  RESTORE_FACE: { title: string; line: string };
  RESTORE_CHECK_LIMIT_MS: number;
  restoreGoogleNote: (a: Pick<StoredAccount, 'phoneEnd'> | null) => string | null;
}
const load = (): Promise<RestoreGateModule> => import('@/onboarding/restoreGate') as Promise<RestoreGateModule>;
const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

const restored: Facts = { android: true, canSignIn: true, mark: 'missing', storedAccount: true, under18: false, signIn: 'none' };

const google: StoredAccount = { userId: 'u1', email: 'a@b.c', name: 'Asha', since: 1, phoneEnd: null };
const phone: StoredAccount = { userId: 'u2', email: null, name: null, since: 1, phoneEnd: '43' };

function fakes(o: { mark?: boolean | 'throws'; account?: StoredAccount | null; under18?: boolean; signIn?: SignInState | 'never' } = {}) {
  const writeMark = vi.fn(async () => undefined);
  const storedAccount = vi.fn(async () => (o.account === undefined ? google : o.account));
  const signInState = vi.fn(
    (): Promise<SignInState> => (o.signIn === 'never' ? new Promise<SignInState>(() => undefined) : Promise.resolve(o.signIn ?? 'none')),
  );
  const under18 = vi.fn(async () => o.under18 === true);
  const readMark = vi.fn(async () => {
    if (o.mark === 'throws') throw new Error('keystore');
    return o.mark === true;
  });
  return { android: true, canSignIn: true, readMark, writeMark, storedAccount, under18, signInState };
}

describe('restoreGate: which start shows sign-in first (note B4.2)', () => {
  it('Android, can sign in, no install mark, a stored account, no sign-in: sign in first', async () => {
    const { restoreGate } = await load();
    expect(restoreGate(restored)).toBe('signFirst');
  });

  it('must not: the iPhone keeps today (no sign-in-first screen until Sign in with Apple)', async () => {
    const { restoreGate } = await load();
    expect(restoreGate({ ...restored, android: false })).toBe('open');
  });

  it('must not: an under-18 profile (the sign-in refuses them, the screen would trap them)', async () => {
    const { restoreGate } = await load();
    expect(restoreGate({ ...restored, under18: true })).toBe('open');
  });

  it('must not: a build that cannot sign in', async () => {
    const { restoreGate } = await load();
    expect(restoreGate({ ...restored, canSignIn: false })).toBe('open');
  });

  it('must not: the install mark is there (sign-in lost on THIS install keeps the R-942 card)', async () => {
    const { restoreGate } = await load();
    expect(restoreGate({ ...restored, mark: 'here' })).toBe('open');
  });

  it('must not: the mark could not be read (fail safe, today)', async () => {
    const { restoreGate } = await load();
    expect(restoreGate({ ...restored, mark: 'unreadable' })).toBe('open');
  });

  it('must not: no stored account (never signed in, or signed out)', async () => {
    const { restoreGate } = await load();
    expect(restoreGate({ ...restored, storedAccount: false })).toBe('open');
  });

  it('must not: signed in (live) or a stored sign-in that could not renew offline (unknown)', async () => {
    const { restoreGate } = await load();
    expect(restoreGate({ ...restored, signIn: 'live' })).toBe('open');
    expect(restoreGate({ ...restored, signIn: 'unknown' })).toBe('open');
  });

  it('every other combination on the iPhone side opens (platform sides: iPhone and Android)', async () => {
    const { restoreGate } = await load();
    for (const mark of ['here', 'missing', 'unreadable'] as const)
      for (const storedAccount of [true, false])
        for (const signIn of ['live', 'none', 'unknown'] as const) {
          expect(restoreGate({ ...restored, android: false, mark, storedAccount, signIn })).toBe('open');
          const android = restoreGate({ ...restored, mark, storedAccount, signIn });
          expect(android).toBe(mark === 'missing' && storedAccount && signIn === 'none' ? 'signFirst' : 'open');
        }
  });
});

describe('decideRestoreGate: the start-up check (note B4.1-B4.3, B9)', () => {
  it('a restored phone: sign in first, the account is handed over, the mark is NOT written', async () => {
    const { decideRestoreGate } = await load();
    const d = fakes({ account: phone });
    const a = await decideRestoreGate(d);
    expect(a).toEqual({ view: 'signFirst', account: phone });
    expect(d.writeMark).not.toHaveBeenCalled();
  });

  it('a normal start (mark there): open, and nothing else is read (no network call)', async () => {
    const { decideRestoreGate } = await load();
    const d = fakes({ mark: true });
    expect((await decideRestoreGate(d)).view).toBe('open');
    expect(d.storedAccount).not.toHaveBeenCalled();
    expect(d.signInState).not.toHaveBeenCalled();
    expect(d.writeMark).not.toHaveBeenCalled();
  });

  it('first start of this version, signed in: open and the mark is written', async () => {
    const { decideRestoreGate } = await load();
    const d = fakes({ signIn: 'live' });
    expect((await decideRestoreGate(d)).view).toBe('open');
    expect(d.writeMark).toHaveBeenCalledTimes(1);
  });

  it('never signed in (no stored account): open, mark written, the sign-in is never read', async () => {
    const { decideRestoreGate } = await load();
    const d = fakes({ account: null });
    expect((await decideRestoreGate(d)).view).toBe('open');
    expect(d.writeMark).toHaveBeenCalledTimes(1);
    expect(d.signInState).not.toHaveBeenCalled();
  });

  it('under 18: open, mark written, the sign-in is never read', async () => {
    const { decideRestoreGate } = await load();
    const d = fakes({ under18: true });
    expect((await decideRestoreGate(d)).view).toBe('open');
    expect(d.writeMark).toHaveBeenCalledTimes(1);
    expect(d.signInState).not.toHaveBeenCalled();
  });

  it('the mark could not be read: open, and no mark written (the next start asks again)', async () => {
    const { decideRestoreGate } = await load();
    const d = fakes({ mark: 'throws' });
    expect((await decideRestoreGate(d)).view).toBe('open');
    expect(d.writeMark).not.toHaveBeenCalled();
  });

  it('a read that fails: open (never stuck)', async () => {
    const { decideRestoreGate } = await load();
    const d = fakes();
    d.storedAccount.mockRejectedValueOnce(new Error('db'));
    expect((await decideRestoreGate(d)).view).toBe('open');
    expect(d.writeMark).not.toHaveBeenCalled();
  });

  it('past the time limit: open, and no mark written even when the slow read ends later', async () => {
    const { decideRestoreGate, RESTORE_CHECK_LIMIT_MS } = await load();
    expect(RESTORE_CHECK_LIMIT_MS).toBe(5000);
    const d = fakes();
    let finish: (s: SignInState) => void = () => undefined;
    d.signInState.mockImplementation(() => new Promise<SignInState>((r) => (finish = r)));
    expect((await decideRestoreGate({ ...d, limitMs: 20 })).view).toBe('open');
    finish('live');
    await new Promise((r) => setTimeout(r, 30));
    expect(d.writeMark).not.toHaveBeenCalled();
  });

  it('iPhone, or a build that cannot sign in: open without touching the mark (platform sides)', async () => {
    const { decideRestoreGate } = await load();
    const iphone = fakes();
    expect((await decideRestoreGate({ ...iphone, android: false })).view).toBe('open');
    expect(iphone.readMark).not.toHaveBeenCalled();
    expect(iphone.writeMark).not.toHaveBeenCalled();
    const noSignIn = fakes();
    expect((await decideRestoreGate({ ...noSignIn, canSignIn: false })).view).toBe('open');
    expect(noSignIn.readMark).not.toHaveBeenCalled();
  });
});

describe('gatedStatus and gateDue: one screen at a time, asked once per run (note B4.2, B4.4)', () => {
  it("'ready' is held as 'restore' while the gate is checking or shows sign-in first", async () => {
    const { gatedStatus } = await load();
    expect(gatedStatus('ready', 'checking')).toBe('restore');
    expect(gatedStatus('ready', 'signFirst')).toBe('restore');
    expect(gatedStatus('ready', 'open')).toBe('ready');
    expect(gatedStatus('welcome', 'signFirst')).toBe('welcome');
    expect(gatedStatus('error', 'checking')).toBe('error');
  });

  it('asked the first time start-up is ready; never again in the run, never after the welcome showed', async () => {
    const { gateDue } = await load();
    expect(gateDue({ status: 'ready', asked: false, welcomeSeen: false })).toBe(true);
    expect(gateDue({ status: 'ready', asked: true, welcomeSeen: false })).toBe(false);
    expect(gateDue({ status: 'ready', asked: false, welcomeSeen: true })).toBe(false);
    expect(gateDue({ status: 'welcome', asked: false, welcomeSeen: false })).toBe(false);
    expect(gateDue({ status: 'loading', asked: false, welcomeSeen: false })).toBe(false);
  });
});

describe('the restore words (note B4.5, B11): existing words, one new line', () => {
  it('"Welcome back" and the owner-approved R-942 line', async () => {
    const { RESTORE_FACE } = await load();
    expect(RESTORE_FACE.title).toBe('Welcome back');
    expect(RESTORE_FACE.line).toBe(
      'Use the same phone number or Google account you used before. Your saved workouts are still in your account, and the workouts on this phone are safe.',
    );
  });

  it('a phone-number account: the Google tap shows the phone line; a Google account: no line', async () => {
    const { restoreGoogleNote } = await load();
    expect(restoreGoogleNote(phone)).toBe(
      'You saved your workouts with your phone number ending in 43, not a Google account. Tap "Continue with phone number" to verify with WhatsApp and get your account back.',
    );
    expect(restoreGoogleNote(google)).toBeNull();
    expect(restoreGoogleNote(null)).toBeNull();
  });
});

describe('root layout: the gate holds the start and every screen-opening step (source, note B4.3-B4.4, B8)', () => {
  it('the status every step reads is the gated one, derived in the same render (no Home flash)', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain('const bootStatus = useOnboarding((s) => s.status);');
    expect(layout).not.toMatch(/const status = useOnboarding\(/);
    expect(layout).toContain("const gate = gateDue({ status: bootStatus, asked: gateAsked, welcomeSeen: false }) ? 'checking' : gateView;");
    expect(layout).toContain('const restoreStatus = gatedStatus(bootStatus, gate);');
    // R-1058 S2: the upgrade ask holds the start the same way (the held status 'restore'), after the restore gate.
    expect(layout).toContain("const status = upHeld ? 'restore' : restoreStatus;");
    const derived = layout.indexOf("const status = upHeld ? 'restore' : restoreStatus;");
    const firstEffectAfterRender = layout.indexOf('useEffect(', layout.indexOf('export default function RootLayout'));
    expect(derived).toBeGreaterThan(-1);
    expect(derived).toBeLessThan(layout.indexOf('claimStartupSheets()'));
    expect(firstEffectAfterRender).toBeGreaterThan(-1);
  });

  it('the gate is asked when start-up first reaches ready, and the welcome marks it seen', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toMatch(/if \(gateDue\(\{ status: bootStatus, asked: gateAsked, welcomeSeen: false \}\)\) void askRestoreGate\(/);
    expect(layout).toMatch(/if \(bootStatus === 'welcome'\) restoreGateWelcomeSeen\(\);/);
  });

  it('the background copy, the start-up sheets, the links and the pop-up hosts wait for the gate', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain("if (!ready || status === 'error' || status === 'restore') return;\n    return startCloudCopy();");
    expect(layout).toContain("if (!(ready && status === 'ready') || !claimStartupSheets()) return;");
    expect(layout).toContain("if ((status !== 'welcome' && status !== 'ready') || referrerAsked) return;");
    expect(layout).toContain('const appOpen = ready && status !== \'restore\';');
    for (const host of ['GymIconOfferHost', 'RestoreChoiceHost', 'VerifyPromptHost']) expect(layout).toContain(`{appOpen ? <${host} /> : null}`);
    expect(layout).not.toMatch(/\{ready \? <(GymIconOfferHost|RestoreChoiceHost|VerifyPromptHost)/);
  });

  it('RootFrame draws the restore screen for sign-in first and the blank start frame while checking', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toContain("status: BootStatus | 'restore'");
    expect(layout).toMatch(
      /if \(status === 'restore'\) \{[\s\S]{0,400}gate === 'signFirst' \? \(\s*<RestoreSignIn \/>\s*\) : gate === 'open' && upView === 'ask' \? \(\s*<UpgradeSignIn \/>\s*\) : gate === 'checking' && settling \? \([\s\S]{0,400}<ActivityIndicator[\s\S]{0,160}\) : \(\s*<View style=\{\{ flex: 1, backgroundColor: color\.bg \}\} \/>/,
    );
    // The restore screen is drawn before (instead of) the navigator: Home never mounts under it.
    expect(layout.indexOf('<RestoreSignIn />')).toBeLessThan(layout.indexOf('<Stack'));
  });

  it('the install mark is written when the welcome shows, on Android only', () => {
    const run = src('onboarding/restoreGateRun.ts');
    expect(run).toMatch(/export function restoreGateWelcomeSeen\(\): void \{[\s\S]{0,300}void writeRestoreMark\(\);/);
    expect(run).toMatch(/export async function writeRestoreMark\(\): Promise<void> \{\s*if \(Platform\.OS !== 'android'\) return;/);
  });
});

describe('SignFirst and the restore screen (source, note B4.5)', () => {
  it("SignFirst calls onApp on the 'app' step, and takes the face words and the Google line", () => {
    const sf = src('onboarding/components/SignFirst.tsx');
    expect(sf).toMatch(/case 'app':\s*success\(\);\s*onApp\?\.\(\);/);
    expect(sf).toContain('const shown = faceWords ? { ...face, title: faceWords.title, line: faceWords.line } : face;');
    expect(sf).toMatch(/if \(googleNote\) \{\s*thud\(\);\s*setLine\(googleNote\);\s*return;/);
  });

  it('the restore screen opens the gate with the mark after every sign-in and "Use without an account"', () => {
    const r = src('onboarding/components/RestoreSignIn.tsx');
    expect(r).toContain('faceWords={RESTORE_FACE}');
    expect(r).toContain('googleNote={restoreGoogleNote(account)}');
    expect(r).toContain('onApp={() => openRestoreGate(true)}');
    expect(r).toContain('onDone={() => openRestoreGate(true)}');
    expect(r).toMatch(/label=\{START_WORDS\.useWithout\}\s*onPress=\{\(\) => openRestoreGate\(true\)\}/);
    // Offline "Start a workout": Home for this run, no mark (back online, the next start asks again).
    expect(r).toContain('onOfflineStart={() => openRestoreGate(false)}');
  });

  it('the phone way swaps in place to the existing phone sign-in and opens only when the sign-in is live', () => {
    const r = src('onboarding/components/RestoreSignIn.tsx');
    expect(r).toContain('<PhoneBackup');
    expect(r).toContain('<BackRow');
    expect(r).toContain('onPhone={() => setPhoneWay(true)}');
    expect(r).toMatch(/signInState\(\)[\s\S]{0,200}=== 'live'[\s\S]{0,120}openRestoreGate\(true\)/);
    expect(r).not.toContain('router.push');
  });

  it('G5 review: the phone step survives a redraw, opens on a sign-in that finished while away, and Back goes back', () => {
    const r = src('onboarding/components/RestoreSignIn.tsx');
    const run = src('onboarding/restoreGateRun.ts');
    // Kept in the gate's store (not the screen's own state), cleared when the gate opens.
    expect(r).toContain('const phoneWay = useRestoreGate((s) => s.phoneWay);');
    expect(r).not.toContain('useState(false);\n  const [othersOpen');
    expect(run).toContain("phoneWay: false, settling: false, askAgain: false }));");
    expect(run).toContain("useRestoreGate.setState({ view: 'open', account: null, phoneWay: false, settling: false, askAgain: false });");
    // Asked at once, when the account store finishes, and each time the app comes back to the front.
    expect(r).toMatch(/openIfLive\(\);\s*const stopAccount = useAccount\.subscribe/);
    expect(r).toMatch(/AppState\.addEventListener\('change', \(st\) => \{\s*if \(st === 'active'\) openIfLive\(\);/);
    // Android Back: back to "Welcome back", never closing the app.
    expect(r).toMatch(/BackHandler\.addEventListener\('hardwareBackPress', \(\) => \{\s*setPhoneWay\(false\);\s*return true;/);
    expect(r).toMatch(/stopApp\.remove\(\);\s*stopBack\.remove\(\);/);
  });

  it('the gym face: the launch link code, else the stored gym; the network is followed as on the welcome', () => {
    const r = src('onboarding/components/RestoreSignIn.tsx');
    expect(r).toContain('Linking.getInitialURL()');
    expect(r).toContain('inviteCodeFromUrl(');
    expect(r).toContain('useGymShop((s) => s.link?.joinCode ?? null)');
    expect(r).toContain('NetInfo.addEventListener((st) => setOffline(isOffline(st)))');
  });

  it('QA builds only: qa-backup?reinstall=1 deletes the install mark (the next launch is a restore)', () => {
    const q = src('app/qa-backup.tsx');
    expect(q).toMatch(/if \(reinstall === '1'\) await SecureStore\.deleteItemAsync\(RESTORE_MARK_KEY\)/);
    expect(q.indexOf("reinstall === '1'")).toBeGreaterThan(q.indexOf('if (hasBackupStandIn())'));
  });

  // TF-467: a phone test used a word of this link that only another branch had, so no member was signed in.
  it('every word the phone tests put into the qa-backup link is read by the page', () => {
    const app = resolve(__dirname, '../..');
    const folders = [join(app, 'qa'), join(app, '../../.maestro/ios')];
    const files = folders.flatMap((d) => readdirSync(d).filter((n) => /\.(yaml|sh)$/.test(n)).map((n) => join(d, n)));
    const used = new Set<string>();
    for (const f of files) {
      for (const link of readFileSync(f, 'utf8').matchAll(/qa-backup\?([\w=&]+)/g)) for (const w of link[1].split('&')) used.add(w.split('=')[0]);
    }
    expect([...used].sort()).toEqual(expect.arrayContaining(['lost', 'member', 'reinstall']));
    const page = src('app/qa-backup.tsx');
    expect([...used].filter((w) => !page.includes(`params.${w}`))).toEqual([]);
  });
});
