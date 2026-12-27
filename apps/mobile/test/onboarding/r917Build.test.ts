/**
 * R-917 slice 1 build: the "Sees" / "Must NOT see" lines of docs/designs/R-917.md section 4 that the join, verify and
 * welcome screens decide. Logic where it is pure; source checks for the wiring (no React Native render in this lane).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { GYM_FIRST_WORDS, parseJoined } from '@/onboarding/gymFirst';
import { startButtons } from '@/onboarding/welcomeStart';
import { setIphoneGymAlertsForTests } from '@/shop/iphoneGymAlerts';
import { choiceToSave, shownFeatures } from '@/shop/termsReask';
import { afterMembershipRead, shownNumber, verifyNumber, verifyPrivacyLine, verifyView } from '@/shop/verifyMembership';

const SRC = path.resolve(__dirname, '../../src');
const read = (rel: string): string => readFileSync(path.join(SRC, rel), 'utf8');

describe('R-917 A: a gym code waiting opens the join screen first', () => {
  const welcome = read('onboarding/components/WelcomeScreen.tsx');
  it('the welcome draws the join screen when a code waits, before the main screen and never phone sign-in first', () => {
    // R-1059 (B2): the Quiet join screen (JoinQuiet) replaced the R-917 GymFirstJoin on the welcome, both phones.
    const join = welcome.indexOf(") : !started && shownJoinView === 'quiet' && quietCode ? (");
    const main = welcome.indexOf('testID="welcome-main"');
    expect(join).toBeGreaterThan(0);
    expect(main).toBeGreaterThan(join);
    expect(welcome).toContain('<JoinQuiet');
    expect(welcome).not.toContain('<GymFirstJoin');
  });
  it('the join screen has the approved words: Join <gym>, Gym code, Your name, Optional features, Join gym, Not your gym?', () => {
    const j = read('onboarding/components/GymFirstJoin.tsx');
    for (const w of ['GYM_FIRST_WORDS.joinTitle(', 'GYM_FIRST_WORDS.codeLine(', 'GYM_FIRST_WORDS.nameLabel', 'GYM_FIRST_WORDS.featuresHeading', 'GYM_FIRST_WORDS.joinButton', 'GYM_FIRST_WORDS.notYourGym', '<AgreeBox']) {
      expect(j, w).toContain(w);
    }
  });
  it('a join saves the member\'s choice first, then the verify step is next (kept in the store and on the phone)', () => {
    const j = read('onboarding/components/GymFirstJoin.tsx');
    const at = (w: string) => j.indexOf(w);
    expect(at('applyJoinSharing(saved')).toBeLessThan(at('await joinGym(code, typed)'));
    expect(at('void saveTermsAgreed(true)')).toBeLessThan(at('await joinGym(code, typed)'));
    expect(at('noteJoined({')).toBeGreaterThan(at('await joinGym(code, typed)'));
    // The code did its job: the old join screen must not open again after the welcome.
    expect(j).toContain('takePendingInvite();');
  });
  it('"Not your gym? Other ways to start" always leaves: the code goes and every way in shows (no dead end)', () => {
    // R-1059: the held join (and its check) is dropped first, then the code goes and every way in shows.
    // J3: "Join your gym" opens in every build; the old view behind setOthersOpen is in test builds only.
    expect(welcome).toMatch(/onOtherWays=\{\(\) => \{[\s\S]{0,900}dropHeldJoin\(\);\s*gym\.clear\(\);\s*goView\('gym'\);/);
  });
  it('the verify step is drawn from the store, so a gym-colour redraw keeps it', () => {
    expect(welcome).toContain('const joined = useGymFirst((s) => s.joined);');
    // R-1023: the held Quiet list join shows the Quiet list's own waiting face instead.
    expect(welcome).toContain("const joinVerifyShown = !started && !otherView && joined != null && shownJoinView !== 'quiet';");
    expect(welcome).toContain(') : joinVerifyShown && joined ? (');
    expect(welcome).toContain('void resumeJoined();');
  });
});

describe('R-917 the switches start ON; a hidden one is never saved ON', () => {
  afterEach(() => setIphoneGymAlertsForTests(null));
  it('iPhone shows no news switch, so it is saved off there', () => {
    const shown = shownFeatures({ os: 'ios', machinesOn: true });
    expect(choiceToSave({ trainers: true, machines: true, messages: true }, shown)).toEqual({ trainers: true, machines: true, messages: false });
  });
  it('F444, gym pop-ups on iPhone switched on: the iPhone shows the news switch too, so it is saved ON there', () => {
    setIphoneGymAlertsForTests(true);
    const shown = shownFeatures({ os: 'ios', machinesOn: true });
    expect(choiceToSave({ trainers: true, machines: true, messages: true }, shown)).toEqual({ trainers: true, machines: true, messages: true });
  });
  it('busy machines, off at the gym, is saved off after the join (dropHiddenMachines)', () => {
    const api = read('onboarding/phoneSignInApi.ts');
    expect(api).toContain("if (a && a.on !== true) usePhonePrefs.getState().setShareMachineUse(false);");
    expect(read('onboarding/components/GymFirstJoin.tsx')).toContain('void dropHiddenMachines();');
    // join-one-journey B3: the join page joins through the one engine (joinHeldNow), after the join went through.
    const engine = read('onboarding/gymFirstApi.ts');
    const held = engine.slice(engine.indexOf('async function joinHeldNow'), engine.indexOf('export async function startJoinVerify'));
    expect(held).toContain('void dropHiddenMachines();');
    expect(held.indexOf('void dropHiddenMachines();')).toBeGreaterThan(held.indexOf('if (words) return words;'));
  });
});

describe('R-917 the verify screen', () => {
  it('the approved privacy line, and its sign-in sentence only when the check also signs in', () => {
    expect(verifyPrivacyLine(true)).toBe(
      "This one message links you to your gym's member list, so your plan shows in the app. It also signs you in to your MettleUp account with this number, so your workouts are backed up and come back on a new phone.",
    );
    expect(verifyPrivacyLine(false)).toBe("This one message links you to your gym's member list, so your plan shows in the app.");
    // Never Find my gym's "delete that record after 2 days" (untrue here: the gym keeps the number).
    expect(verifyPrivacyLine(true)).not.toMatch(/2 days/);
  });
  it('one number box only (owner: no second name box)', () => {
    const v = read('shop/VerifyMembership.tsx');
    expect(v.match(/<TextInput\b(?!>)/g)?.length).toBe(1);
    expect(v).toContain('GYM_FIRST_WORDS.verifyButton');
    expect(v).toContain('GYM_FIRST_WORDS.verifyLater');
    expect(v).toContain('GYM_FIRST_WORDS.verifyBody(gymName)');
  });
  it('a typed number is 10 digits, or the existing error', () => {
    expect(verifyNumber('+91 98765 43210')).toEqual({ ok: true, mobile: '9876543210' });
    expect(verifyNumber('123')).toEqual({ ok: false, error: 'Type your 10-digit mobile number.' });
    expect(shownNumber('9876543210')).toBe('98765 43210');
  });
  it('D: not on the list names the gym and the number, with two next steps', () => {
    expect(verifyView('notOnList')).toBe('notOnList');
    expect(verifyView('checking')).toBe('verify');
    // R-950: the card's words are the approved 9 Dec prototype's (shop/frontDesk.ts, test/shop/r950FrontDesk.test.ts).
    const v = read('shop/VerifyMembership.tsx');
    expect(v).toContain('FRONT_DESK_WORDS.change');
    expect(v).toContain('FRONT_DESK_WORDS.skip');
    expect(v).toContain('GYM_FIRST_WORDS.verifyOther(gymName)');
  });
  it('no claim answer: one membership read decides; a used proof is never sent again (G2 A1)', () => {
    expect(afterMembershipRead({ ok: true } as never)).toBe('found');
    expect(afterMembershipRead({ ok: false, problem: 'NO_PHONE' } as never)).toBe('retry');
    expect(afterMembershipRead(null)).toBe('retry');
    const api = read('onboarding/gymFirstApi.ts');
    // R-950: one more claim only when member_not_on_list answers CLAIMABLE (the desk added the number a moment ago);
    // a NOT_ON_ROSTER claim never uses the proof, so it is still unused then.
    expect(api.match(/await apiClaimPhone\(/g)?.length).toBe(2);
    // R-1341: the one more claim stands in readList, which also reads the list again after a lost answer.
    expect(api).toMatch(/a\.problem === 'CLAIMABLE' && \(await afterClaim\(await apiClaimPhone\(/);
  });
  it('the check signs in before the claim, never longer than 20 s, waiting for the R-680 question', () => {
    const api = read('onboarding/gymFirstApi.ts');
    // The first claim after the WhatsApp check is in onProof (R-1341 moved the second one, readList, above it).
    const onProof = api.slice(api.indexOf('async function onProof('), api.indexOf('function goneAfterProof('));
    expect(onProof.indexOf('await signInWithProof(')).toBeGreaterThan(0);
    expect(onProof.indexOf('await signInWithProof(')).toBeLessThan(onProof.indexOf('await apiClaimPhone('));
    expect(api).toContain('const BACKUP_WAIT_MS = 20_000;');
    expect(api).toContain('if (useRestoreAsk.getState().open) await done;');
    expect(api).toContain('signInAfterVerify({ signedIn: acc.account != null, under18: await profileUnder18() })');
  });
  it('the check runs from the store (the poll is not in a screen)', () => {
    expect(read('shop/VerifyMembership.tsx')).not.toMatch(/setInterval|checkStatus\(/);
    expect(read('onboarding/gymFirstApi.ts')).toContain('const s = await checkStatus(id);');
  });
});

describe('R-917 after the verify', () => {
  it('found on the welcome: straight into the app, then the Workout tab once (no setup questions); Skip for now: the Gym tab', () => {
    const api = read('onboarding/gymFirstApi.ts');
    expect(api).toContain('await finishStraightIn(firstNameOf(j.firstName), j.gymName)');
    // R-1099 F445 (design W2): a verified welcome lands on the Workout tab with the verified card.
    expect(api).toContain('landVerified: j.gymName');
    const layout = read('app/_layout.tsx');
    expect(layout).toMatch(/const verifiedAt = takeLandVerified\(\);\s*if \(verifiedAt !== null\) \{\s*router\.replace\('\/workout'\);/);
    // R-1103 #1/#9 (owner, 19 Dec 2026): "Skip for now" (not verified) stays on the Workout tab; no Gym tab jump.
    expect(layout).toMatch(/const landed = takeLandOnGym\(\);\s*if \(landed\) \{/);
    expect(layout).not.toMatch(/const landed = takeLandOnGym\(\);\s*if \(landed\) \{\s*requestGymSection\('gym'\);/);
  });
  it('"Verify later" / "Skip for now": "Skip backup?" when not signed in, then 2 steps (name known); signed in: g27SkipForNow.test.ts', () => {
    const w = read('onboarding/components/WelcomeScreen.tsx');
    expect(w).toContain("if (next === 'skipAsk') return setSkipAsk(true);");
    expect(w).toContain('title={GYM_FIRST_WORDS.skipTitle}');
    expect(w).toContain('label={GYM_FIRST_WORDS.skipSignIn}');
    expect(w).toContain('label={GYM_FIRST_WORDS.skipAnyway}');
    expect(w).toContain('beginSteps(first.length > 0 || draft.name.trim().length > 0);');
    expect(w).toContain('backupOnly={backupOnly}');
  });
  it('the welcome is done: nothing waits any more', () => {
    expect(read('onboarding/components/WelcomeScreen.tsx')).toContain('clearJoined();');
  });
});

describe('R-917 G: the welcome with no code', () => {
  it('"Join my gym" first, then "Other ways to start" (L9: no returning-member link)', () => {
    expect(startButtons({ phoneOn: true, others: false, googleShown: true, ownData: false })).toEqual(['joinGymMain', 'otherWays']);
    const w = read('onboarding/components/WelcomeScreen.tsx');
    expect(w).toContain("<OrangePill label={START_WORDS.joinGym} onPress={() => goView('gym')} testID=\"welcome-join-gym\" />");
    // L9 (D11): NEGATIVE: the returning-member link and its testID are gone.
    expect(w).not.toContain('SIGN_IN.returning');
    expect(w).not.toContain('welcome-returning');
    // NEGATIVE: the old orange "Continue with phone number" is gone from the first screen.
    expect(w).not.toContain('<OrangePill label={SIGN_IN.button}');
    expect(w).toContain('testID="welcome-main"');
  });
  it('a code typed or scanned on "Join my gym" opens the join screen now, not after the setup', () => {
    expect(read('onboarding/components/WelcomeScreen.tsx')).toContain("<WelcomeGymCode gym={gym} onJoin={() => goView('main')} />");
  });
});

describe('R-917 E: a member of another gym (F324)', () => {
  const invite = read('shop/InviteScreen.tsx');
  it('"Switch to <new gym>" and "Stay at <old gym>"; Stay changes nothing', () => {
    expect(invite).toContain('GYM_FIRST_WORDS.switchTo(look.gym.gymName)');
    expect(invite).toContain('<NamedGhost label={GYM_FIRST_WORDS.stayAt(link.gymName)} onPress={toShop} testID="join-stay" />');
    expect(invite).toContain('GYM_FIRST_WORDS.switchNote(link.gymName)');
  });
  it('a set-up start reads Play\'s referrer and asks gymFirstStart (another gym = the switch screen; same gym = nothing)', () => {
    const layout = read('app/_layout.tsx');
    expect(layout).toContain('readDetails: nat.installReferrerDetails');
    // join-one-journey A2: the table of referrerPlace (test/shop/joinReferrerStep.test.ts) decides now, gymFirstStart no longer.
    expect(layout).toContain('readAnswer: qa ?');
    expect(layout).toContain('referrerPlace({');
    expect(layout).toContain("if ((status !== 'welcome' && status !== 'ready') || referrerAsked) return;");
  });
  it('no join without a proof: the join page verifies first, never the old pop-up', () => {
    expect(invite).not.toContain('offerVerifyAfterJoin(');
    // join-one-journey B3: the old "join first, /verify-gym after it" is gone; each way starts the one engine.
    expect(invite).not.toMatch(/joinFromInvite\(|verifyPathAfterJoin\(/);
    expect(invite).toContain("await startJoinVerify({ code, gymName: look.gym.gymName,");
    expect(invite).toContain('holdSwitch({ code, gymName: newGym,');
  });
});

describe('R-917 issue B: phone sign-in\'s straight-in join shows the switches and saves the choice', () => {
  it('the phone form shows the Optional features (start ON) and hands the choice to the join', () => {
    const phone = read('onboarding/components/WelcomePhone.tsx');
    expect(phone).toContain('<FeatureSwitch');
    expect(phone).toContain('joinStartChoice(');
    expect(phone).toContain('await goStraightIn(m, first, proof, choiceToSave(sharingRef.current, features))');
  });
  it('A5: never straight into another gym while a code for a different gym waits', () => {
    // phoneSignInApi pulls in React Native, so this lane reads the rule from the source.
    const api = read('onboarding/phoneSignInApi.ts');
    expect(api).toContain('export function straightInHeld(joinCode: string, waiting: string | null = peekPendingInvite()): boolean {');
    expect(api).toContain('return waiting != null && waiting.trim().toUpperCase() !== joinCode.trim().toUpperCase();');
  });
});

describe('R-917 the Gym tab verify card (D)', () => {
  it('NO_PHONE shows "Verify with WhatsApp", opening /verify-gym (R-1099 F445: from=gym, so found returns to the Gym tab)', () => {
    const card = read('shop/MembershipCard.tsx');
    expect(card).toContain("v.action === 'verify'");
    expect(card).toContain("router.push('/verify-gym?from=gym' as never)");
  });
});

describe('R-917 "joined, verify next" kept on the phone (G2 A4)', () => {
  it('a fresh record comes back; an old or broken one does not', () => {
    const now = 1_000_000_000;
    const raw = JSON.stringify({ code: 'RAMS01', gymName: 'Rams Gym', firstName: 'Riya', at: now - 60_000 });
    expect(parseJoined(raw, now)).toEqual({ code: 'RAMS01', gymName: 'Rams Gym', firstName: 'Riya' });
    expect(parseJoined(JSON.stringify({ code: 'RAMS01', gymName: 'Rams Gym', at: now - 2 * 86_400_000 }), now)).toBeNull();
    expect(parseJoined('not json', now)).toBeNull();
    expect(parseJoined(null, now)).toBeNull();
  });
});
