/**
 * R-782 item 7 (owner, 2 Dec 2026): after a join, an Android member whose gym has not linked them yet sees one
 * pop-up: "Verify your gym membership" / "Use the phone number you gave your gym. It takes one WhatsApp
 * message." with "Verify with WhatsApp" and "Later". It opens the existing Find my gym page (same route the privacy
 * notice already names). Never on iPhone, never while Find my gym is closed (plan switch off), never when a fresh
 * number proof is already waiting (that join links itself). "Verify", never "check", with WhatsApp.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { findNoneCard, joinPathFromFind } from '@/onboarding/connectGym';

// The server calls are not used here; the real module loads the network client, which needs a phone.
vi.mock('@/shop/gymApi', () => ({ apiClaimPhone: async () => null, apiFindGyms: async () => null }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));

import { stateWords, findProblemWords } from '@/shop/findGym';
import { proofWaiting, rememberFound, forgetFound } from '@/shop/findGymApi';
import { useVerifyPrompt, VERIFY_PROMPT, verifyPath, verifyPromptShows } from '@/shop/verifyPrompt';

const base = { platform: 'android', findGymOpen: true, why: 'trial' as const, proofWaiting: false };

describe('R-782 verify-membership pop-up: when it shows', () => {
  it('Android, Find my gym open, not linked yet, no proof waiting', () => {
    expect(verifyPromptShows(base)).toBe(true);
    expect(verifyPromptShows({ ...base, why: 'free' })).toBe(true);
    expect(verifyPromptShows({ ...base, why: 'bought' })).toBe(true);
  });
  it('never on iPhone, never while Find my gym is closed, never when the gym already links them', () => {
    expect(verifyPromptShows({ ...base, platform: 'ios' })).toBe(false);
    expect(verifyPromptShows({ ...base, findGymOpen: false })).toBe(false);
    expect(verifyPromptShows({ ...base, why: 'gym' })).toBe(false);
    expect(verifyPromptShows({ ...base, why: 'staff' })).toBe(false);
    expect(verifyPromptShows({ ...base, why: 'off' })).toBe(false);
    expect(verifyPromptShows({ ...base, proofWaiting: true })).toBe(false);
  });
});

describe('R-782 verify-membership pop-up: the shared store', () => {
  beforeEach(() => useVerifyPrompt.getState().clear());
  it('keeps the gym name until cleared, so a gym-colour rebuild does not lose it', () => {
    useVerifyPrompt.getState().offer('Iron Temple');
    expect(useVerifyPrompt.getState().gymName).toBe('Iron Temple');
    useVerifyPrompt.getState().clear();
    expect(useVerifyPrompt.getState().gymName).toBeNull();
  });
  it('a held store (another pop-up is up) keeps the offer for later', () => {
    useVerifyPrompt.getState().hold(true);
    useVerifyPrompt.getState().offer('Iron Temple');
    expect(useVerifyPrompt.getState().held).toBe(true);
    expect(useVerifyPrompt.getState().gymName).toBe('Iron Temple');
    useVerifyPrompt.getState().hold(false);
  });
  it('opens Find my gym, marked as from the pop-up', () => {
    expect(verifyPath('Iron Temple')).toBe('/find-gym?from=verify&gym=Iron%20Temple');
  });
});

describe('R-782 verify-membership pop-up: the words', () => {
  it('says exactly the agreed words', () => {
    expect(VERIFY_PROMPT.title).toBe('Verify your gym membership');
    expect(VERIFY_PROMPT.body).toBe('Use the phone number you gave your gym. It takes one WhatsApp message.');
    expect(VERIFY_PROMPT.go).toBe('Verify with WhatsApp');
    expect(VERIFY_PROMPT.later).toBe('Later');
    expect(VERIFY_PROMPT.notOnList).toBe(
      'Your gym does not have this number yet. Ask the front desk to add it, then tap Try again.',
    );
    expect(VERIFY_PROMPT.tryAgain).toBe('Try again');
  });
  it('the not-on-list answer never says the gym was not found (the member just joined it)', () => {
    // G5 feel review, 3 Dec 2026 (rel-r782-f1-not-on-list.png): the heading read "We did not find your gym" right
    // after the member joined that gym; what is missing is their number on the gym's list.
    expect(VERIFY_PROMPT.notOnListTitle).toBe("Not on your gym's list yet");
    const find = readFileSync(join(__dirname, '../../src/app/find-gym.tsx'), 'utf8');
    const start = find.indexOf("step.kind === 'none' && findNoneCard(from) === 'list'");
    expect(start).toBeGreaterThan(0);
    const verifyCard = find.slice(start, find.indexOf("step.kind === 'none' ? (", start));
    expect(verifyCard).toContain('VERIFY_PROMPT.notOnListTitle');
    expect(verifyCard).not.toContain('FIND_GYM.notFoundTitle');
  });
  it('a proof that ran out says "This took too long", never "check"', () => {
    expect(stateWords('expired')).toBe('This took too long. Tap Start again.');
    expect(findProblemWords('BAD_PROOF')).toBe('This took too long. Tap “Verify with WhatsApp” again.');
    const all = Object.values(VERIFY_PROMPT).join(' | ');
    expect(all).not.toMatch(/\bcheck/i);
    expect(all).not.toMatch(/paid/i);
  });
});

describe('R-782 verify-membership pop-up: wiring', () => {
  it('a fresh Find my gym proof counts as waiting; none after forgetting', () => {
    forgetFound();
    expect(proofWaiting()).toBe(false);
    rememberFound('proof-1', { gymId: 'g1', gymName: 'Iron Temple', joinCode: 'IRON01', endsOn: null, pass: false });
    expect(proofWaiting()).toBe(true);
    forgetFound();
    expect(proofWaiting()).toBe(false);
  });
  it('the host sits outside the rebuilt screen; R-917: a join opens /verify-gym, never the pop-up; Find my gym reads from=verify', () => {
    const layout = readFileSync(join(__dirname, '../../src/app/_layout.tsx'), 'utf8');
    expect(layout).toMatch(/<VerifyPromptHost \/>/);
    expect(layout.indexOf('<VerifyPromptHost />')).toBeGreaterThan(layout.indexOf('<RootFrame key={epoch}'));
    const invite = readFileSync(join(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8');
    expect(invite).not.toContain('offerVerifyAfterJoin(');
    // join-one-journey B3: the number is verified BEFORE the join, by the one engine; /verify-gym stays for the Gym tab.
    expect(invite).toContain('await startJoinVerify(');
    expect(invite).not.toContain('joinFromInvite(');
    expect(readFileSync(join(__dirname, '../../src/shop/MembershipCard.tsx'), 'utf8')).toContain("'/verify-gym?from=gym'");
    const find = readFileSync(join(__dirname, '../../src/app/find-gym.tsx'), 'utf8');
    // R-891: the list card is chosen by findNoneCard (verify and connect), pinned to 'list' for verify here.
    expect(find).toContain("findNoneCard(from) === 'list'");
    expect(findNoneCard('verify')).toBe('list');
    expect(find).toContain('VERIFY_PROMPT.notOnList');
    const host = readFileSync(join(__dirname, '../../src/shop/VerifyPromptHost.tsx'), 'utf8');
    expect(host).toMatch(/Platform\.OS !== 'android'/);
  });
  it('a member found by Find my gym (often at home) is not offered "Check in now"; the gate QR still is', () => {
    // Review finding: verify -> "Join <gym>" lands an already-joined member on the Join screen, whose big
    // "Check in now" (R-781) would log a visit from home. Find my gym marks its link; the screen hides the button.
    const find = readFileSync(join(__dirname, '../../src/app/find-gym.tsx'), 'utf8');
    // R-891: the path is built by joinPathFromFind; from the verify pop-up it is still exactly ?from=find.
    // R-1060: the join screen replaces Find my gym (Back there never shows the search again).
    expect(find).toContain('router.replace(joinPathFromFind(gym.joinCode, from)');
    expect(joinPathFromFind('RAMS01', 'verify')).toBe('/j/RAMS01?from=find');
    expect(find).not.toMatch(/router\.push\(`\/j\/\$\{gym\.joinCode\}`\)/);
    const invite = readFileSync(join(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8');
    expect(invite).toMatch(/const fromFind = .*=== 'find'/);
    expect(invite).toContain('{code && !fromFind ? (');
  });
});
