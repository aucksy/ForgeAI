import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { afterSetupPath, keepsLinkPage } from '../../src/onboarding/connectGym';
import { notePageTook, setPendingInvite, takePageTook, takePendingInvite } from '../../src/shop/pendingInvite';

/**
 * R-1103 #1 and #9 (owner, 19 Dec 2026, combined Preview 1a + 1b + F438): "After Sign in process or skipping the sign
 * in process still landing to GYM section and not workout section. It actually lands on workout session briefly and
 * then switches to GYM" and "someone skips the journey, then it's going to the gym and asking them to verify with
 * WhatsApp, whereas we are actually letting them skip and start the workout."
 * Rule: every way out of the welcome (verified, skip, verify later, start training) and the in-app join's skip and
 * verify later land on the Workout tab. Only a verify started from a Gym tab card goes back to the Gym tab.
 */
const src = (rel: string): string => readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8');
const between = (s: string, a: string, b: string): string => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));

describe('R-1103 #1/#9: the app lands on the Workout tab', () => {
  it('welcome skip / verify later (landOnGym): no jump to the Gym tab (old code: requestGymSection + /shop)', () => {
    const branch = between(src('app/_layout.tsx'), 'const landed = takeLandOnGym();', 'const code = openWaitingInvite();');
    expect(branch).not.toContain("router.replace('/shop')");
  });

  it('welcome skip / verify later: the Gym tab, when she opens it, shows My gym with her request card (run 50473860743: it showed the Shop)', () => {
    const branch = between(src('app/_layout.tsx'), 'const landed = takeLandOnGym();', 'const code = openWaitingInvite();');
    expect(branch).toMatch(/router\.replace\('\/workout'\);[\s\S]*?requestGymSection\('gym'\);/);
  });

  it('welcome skip / verify later (landOnGym) replaces to the Workout tab, so a join link that opened the app does not stay open (run 50458427235: "You\'re already in")', () => {
    const branch = between(src('app/_layout.tsx'), 'const landed = takeLandOnGym();', 'const code = openWaitingInvite();');
    expect(branch).toMatch(/if \(landed\) \{[\s\S]*?router\.replace\('\/workout'\);[\s\S]*?if \(backPickWaiting\(\)\)/);
  });

  it('Start training lands on Workout with or without a gym (old code: no gym -> /shop)', () => {
    expect(afterSetupPath({ inGym: false })).toBe('/workout');
    expect(afterSetupPath({ inGym: true })).toBe('/workout');
    expect(afterSetupPath({ inGym: false, importing: true })).toBe('/workout');
  });

  it('in-app join: "Skip for now" after the proof joined lands on Workout or the check-in (old code: the Gym tab)', () => {
    const toGym = between(src('shop/InviteScreen.tsx'), 'const toGym = ', 'const toVerified = ');
    expect(toGym).toMatch(/if \(fromDoor\) \{\s*requestGymSection\('gym'\);\s*return router\.replace\('\/shop'\);\s*\}/);
    expect(toGym).toContain("router.replace((code ? afterJoinPath(code, params.then) : '/workout') as never);");
  });

  it('in-app join: "Verify later" lands on Workout; from the Gym tab card it goes back there (negative)', () => {
    const later = between(src('shop/InviteScreen.tsx'), 'const laterWith = ', 'const stayOld = ');
    expect(later).toContain("router.replace((fromDoor ? '/shop' : '/workout') as never);");
    expect(later).not.toContain("router.replace('/shop');");
  });

  it('the verified landing is unchanged: Workout with the verified card', () => {
    expect(src('app/_layout.tsx')).toMatch(/if \(verifiedAt !== null\) \{\s*router\.replace\('\/workout'\);/);
  });
});

describe('R-1103 lab round 2b: the whole "stuck on the join link" family lands on the Workout tab', () => {
  it('every way out of the welcome is remembered (welcomeSeen), not only "Start training" (takeWelcomeDone)', () => {
    const l = src('app/_layout.tsx');
    expect(l).toMatch(/if \(status === 'welcome'\) \{\s*resetStartupSheets\(\);\s*welcomeSeen = true;/);
    expect(l).toMatch(/const fromWelcome = welcomeSeen;[\s\S]*?welcomeSeen = false;/);
  });

  it('phone sign-in, welcome back and a restore (no landing mark) replace to the Workout tab when a link opened the app', () => {
    const l = src('app/_layout.tsx');
    expect(l).toMatch(/if \(code \|\| checkIn\) linkOpened = true;/);
    const tail = between(l, 'const justWelcomed = takeWelcomeDone();', '.catch((e: unknown)');
    expect(tail).toMatch(/const onLink = linkOpened;[\s\S]*?linkOpened = false;/);
    // join-one-journey A3: the lost-code branch before it went (joinPathAtStart asks for the gym); the rule is the same.
    expect(tail).toMatch(/if \(justWelcomed \|\| fromWelcome\) \{/);
    // S05 (23 Dec 2026): the page of a join that is not done yet stays; the gym she is in already still moves.
    expect(tail).toMatch(/\} else if \(onLink && !keepsLinkPage\([\s\S]*?router\.replace\('\/workout'\);/);
  });

  it('S05: a link of a gym she is not in, or a check-in poster, keeps its page (old code: the join was lost)', () => {
    expect(keepsLinkPage('/j/rams01', null, '/j/RAMS01')).toBe(true);
    expect(keepsLinkPage('/j/RAMS01', 'OTHER1', '/j/RAMS01')).toBe(true);
    expect(keepsLinkPage('/c/RAMS01', 'RAMS01', '/c/RAMS01')).toBe(true);
  });

  it('negative: the gym she is in already, or any other page, moves to the Workout tab as before', () => {
    expect(keepsLinkPage('/j/rams01', 'RAMS01', '/j/RAMS01')).toBe(false);
    expect(keepsLinkPage('/', null, '/j/RAMS01')).toBe(false);
    expect(keepsLinkPage('/workout', 'RAMS01', null)).toBe(false);
  });

  it('negative: she said "Not your gym? Other ways to start", so the page took no code: the Workout tab', () => {
    takePageTook();
    setPendingInvite(null);
    notePageTook('j', takePendingInvite());
    expect(keepsLinkPage('/j/RAMS01', null, takePageTook())).toBe(false);
    setPendingInvite('RAMS01', 'link');
    notePageTook('j', takePendingInvite());
    expect(keepsLinkPage('/j/RAMS01', null, takePageTook())).toBe(true);
    expect(takePageTook()).toBeNull();
  });

  it('phone sign-in straight-in uses up a join link for the same gym, so it never opens "You\'re already in" after setup', () => {
    const go = between(src('onboarding/phoneSignInApi.ts'), 'export async function goStraightIn', 'export async function finishStraightIn');
    expect(go).toMatch(/if \(words\) return \{ words \};\s*(\/\/.*\s*)*if \(!straightInHeld\(m\.joinCode\)\) takePendingInvite\(\);/);
  });

  it('negative: a join link for ANOTHER gym is still held (straightInHeld), not taken', () => {
    const go = between(src('onboarding/phoneSignInApi.ts'), 'export async function goStraightIn', 'export async function finishStraightIn');
    expect(go).not.toMatch(/^\s*takePendingInvite\(\);/m);
  });
});
