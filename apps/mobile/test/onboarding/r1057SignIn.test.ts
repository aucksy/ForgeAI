/**
 * R-1057 + R-1058 (design note docs/designs/R-1057.md, review fixes S1-S18, decisions D2, D7, D17, D19-D21, D27-D35):
 * sign-in first on BOTH phones, Sign in with Apple on iPhone only, sign-in required, the upgrade ask once.
 * Every platform branch runs as iPhone AND as Android (the pure rules take `iphone` as an argument; vitest's
 * Platform.OS is 'android').
 * Tests first (G3): written as it.fails until the build turns each green, then switched to it().
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import * as here from '@/cloud/googleHere';
import * as sf from '@/onboarding/signFirst';

const src = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');
const ok2 = { kind: 'signed-in', setUp: true, copyFailed: false, note: null } as const;
const base: sf.FirstScreenInput = { iphone: false, canSignIn: true, signedIn: false, othersChosen: false, keptWorkouts: 0, offline: false, accountReady: true, qaBuild: false };

describe('the first screen is the same on both phones (I1, I2)', () => {
  it('iPhone gives the same first view as Android in every combination', () => {
    for (const canSignIn of [true, false])
      for (const signedIn of [true, false])
        for (const keptWorkouts of [0, 3])
          for (const offline of [true, false])
            for (const accountReady of [true, false])
              for (const qaBuild of [true, false]) {
                const i = { ...base, canSignIn, signedIn, keptWorkouts, offline, accountReady, qaBuild };
                expect(sf.firstScreen({ ...i, iphone: true })).toBe(sf.firstScreen({ ...i, iphone: false }));
              }
    expect(sf.firstScreen({ ...base, iphone: true })).toBe('signFirst');
    expect(sf.firstScreen({ ...base, iphone: true, offline: true })).toBe('offline');
  });
});

describe('sign-in buttons per phone (prototype c8, D17)', () => {
  it('iPhone: Apple first, then Google', () => {
    expect((sf as any).signInWays(true)).toEqual(['apple', 'google']);
  });
  it('Android: Google only, never Apple', () => {
    expect((sf as any).signInWays(false)).toEqual(['google']);
  });
});

describe('words on the sign-in screen (SPEC c4, S12 body-weight consent)', () => {
  it('the line under the title names workouts and body weight', () => {
    expect(sf.SIGN_FIRST_WORDS.lineGym).toBe('Your workouts and body weight are backed up to your account.');
    expect(sf.SIGN_FIRST_WORDS.linePlain).toBe('Log every set. Your workouts and body weight are backed up to your account.');
    expect((sf.SIGN_FIRST_WORDS as any).apple).toBe('Continue with Apple');
  });
  it('a closed sheet offers the other way on iPhone, and only Try again on Android (no phone way any more)', () => {
    const closed = (sf as any).closedLine as (way: 'google' | 'apple', iphone: boolean) => string;
    expect(closed('apple', true)).toBe('Apple sign-in did not finish. Try again, or tap “Continue with Google”.');
    expect(closed('google', true)).toBe('Google sign-in did not finish. Try again, or tap “Continue with Apple”.');
    expect(closed('google', false)).toBe('Google sign-in did not finish. Try again.');
  });
  it('under-18 stop: one sentence and Close, no front-desk line (S8)', () => {
    const w = sf.SIGN_FIRST_WORDS as any;
    expect(w.under18Link).toBe('I am under 18');
    expect(w.under18Body).toBe('You must be 18 or older to use MettleUp.');
    expect(w.under18Close).toBe('Close');
    expect(JSON.stringify(w)).not.toContain('front desk can help');
  });
  it('server down while online: the Start a workout way in (S3)', () => {
    const w = sf.SIGN_FIRST_WORDS as any;
    expect(w.downBody).toBe('We could not connect to MettleUp. You can start a workout now and sign in later. We will save this workout to your account when you sign in.');
    expect(sf.DOWN_LIMIT_MS).toBe(15000);
  });
  it('must not: no phone way, no other ways, no lost-access link, no "check" for WhatsApp (D4, D20)', () => {
    const w = JSON.stringify(sf.SIGN_FIRST_WORDS);
    expect(w).not.toMatch(/Continue with phone number|Other ways to start|Lost access/);
    const ui = src('onboarding/components/SignFirst.tsx');
    expect(ui).not.toContain('SIGN_FIRST_WORDS.otherWays');
    expect(ui).toContain('sign-first-apple');
  });
});

describe('afterSignIn routing (SPEC c rules, D21, D33, D34, S4)', () => {
  const ok = { kind: 'signed-in', setUp: true, copyFailed: false, note: null } as const;
  const ctx = { gymCode: false, offlineNow: false, name: 'Priya Shah', iphone: false };
  const back = { firstName: 'Priya', workouts: 212, photoUrl: null, gymCode: null };
  it('restored data with a gym name: welcome-back mode, on both phones', () => {
    for (const iphone of [true, false]) {
      const step = sf.afterSignIn({ ...ok, setUp: false, welcomeBack: back } as any, { ...ctx, iphone } as any);
      expect(step).toEqual({ kind: 'welcomeBack', back });
    }
  });
  it('iPhone, no gym code: the find-my-gym route; Android, no gym code: setup (P, D15, D21)', () => {
    expect(sf.afterSignIn(ok as any, { ...ctx, iphone: true } as any)).toEqual({ kind: 'findGym', iphoneCodeLost: true });
    expect(sf.afterSignIn(ok as any, { ...ctx, iphone: false } as any)).toEqual({ kind: 'setup', skipName: true });
    // A gym code waits: the join screen on both phones.
    for (const iphone of [true, false]) expect(sf.afterSignIn(ok as any, { ...ctx, gymCode: true, iphone } as any)).toEqual({ kind: 'join' });
  });
  it('online failure: the down card, not a dead end (S3)', () => {
    expect(sf.afterSignIn({ kind: 'error', words: 'x' }, ctx as any)).toEqual({ kind: 'down', line: 'x' });
    expect(sf.afterSignIn({ kind: 'error', words: 'x' }, { ...ctx, offlineNow: true } as any)).toEqual({ kind: 'offline' });
  });
  it('refused because the workouts belong to another account: sign in as that account, then erase (S4)', () => {
    const step = sf.afterSignIn({ kind: 'error', words: 'x', refused: true, other: 'pr•••@gmail.com', otherWay: 'google' } as any, ctx as any);
    expect(step).toEqual({ kind: 'refused', other: 'pr•••@gmail.com', otherWay: 'google', line: 'x' });
    // an old phone has no remembered account: straight to the erase
    expect(sf.afterSignIn({ kind: 'error', words: 'x', refused: true } as any, ctx as any)).toEqual({ kind: 'refused', other: null, otherWay: null, line: 'x' });
  });
  it('erase sheet counts workouts never backed up; drops the sentence at 0 (S4)', () => {
    const sheet = (sf as any).eraseSheetBody as (n: number) => string;
    expect(sheet(3)).toBe('3 workouts are not backed up, so you will lose them. Backed-up workouts stay in the other account.');
    expect(sheet(1)).toBe('1 workout is not backed up, so you will lose it. Backed-up workouts stay in the other account.');
    expect(sheet(0)).toBe('Backed-up workouts stay in the other account.');
  });
  it('R-1132: no workout on the phone: the refusal, the link and the sheet speak of data', async () => {
    const step = sf.afterSignIn({ kind: 'error', words: 'x', refused: true, noWorkouts: true, other: null, otherWay: null } as any, ctx as any);
    expect(step).toEqual({ kind: 'refused', other: null, otherWay: null, line: 'x', noWorkouts: true });
    expect(sf.eraseSheetBody(0, true)).toBe('Anything that is not backed up will be lost. Backed-up data stays in the other account.');
    expect(sf.SIGN_FIRST_WORDS.eraseLinkNoWorkouts).toBe('Erase this phone’s data and start fresh');
    expect(sf.SIGN_FIRST_WORDS.eraseLink).toBe('Erase the workouts on this phone and start fresh');
    // The pop-up has a short title of its own: a phone draws one title line, and the link's words were cut there.
    expect(sf.SIGN_FIRST_WORDS.eraseTitle).toBe('Erase this phone’s workouts?');
    expect(sf.SIGN_FIRST_WORDS.eraseTitleNoWorkouts).toBe('Erase this phone’s data?');
    const { ACCOUNT_WORDS, otherPersonNoWorkouts, welcomeRefusal } = await import('@/cloud/accountWords');
    const { PHONE_ACCOUNT_WORDS } = await import('@/cloud/phoneAccount');
    expect(otherPersonNoWorkouts(ACCOUNT_WORDS.otherPerson)).toBe(
      'This phone has another person’s data. To use a different account, first erase this phone in Settings → "Erase or start over".',
    );
    expect(otherPersonNoWorkouts(PHONE_ACCOUNT_WORDS.otherPerson)).toBe(
      'This phone has another person’s data. To use a different account, first erase this phone in Settings → "Erase or start over".',
    );
    // The welcome has no Settings: its words name the erase link under them. Apple uses the same words, so never "Google".
    expect(welcomeRefusal(false)).toBe('This phone has another person’s workouts. Sign in with that person’s account, or erase this phone below to use a different account.');
    expect(welcomeRefusal(true)).toBe('This phone has another person’s data. Sign in with that person’s account, or erase this phone below to use a different account.');
    for (const w of [ACCOUNT_WORDS.otherPerson, PHONE_ACCOUNT_WORDS.otherPerson, welcomeRefusal(false)]) expect(w).not.toMatch(/Google/);
    // The screen draws the link, the sheet and the failed line by that answer.
    const link = src('onboarding/components/EraseForAnother.tsx');
    for (const t of ['Alert.alert(noWorkouts ? SIGN_FIRST_WORDS.eraseTitleNoWorkouts : SIGN_FIRST_WORDS.eraseTitle, eraseSheetBody(n, noWorkouts)', 'label={noWorkouts ? SIGN_FIRST_WORDS.eraseLinkNoWorkouts']) expect(link).toContain(t);
    const screen = src('onboarding/components/SignFirst.tsx');
    for (const t of ['<EraseForAnother', 'words: r.refused ? welcomeRefusal(r.noWorkouts === true) : r.words']) expect(screen).toContain(t);
  });
  it('R-1132: a refused phone number on the welcome shows the same words and the same erase link', () => {
    const phone = src('onboarding/components/WelcomePhone.tsx');
    expect(phone).toContain('setBackupLine(welcomeRefusal(r.noWorkouts === true));');
    expect(phone).toMatch(/\{refused && backupLine && [\s\S]{0,120}\? \(\s*<EraseForAnother/);
    // Any other failure, and the member who just joined her gym here, keep today's line and no erase link.
    expect(phone).toContain("r.kind === 'error' && r.refused && !backupOnly");
    expect(phone).toContain('setBackupLine(`${r.words} ${PHONE_ACCOUNT_WORDS.backupOff}`)');
  });
  it('R-1132: every Google, Apple and phone button of the welcome shows the welcome words and the erase link when refused', () => {
    // Every welcome part that signs in itself: a new one must say the same.
    const parts = readdirSync(resolve(__dirname, '../../src/onboarding/components')).filter((f) => f.endsWith('.tsx'));
    const asks = parts.filter((f) => /\.signIn\(\{/.test(src(`onboarding/components/${f}`)));
    expect(asks.sort()).toEqual(['SignFirst.tsx', 'WelcomeGoogle.tsx', 'WelcomePhone.tsx']);
    for (const f of asks) {
      const text = src(`onboarding/components/${f}`);
      expect(text, f).toContain('welcomeRefusal(r.noWorkouts === true)');
      expect(text, f).toContain('<EraseForAnother');
    }
    // R-1296: the Google button under the phone form and of the old start view. Any other failure keeps its own line, and
    // so does the member who joined her gym here a moment ago: the erase would take that too.
    const google = src('onboarding/components/WelcomeGoogle.tsx');
    expect(google).toContain('const canErase = r.refused === true && !backupOnly;');
    expect(google).toContain('setError(canErase ? welcomeRefusal(r.noWorkouts === true) : r.words);');
    expect(google).toMatch(/\{refused && error \? \(\s*<EraseForAnother\s+noWorkouts=\{refused\.noWorkouts\}/);
    const welcome = src('onboarding/components/WelcomeScreen.tsx');
    expect(welcome).toMatch(/<WelcomeGoogle\s+small\s+agreement=\{terms\}\s+backupOnly=\{backupOnly\}/);
  });
});

describe('join-one-journey A3 (F481): the made-up account that has a profile with no gym', () => {
  const link = 'mettleup://qa-google?answer=ok&first=Priya&last=Shah&profile=nogym';
  it('the link asks for it; the app then opens by itself, as for a saved profile, on both phones', async () => {
    const { qaGoogleFromUrl } = await import('@/cloud/qaGoogle');
    expect(qaGoogleFromUrl(link)).toEqual({ answer: 'ok', first: 'Priya', last: 'Shah', profile: 'nogym' });
    for (const iphone of [true, false]) expect(sf.afterSignIn({ ...ok2, setUp: false } as any, { gymCode: false, offlineNow: false, name: 'Priya Shah', iphone })).toEqual({ kind: 'app' });
    const ui = src('onboarding/components/SignFirst.tsx');
    // Set up with the given name and no gym, and only on the welcome.
    expect(ui).toMatch(/if \(qa\.profile === 'nogym' && !onApp\) \{[\s\S]{0,160}await finishStraightIn\(lastName\.current\.full \?\? 'Priya', ''\);\s*return \{ kind: 'signed-in', setUp: false,/);
  });
  it('must not: any other answer or profile word', async () => {
    const { qaGoogleFromUrl } = await import('@/cloud/qaGoogle');
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=cancel&profile=nogym')).toEqual({ answer: 'cancel', first: null, last: null });
    expect(qaGoogleFromUrl('mettleup://qa-google?answer=ok&profile=gym')).toEqual({ answer: 'ok', first: null, last: null });
  });
  it('a store build ignores it', async () => {
    const { keepQaGoogle, qaGoogleAnswer, qaGoogleFromUrl } = await import('@/cloud/qaGoogle');
    expect(keepQaGoogle(qaGoogleFromUrl(link), undefined)).toBe(false);
    expect(keepQaGoogle(qaGoogleFromUrl(link), { qaStandIns: [] })).toBe(false);
    expect(qaGoogleAnswer()).toBeNull();
  });
});

describe('the gate split (R-1057.md 7.2): Google sign-in on both phones, Drive restore Android only', () => {
  it('googleSignInHere is true on both phones', () => {
    expect(here.googleSignInHere(true)).toBe(true);
    expect(here.googleSignInHere(false)).toBe(true);
  });
  it('driveRestoreHere is Android only (the iPhone backup-FILE restore stays elsewhere)', () => {
    expect((here as any).driveRestoreHere(true)).toBe(false);
    expect((here as any).driveRestoreHere(false)).toBe(true);
  });
});

describe('masked account (D7, S4)', () => {
  it('email: two letters, dots, the domain; Apple relay: "your Apple account"; phone: the ending', async () => {
    const m = await import('@/cloud/accountLook');
    expect(m.maskedAccount({ way: 'google', email: 'priya.shah@gmail.com', phoneEnd: null })).toBe('pr•••@gmail.com');
    expect(m.maskedAccount({ way: 'apple', email: 'x7q@privaterelay.appleid.com', phoneEnd: null })).toBe('your Apple account');
    expect(m.maskedAccount({ way: 'phone', email: null, phoneEnd: '4321' })).toBe('the number ending in 4321');
  });
});

describe('upgrade ask (S2, D28) and never asking twice with the R-1054 restore screen', () => {
  const f = { onboarded: true, storedAccount: false, signedIn: false, under18: false, canSignIn: true, seen: false, restoreView: 'open' };
  it('a member who used the app with no account sees the sign-in screen once, on both phones', async () => {
    const { upgradeAsk } = await import('@/onboarding/upgradeAsk');
    expect(upgradeAsk(f as any)).toBe(true);
    expect(upgradeAsk({ ...f, seen: true } as any)).toBe(false);
    expect(upgradeAsk({ ...f, signedIn: true } as any)).toBe(false);
    expect(upgradeAsk({ ...f, storedAccount: true } as any)).toBe(false);
    expect(upgradeAsk({ ...f, onboarded: false } as any)).toBe(false);
    expect(upgradeAsk({ ...f, canSignIn: false } as any)).toBe(false);
  });
  it('must not: an under-18 profile never sees it', async () => {
    const { upgradeAsk } = await import('@/onboarding/upgradeAsk');
    expect(upgradeAsk({ ...f, under18: true } as any)).toBe(false);
  });
  it('must not: while the R-1054 restore screen shows (or is still checking), the upgrade ask does not', async () => {
    const { upgradeAsk } = await import('@/onboarding/upgradeAsk');
    expect(upgradeAsk({ ...f, restoreView: 'signFirst' } as any)).toBe(false);
    expect(upgradeAsk({ ...f, restoreView: 'checking' } as any)).toBe(false);
  });
  it('"Not now" exists only on the upgrade ask, never on a new install', () => {
    const ui = src('onboarding/components/SignFirst.tsx');
    expect(ui).toContain('sign-first-not-now');
    expect(ui).toMatch(/onNotNow\s*\?/);
  });
});

describe('start-up wiring (step 4): upgrade ask, Apple check, no Back to a start view, a kill in back mode', () => {
  it('the upgrade ask is due once per run, only when start-up is ready and the restore gate is open', async () => {
    const { upgradeDue } = await import('@/onboarding/upgradeAskRun');
    expect(upgradeDue({ status: 'ready', restoreOpen: true, asked: false })).toBe(true);
    expect(upgradeDue({ status: 'ready', restoreOpen: true, asked: true })).toBe(false);
    expect(upgradeDue({ status: 'ready', restoreOpen: false, asked: false })).toBe(false);
    expect(upgradeDue({ status: 'welcome', restoreOpen: true, asked: false })).toBe(false);
    expect(upgradeDue({ status: 'restore', restoreOpen: true, asked: false })).toBe(false);
  });
  it('must not: a phone set up in this run (the welcome showed) is never asked', async () => {
    const run = await import('@/onboarding/upgradeAskRun');
    run.useUpgradeAsk.setState({ view: 'open', asked: false });
    run.upgradeWelcomeSeen();
    expect(run.useUpgradeAsk.getState()).toEqual({ view: 'open', asked: true });
    await run.askUpgrade(true);
    expect(run.useUpgradeAsk.getState().view).toBe('open');
  });
  it('must not: a build that cannot sign in is never held', async () => {
    const run = await import('@/onboarding/upgradeAskRun');
    run.useUpgradeAsk.setState({ view: 'open', asked: false });
    await run.askUpgrade(false);
    expect(run.useUpgradeAsk.getState()).toEqual({ view: 'open', asked: true });
  });
  it('the root layout holds the app while asked, draws the sign-in with "Not now", and checks Apple on iPhone', () => {
    const layout = src('app/_layout.tsx');
    expect(layout).toMatch(/askUpgrade\(/);
    expect(layout).toMatch(/upgradeWelcomeSeen\(\)/);
    expect(layout).toMatch(/upView === 'ask' \? \(\s*<UpgradeSignIn \/>/);
    expect(layout).toMatch(/checkAppleSignInAtStart\(\)/);
    // D25 (final-merge item 6): "Start training" lands by afterSetupPath; the Connect your gym page is never opened.
    expect(layout).toMatch(/afterSetupPath\(\{ inGym:/);
    expect(layout).not.toMatch(/connectGymAfterWelcome\(/);
    const host = src('onboarding/components/UpgradeSignIn.tsx');
    expect(host).toMatch(/onNotNow=\{done\}/);
    // Offline "Start a workout" opens for this run only (the next start asks again).
    expect(host).toMatch(/onOfflineStart=\{\(\) => void openUpgrade\(false\)\}/);
    // Any sign-in marks the ask as answered (a member who signed in is never asked).
    expect(src('cloud/account.ts')).toMatch(/setMeta\(UPGRADE_SEEN_KEY/);
  });
  it('signed in, the first setup step has no Back and Android Back leaves (D-S3); a waiting welcome-back mark reopens back mode (D34, final-merge item 3)', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w).toMatch(/if \(prev == null && signedInHere\) return false;/);
    expect(w).toMatch(/previousStep\(step, skipName\) == null && signedInHere \? \(/);
    // A killed app reopens on the back-mode join screen: the mount reads the mark into `back`, never finishes it.
    expect(w).toMatch(/const mark = await m\.readWelcomeBack\(\);\s*if \(mark\) setBack\(mark\.back\);/);
    expect(w).not.toMatch(/readWelcomeBack\(\)\) await m\.finishWelcomeBack\(\)/);
    // The sign-in's back answer opens back mode too (final-merge item 2), never an instant finish.
    expect(w).not.toMatch(/if \(d\.kind === 'back'\)[\s\S]{0,200}finishWelcomeBack/);
  });
  it('test builds: "Other ways to start" marks the upgrade ask answered (D-S23); the iPhone test build has the stand-in (D-S17)', () => {
    const w = src('onboarding/components/WelcomeScreen.tsx');
    expect(w).toMatch(/onOtherWays=\{\(\) => \{\s*setOthersOpen\(true\);[\s\S]{0,400}UPGRADE_SEEN_KEY, 'test-other-ways'\)/);
    // The made-up Google, answer "ok": the same mark as a real sign-in, and not for a closed, failed or refused one.
    const sign = src('onboarding/components/SignFirst.tsx');
    const mark = sign.indexOf("UPGRADE_SEEN_KEY, 'test-google')");
    expect(mark).toBeGreaterThan(sign.indexOf("if (qa.answer === 'phone')"));
    expect(mark).toBeLessThan(sign.indexOf("if (qa.profile === 'nogym'"));
    const ios = readFileSync(resolve(__dirname, '../../../../.github/workflows/ios.yml'), 'utf8');
    expect(ios).toMatch(/\['qaStandIns'\] = \['backupStopped', 'googleSignIn', 'joinProof', 'gymNote', 'mateSample', 'helpVideos'\]/);
  });
});

describe('Settings sign-in card (S1): Apple on iPhone, the phone way for phone-number accounts', () => {
  it('"Sign in again" names the way the account was made with', async () => {
    const { signInAgainWords, storedWay, ACCOUNT_WORDS } = await import('@/cloud/accountWords');
    expect(storedWay({ way: 'phone' })).toBe('phone');
    expect(storedWay({ phoneEnd: '67' })).toBe('phone');
    expect(storedWay({ way: 'apple' })).toBe('apple');
    expect(storedWay({})).toBeNull();
    expect(storedWay(null)).toBeNull();
    expect(signInAgainWords('phone')).toBe(ACCOUNT_WORDS.signInAgainBodyPhoneOnly);
    expect(signInAgainWords('apple')).toBe(ACCOUNT_WORDS.signInAgainBodyApple);
    expect(signInAgainWords('apple')).not.toMatch(/Google|phone number/);
    expect(signInAgainWords('google')).toBe(ACCOUNT_WORDS.signInAgainBody);
  });
  it('a phone-number account gets the phone sign-in even with the phone switch off (store builds), never Google', () => {
    const card = src('components/settings/AccountCard.tsx');
    expect(card).toMatch(/againWay === 'phone' \? \(\s*\/\/[^\n]*\n\s*<>\s*\{tickBox\}\s*<PhoneBackup before=\{agreedForPhone\} \/>/);
    expect(card).not.toMatch(/account\.phoneEnd && phoneOn/);
  });
  it('Apple shows on iPhone only (D17), first; Google on both phones; no "not on iPhone" line any more', () => {
    const card = src('components/settings/AccountCard.tsx');
    expect(card).toContain('const iphone = onIphone();');
    expect(card).toMatch(/\{iphone \? appleButton\('account-card-apple-2'\) : null\}\s*<PrimaryButton label=\{ACCOUNT_WORDS\.signIn\}/);
    expect(card).toContain("const againWay = way === 'apple' && !iphone ? null : way;");
    expect(card).not.toContain('notOnIphone');
    expect(card).not.toContain('googleSignInHere');
  });
});

describe('the tick is asked every time on the sign-in screen (D2, D-S5)', () => {
  it('SignFirst asks with always: true; other callers keep the remembered tick', () => {
    expect(src('onboarding/components/SignFirst.tsx')).toMatch(/useTermsAgreement\('google',\s*\{\s*always:\s*true\s*\}\)/);
    expect(src('shop/useTermsAgreement.ts')).toContain('always');
  });
});

describe('iPhone plumbing (R-1057.md 3, 8)', () => {
  it('Apple sign-in hashes the nonce for Apple and gives the raw nonce to Supabase', () => {
    const a = src('cloud/appleSignIn.ts');
    expect(a).toContain('signInWithIdToken');
    expect(a).toContain("provider: 'apple'");
    expect(a).toContain('SHA256');
    expect(a).toContain('getCredentialStateAsync');
    // the hashed nonce goes to Apple, the raw one to Supabase
    expect(a).toMatch(/signInAsync\(\{[\s\S]*?nonce: hashed/);
    expect(a).toMatch(/signInWithIdToken\(\{ provider: 'apple', token: cred\.identityToken, nonce: raw \}\)/);
    // the name is saved to the account before the phone keeps the account
    expect(a.indexOf('auth.updateUser')).toBeLessThan(a.indexOf('return adoptSignIn('));
  });
  it('Apple start check signs out only on revoked or not found; a closed sheet is not an error', async () => {
    const ap = await import('@/cloud/appleSignIn');
    expect(ap.appleSignOutNeeded(ap.APPLE_STATE.REVOKED)).toBe(true);
    expect(ap.appleSignOutNeeded(ap.APPLE_STATE.NOT_FOUND)).toBe(true);
    expect(ap.appleSignOutNeeded(ap.APPLE_STATE.AUTHORIZED)).toBe(false);
    expect(ap.appleSignOutNeeded(ap.APPLE_STATE.TRANSFERRED)).toBe(false);
    expect(ap.appleSignOutNeeded(null)).toBe(false);
    expect(src('cloud/appleSignIn.ts')).toMatch(/APPLE_CANCEL_CODE\) return null/);
  });
  it('Apple name: saved only when Apple gives it', async () => {
    const ap = await import('@/cloud/appleSignIn');
    expect(ap.appleNameData(null)).toBeNull();
    expect(ap.appleNameData({ givenName: ' ', familyName: null })).toBeNull();
    expect(ap.appleNameData({ givenName: 'Priya', familyName: 'Shah' })).toEqual({ full_name: 'Priya Shah', given_name: 'Priya', family_name: 'Shah' });
  });
  it('the stored account keeps its way; a refused sign-in is tagged and the last account is remembered masked (S4)', async () => {
    const m = await import('@/cloud/accountMeta');
    expect(m.parseStoredAccount(JSON.stringify({ userId: 'u', email: null, name: null, since: 1, way: 'apple' }))?.way).toBe('apple');
    expect(m.parseStoredAccount(JSON.stringify({ userId: 'u', since: 1, way: 'fax' }))?.way).toBeUndefined();
    expect(m.parseAccountLook(JSON.stringify({ way: 'google', masked: 'pr•••@gmail.com' }))).toEqual({ way: 'google', masked: 'pr•••@gmail.com' });
    expect(m.parseAccountLook('nonsense')).toBeNull();
    const acc = src('cloud/account.ts');
    expect(acc).toContain('throw new AccountError(otherPersonWords, REFUSED_OTHER_PERSON)');
    expect(acc).toContain('LAST_ACCOUNT_LOOK_KEY');
  });
  it('Google on iPhone has its iOS client id; the Apple plugin and entitlement are in app.json', () => {
    expect(src('cloud/account.ts')).toContain('iosClientId');
    const app = readFileSync(resolve(__dirname, '../../app.json'), 'utf8');
    expect(app).toContain('expo-apple-authentication');
    expect(app).toContain('usesAppleSignIn');
    expect(app).toContain('com.googleusercontent.apps.301992813103-2qsjjkes7534v43pnk6n6mb1nmj9kn86');
  });
});

describe('welcome-back holding point (D33, D34)', () => {
  it('back mode only when the saved profile names a gym; a solo lifter goes straight in', async () => {
    const { welcomeBackFrom } = await import('@/onboarding/welcomeBackMark');
    expect(welcomeBackFrom({ name: 'Priya Shah', gym_name: 'Crispy Curves' }, 12, null)).toEqual({ firstName: 'Priya', workouts: 12, photoUrl: null, gymCode: null, gymName: 'Crispy Curves' });
    expect(welcomeBackFrom({ name: 'Priya', gym_name: 'Iron Den' }, 3, ' 3A9DE2 ')?.gymCode).toBe('3A9DE2');
    expect(welcomeBackFrom({ name: 'Priya', gym_name: '  ' }, 12, null)).toBeNull();
    expect(welcomeBackFrom(null, 12, null)).toBeNull();
  });
  it('the mark survives a restart as JSON and a damaged one reads as none', async () => {
    const { parseWelcomeBackMark } = await import('@/onboarding/welcomeBackMark');
    const mark = { back: { firstName: 'Priya', workouts: 2, photoUrl: null, gymCode: null }, profile: { name: 'Priya' } };
    expect(parseWelcomeBackMark(JSON.stringify(mark))?.back.firstName).toBe('Priya');
    expect(parseWelcomeBackMark('{')).toBeNull();
    expect(parseWelcomeBackMark(JSON.stringify({ back: { firstName: 'P' } }))).toBeNull();
  });
  it('must not: with welcome-back the sign-in does not open the app or clear the pending bring-back', () => {
    const st = src('store/accountStore.ts');
    const at = st.indexOf('if (back && profile)');
    expect(at).toBeGreaterThan(0);
    const branch = st.slice(at, st.indexOf("welcomeBack: back };", at));
    expect(branch).toContain('saveWelcomeBack');
    expect(branch).not.toContain('complete(');
    expect(branch).not.toContain('MERGE_PENDING_KEY');
    // the refusal on a shared phone is passed on with the masked account (S4)
    expect(st).toContain('refused: true, other: look?.masked ?? null');
    expect(st).toContain("opts.way === 'apple'");
  });
});

describe('store builds never show "Other ways to start" (D20, S7)', () => {
  it('only QA builds and the restore screen show it', () => {
    expect(sf.otherWaysShown({ qaBuild: false, restore: false })).toBe(false);
    expect(sf.otherWaysShown({ qaBuild: true, restore: false })).toBe(true);
    expect(sf.otherWaysShown({ qaBuild: false, restore: true })).toBe(true);
    const app = JSON.parse(readFileSync(resolve(__dirname, '../../app.json'), 'utf8'));
    expect(JSON.stringify(app.expo.extra?.qaStandIns ?? [])).not.toContain('googleSignIn');
  });
  it('the restore screen keeps its phone button (R-1054 MUST: testID sign-first-phone)', () => {
    expect(src('onboarding/components/RestoreSignIn.tsx')).toContain('mode="restore"');
    expect(src('onboarding/components/SignFirst.tsx')).toContain('testID="sign-first-phone"');
  });
});
