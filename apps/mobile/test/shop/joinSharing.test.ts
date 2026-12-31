// R-630 3e (owner direction 27 Nov 2026, HIM question 2): sharing with the gym is the member's choice at joining.
// One box, empty at first, turns on all three; "Choose one by one" opens three switches. Nothing is shared until the
// member says so.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BOARD_WORDS } from '@/shop/boardWords';
import {
  SHARING_NONE,
  SHARING_WORDS,
  UNDER18_JOIN_WORDS,
  applyJoinSharing,
  boxState,
  fromBox,
  type SharingPrefs,
} from '@/shop/joinSharing';
import { NOTICE_SWITCH_TITLE } from '@/shop/noticeAlertWords';
import { TRAINER_WORDS } from '@/shop/trainerShare';

const srcOf = (p: string) => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

function fakePrefs(): SharingPrefs & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    setShareWithTrainers: (v) => calls.push(`trainers=${v}`),
    setTrainerSharePending: (v) => calls.push(`trainersPending=${v}`),
    setShareMachineUse: (v) => calls.push(`machines=${v}`),
    setGymMessagesOn: (v) => calls.push(`messages=${v}`),
  };
}

describe('R-630 3e: the sharing box at joining', () => {
  it('starts empty: nothing is shared until the member ticks', () => {
    expect(SHARING_NONE).toEqual({ trainers: false, machines: false, messages: false });
    expect(boxState(SHARING_NONE)).toBe('off');
  });

  it('the box turns all three on, and off again', () => {
    expect(fromBox(true)).toEqual({ trainers: true, machines: true, messages: true });
    expect(fromBox(false)).toEqual(SHARING_NONE);
    expect(boxState(fromBox(true))).toBe('on');
  });

  it('a mix chosen one by one shows the box as part-ticked', () => {
    expect(boxState({ trainers: true, machines: false, messages: true })).toBe('some');
  });

  it('joining applies exactly what was chosen', () => {
    const p = fakePrefs();
    applyJoinSharing({ trainers: false, machines: true, messages: false }, p);
    expect(p.calls).toEqual(['trainers=false', 'trainersPending=true', 'machines=true', 'messages=false']);
  });

  it('joining with nothing ticked switches every sharing off (old defaults were on)', () => {
    const p = fakePrefs();
    applyJoinSharing(SHARING_NONE, p);
    expect(p.calls).toContain('trainers=false');
    expect(p.calls).toContain('machines=false');
    expect(p.calls).toContain('messages=false');
  });

  // G5 code review (29 Nov 2026): before, the trainer switch was skipped while the trainer view looked off (offline,
  // or before the check came back), so a "no" was lost and an old gym's "yes" carried over.
  it('the trainer switch is always set to the choice, also offline', () => {
    const p = fakePrefs();
    applyJoinSharing(SHARING_NONE, p);
    expect(p.calls).toEqual(['trainers=false', 'trainersPending=true', 'machines=false', 'messages=false']);
    expect(srcOf('shop/joinSharing.ts')).not.toMatch(/trainersLive/);
    expect(srcOf('shop/InviteScreen.tsx')).not.toMatch(/trainersLive/);
    expect(srcOf('shop/termsTickRun.ts')).not.toMatch(/trainerServerLive/);
  });

  it('the choice is set before the join, and before the sheet opens the pause', () => {
    const at = (s: string, w: string) => s.indexOf(w);
    // join-one-journey B3: every join of the join page goes through joinHeldNow, which sets the choice first.
    const engine = srcOf('onboarding/gymFirstApi.ts');
    const held = engine.slice(at(engine, 'async function joinHeldNow'), at(engine, 'export async function startJoinVerify'));
    expect(at(held, 'applyJoinSharing(saved')).toBeGreaterThan(0);
    expect(at(held, 'applyJoinSharing(saved')).toBeLessThan(at(held, 'await joinGym(h.code, name)'));
    expect(at(held, 'applyJoinSharing(saved')).toBeLessThan(at(held, 'joinFromInvite(h.code, name)'));
    expect(at(held, 'applyJoinSharing(saved')).toBeLessThan(at(held, 'void sendPendingTick()'));
    // R-917: the welcome's join screen and phone sign-in's straight-in join set it before their join too.
    const welcomeJoin = srcOf('onboarding/components/GymFirstJoin.tsx');
    expect(at(welcomeJoin, 'applyJoinSharing(')).toBeGreaterThan(0);
    expect(at(welcomeJoin, 'applyJoinSharing(')).toBeLessThan(at(welcomeJoin, 'await joinGym(code, typed)'));
    const straight = srcOf('onboarding/phoneSignInApi.ts');
    expect(at(straight, 'applyJoinSharing(sharing')).toBeGreaterThan(0);
    expect(at(straight, 'applyJoinSharing(sharing')).toBeLessThan(at(straight, 'await joinGym(m.joinCode, firstName)'));
    const tick = srcOf('shop/termsTickRun.ts');
    const reask = tick.slice(at(tick, 'export async function agreeFromReask'));
    expect(at(reask, 'applyJoinSharing(')).toBeGreaterThan(0);
    expect(at(reask, 'applyJoinSharing(')).toBeLessThan(at(reask, 'saveTermsAgreed(true'));
  });

  it('a saved age under 18 stops the join before anything is sent, and says why and what to do', () => {
    const invite = srcOf('shop/InviteScreen.tsx');
    // join-one-journey B3: one stop for the three ways: the found gym, a first join, a switch.
    // R-1148: the stop itself runs for real in test/cloud/slowGymStop.test.ts (joining a gym).
    expect(invite).toContain("import { under18Stop } from './under18Stop';");
    expect(srcOf('shop/under18Stop.ts')).toContain('return (await profileUnder18()) ? UNDER18_JOIN_WORDS : null;');
    const part = (from: string, to: string) => invite.slice(invite.indexOf(from), invite.indexOf(to));
    const found = part('const joinVerified = async', '// R-721 item 19');
    expect(found).toMatch(/await tapQuestions\(\(\) => closed\.current, \[under18Stop\]\);\s*if \(asked\.kind !== 'go'\) return asked\.kind === 'words' \? asked\.words : null;/);
    expect(found.indexOf("if (asked.kind !== 'go')")).toBeLessThan(found.indexOf('startJoinVerify('));
    expect(invite).toContain('beforeJoin={under18Stop}');
    const change = part('const onJoin = async', "const standing = code && hydrated");
    // The age is the first question; its words end the tap before the next one is asked (tapQuestions.test.ts).
    expect(change).toContain('const asks: TapQuestion[] = [under18Stop];');
    expect(change).toContain("if (asked.kind === 'words') return setError(asked.words);");
    expect(change.indexOf('[under18Stop]')).toBeLessThan(change.indexOf('askSwitchFirst('));
    // The Quiet list shows the words of both, and starts nothing.
    const quiet = srcOf('onboarding/components/JoinQuiet.tsx');
    expect(quiet).toMatch(/const words = await verified\.onJoin\([^;]*;\s*if \(words\) setError\(words\);\s*return;/);
    expect(quiet).toMatch(/\(\) => beforeJoin\?\.\(\) \?\? null\]\);\s*if \(asked\.kind === 'closed'\) return;\s*if \(asked\.kind === 'words'\) return setError\(asked\.words\);/);
    // member-words fresh reader (29 Nov 2026): say the rule first, and name the exact place to change the age.
    expect(UNDER18_JOIN_WORDS).toBe('You must be 18 or older to join. Your profile says you are under 18. If that is wrong, change your age in Settings → Your profile.');
    expect(UNDER18_JOIN_WORDS.split(/\s+/).length).toBeLessThanOrEqual(30);
  });

  it('the three switches use the same names as Settings, so the member can find them later', () => {
    expect(SHARING_WORDS.switches.trainers).toBe(TRAINER_WORDS.shareSwitch);
    expect(SHARING_WORDS.switches.machines).toBe(BOARD_WORDS.machinesSwitch);
    expect(SHARING_WORDS.switches.messages).toBe(NOTICE_SWITCH_TITLE);
  });

  it('the words say what each one is for, that nobody sees a name on machine use, and where to change it', () => {
    expect(SHARING_WORDS.box).toMatch(/^Share with my gym/);
    expect(SHARING_WORDS.info.trainers).toMatch(/trainer/i);
    expect(SHARING_WORDS.info.machines).toMatch(/busy/);
    expect(SHARING_WORDS.info.machines).toMatch(/nobody sees your name/i);
    expect(SHARING_WORDS.info.messages).toMatch(/news/);
    expect(SHARING_WORDS.later).toMatch(/Settings/);
    expect(SHARING_WORDS.oneByOne).toBe('Choose one by one');
    for (const line of [SHARING_WORDS.box, ...Object.values(SHARING_WORDS.info), SHARING_WORDS.later]) {
      expect(line.split(/\s+/).length, line).toBeLessThanOrEqual(30);
      expect(line, line).not.toMatch(/legitimate|consent|data principal/i);
    }
  });
});

describe('R-630 3e / R-917: the invite screen shows the Optional features, not an automatic trainer share', () => {
  const src = readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8');

  it('shows the switches (R-908 join look) and applies the choice, a hidden switch saved off', () => {
    expect(src).toContain('<JoinChoices');
    // join-one-journey B3: the verified Quiet list hands in its own choice, a switch this screen's switches; both are
    // held, and joinHeldNow saves the held choice, a hidden switch off.
    expect(src).toMatch(/const joinVerified = async \([^)]*choice: SharingChoice\)[\s\S]*?startJoinVerify\(\{[^}]*\bchoice,/);
    expect(src).toMatch(/holdSwitch\(\{[^}]*choice: sharing \}\)/);
    const engine = srcOf('onboarding/gymFirstApi.ts');
    expect(engine).toMatch(/const saved = choiceToSave\(h\.choice, shownFeatures\(\{ os: Platform\.OS, machinesOn: true \}\)\);\s*applyJoinSharing\(saved, usePhonePrefs\.getState\(\)\);/);
  });

  it('never turns the trainer summary on by itself any more', () => {
    expect(src).not.toMatch(/setShareWithTrainers\(true\)/);
    expect(src).not.toContain('TRAINER_WORDS.joinNote');
  });
});

// R-630 G5 feel review (29 Nov 2026, finding a): the join screen said "your gym sees ... the weight you lift" and the
// box said its workout summary was a choice, so a member could not tell what the box adds. The join line names what
// joining ALWAYS sends (the leaderboard's 2 day numbers, as the notice's "Always" row says); the box names only what
// it adds (each exercise, the heaviest sets). This fails when the three texts drift apart.
describe('R-630 G5: the join line, the share box and the privacy notice agree', () => {
  const notice = readFileSync(resolve(__dirname, '../../../../docs/legal/privacy.body.html'), 'utf8');
  const boardSrc = readFileSync(resolve(__dirname, '../../src/shop/leaderboard.ts'), 'utf8');

  it('the join line names the 2 day numbers the leaderboard really sends, and nothing from the box', () => {
    const note = BOARD_WORDS.joinNote;
    expect(note).toMatch(/^Each day your gym gets 2 numbers/);
    expect(note).toMatch(/only if you share with gym mates/);
    expect(note).toMatch(/how many workouts/);
    expect(note).toMatch(/total weight you lifted/);
    // The phone sends exactly a day, a workout count and a weight total (leaderboard.ts BoardDay).
    expect(boardSrc).toMatch(/export interface BoardDay \{\s*d: string;\s*w: number;\s*kg: number;\s*\}/);
    expect(note).not.toMatch(/trainer|exercise|heaviest|machine/i);
  });

  it('the box names only what it adds, never the leaderboard numbers', () => {
    expect(SHARING_WORDS.info.trainers).toMatch(/exercises/);
    expect(SHARING_WORDS.info.trainers).toMatch(/heaviest/);
    expect(SHARING_WORDS.info.trainers).not.toMatch(/how often|total weight|weights you lift/i);
  });

  it('the notice says the same: leaderboard numbers always; R-917: the optional features start on, each can be switched off', () => {
    expect(notice).toMatch(/Leaderboard numbers: how many workouts you logged and kg you lifted, each day[^<]*<\/td><td>[^<]*<\/td><td>Always</);
    // R-1023 (G2 promises A1): the Quiet list's button is not "Join gym", so the notice says "before you join".
    expect(notice).toContain('start switched on. You can switch each one off before you join.');
    expect(notice).toContain('If the app does not show you one of these features, that feature is never switched on.');
    expect(notice).not.toMatch(/It is off unless you tick/);
  });

  it('R-917: the join screens say the 2 day numbers under the 18+ box ("Learn more", approved prototype)', () => {
    const join = readFileSync(resolve(__dirname, '../../src/onboarding/components/GymFirstJoin.tsx'), 'utf8');
    expect(join).toContain('GYM_FIRST_WORDS.agreeMore.map');
    expect(readFileSync(resolve(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8')).toContain('<JoinChoices');
  });
});
