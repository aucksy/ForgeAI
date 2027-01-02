/**
 * R-1099 F445 (change desk-adds-missing-member, design W1-W4, tasks 7.1-7.3): a verify that completes lands on the
 * Workout tab with "Your {gym} membership is verified."; a verify started from a Gym tab card goes back to the Gym
 * tab; exits that are not a verify ("Skip for now", "Verify later", Back) keep today's place.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => undefined,
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => undefined,
}));
vi.mock('@/shop/pendingLeave', () => ({
  LEAVE_PENDING_STORAGE_KEY: 'forgeai-gym-leave-pending',
  leaveOnServer: async () => true,
}));
vi.mock('@/shop/gymReminders', () => ({ forgetGymReminders: async () => undefined }));
vi.mock('@/tracker/services/trainerVideos', () => ({ forgetTrainerVideos: async () => undefined }));
vi.mock('@/shop/gymApi', () => ({ apiClaimPhone: async () => null, apiFindGyms: async () => null, apiMembership: async () => null }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
// shop/verifiedNote reads only the demo flag from the onboarding store.
vi.mock('@/onboarding/store/onboardingStore', () => ({ useOnboarding: { getState: () => ({ demo: false }) } }));
vi.mock('@/onboarding/phoneSignInApi', () => ({
  finishStraightIn: async () => 'in',
  useStraightIn: { getState: () => ({ gymName: null, needsSteps: null }), setState: () => undefined },
}));
vi.mock('react-native', async () => {
  const { mem } = await import('./eraseFakes');
  const fixed: Record<string, unknown> = {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: async (k: string) => {
      mem.delete(k);
    },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    Linking: { openURL: () => Promise.resolve(), canOpenURL: async () => true },
    Platform: { OS: 'test', select: (o: Record<string, unknown>) => o.default },
  };
  const stub: unknown = new Proxy({}, {
    has: () => true,
    get(_t, k) {
      if (k === 'default') return stub;
      if (k === '__esModule') return true;
      if (k === 'then' || typeof k === 'symbol') return undefined;
      if (k in fixed) return fixed[k as string];
      return async () => null;
    },
  });
  return stub as Record<string, unknown>;
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { resetFakes } from './eraseFakes';
import { forgetGymFirst, takeLandOnGym, takeLandVerified, useGymFirst } from '@/onboarding/gymFirstApi';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');
/** One function's body, from its first line to the next line that starts at column 0 with a closing brace. */
const bodyOf = (src: string, head: string): string => {
  const at = src.indexOf(head);
  if (at < 0) return '';
  const end = src.indexOf('\n}', at);
  return src.slice(at, end < 0 ? undefined : end);
};
/** An arrow function inside a component, from `const name = ` to the next `\n  };`. */
const arrowOf = (src: string, head: string): string => {
  const at = src.indexOf(head);
  if (at < 0) return '';
  const rest = src.slice(at);
  const end = rest.search(/\r?\n  };/);
  return end < 0 ? rest : rest.slice(0, end);
};

beforeEach(() => {
  resetFakes();
  forgetGymFirst();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('(a) the welcome: onFound keeps the gym name for the Workout tab, once', () => {
  it('onFound sets landVerified to the gym name, never landOnGym', () => {
    const found = bodyOf(read('onboarding/gymFirstApi.ts'), 'async function onFound(');
    expect(found).toContain("useGymFirst.setState({ step: 'found', landVerified: j.gymName });");
    expect(found).not.toMatch(/landOnGym/);
    // Cleared where it was cleared (the app could not be set up).
    expect(found.match(/landVerified: null/g)?.length).toBe(2);
  });
  it('takeLandVerified returns the gym once, then null', () => {
    expect(takeLandVerified()).toBeNull();
    useGymFirst.setState({ landVerified: 'Iron Paradise' });
    expect(takeLandVerified()).toBe('Iron Paradise');
    expect(takeLandVerified()).toBeNull();
  });
  it('forgetting the welcome drops it', () => {
    useGymFirst.setState({ landVerified: 'Iron Paradise' });
    forgetGymFirst();
    expect(takeLandVerified()).toBeNull();
  });
});

describe('(b) "Skip for now" (proof joined, number not on the list) still opens the Gym tab', () => {
  it('finishOnGymTab sets landOnGym, never landVerified', () => {
    const w = read('onboarding/components/WelcomeScreen.tsx');
    const skip = arrowOf(w, 'const finishOnGymTab = ');
    expect(skip).toMatch(/landOnGym: true/);
    expect(w).not.toMatch(/landVerified/);
    useGymFirst.setState({ landOnGym: true });
    expect(takeLandOnGym()).toBe(true);
    expect(takeLandOnGym()).toBe(false);
  });
});

describe('(c) _layout.tsx: the verified landing', () => {
  const layout = read('app/_layout.tsx');
  it('reads takeLandVerified before takeLandOnGym, opens the Workout tab, the pick on top or the card', () => {
    expect(layout.indexOf('takeLandVerified()')).toBeGreaterThan(0);
    expect(layout.indexOf('takeLandVerified()')).toBeLessThan(layout.indexOf('takeLandOnGym()'));
    expect(layout).toMatch(
      /if \(verifiedAt !== null\) \{\s*router\.replace\('\/workout'\);\s*(?:\/\/[^\n]*\s*)*requestGymSection\('gym'\);\s*if \(backPickWaiting\(\)\) router\.push\(BACK_PICK_PATH as never\);\s*else showVerifiedNote\(verifiedAt\);\s*\}/,
    );
  });
  it('the "just welcomed" branch never runs after a verified landing', () => {
    // Review of 1b: an empty gym name ('') is still a verified landing, so the test is `=== null`, never `!verifiedAt`.
    expect(layout).toContain('if (!landed && verifiedAt === null && !code && !checkIn) {');
    expect(layout).not.toContain('!verifiedAt');
  });
  it('(g) R-1103 #1/#9: a skip stays on the Workout tab; the several-gyms pick still opens on top', () => {
    expect(layout).toMatch(/const landed = takeLandOnGym\(\);\s*if \(landed\) \{[\s\S]{0,1200}if \(backPickWaiting\(\)\) router\.push\(BACK_PICK_PATH as never\);\s*\}/);
    const branch = layout.slice(layout.indexOf('const landed = takeLandOnGym();'), layout.indexOf('const code = openWaitingInvite();'));
    // No move to the Gym tab (R-1103 #9); lab round 2c: the Gym tab, when she opens it, shows My gym (her request card).
    expect(branch).not.toContain("router.replace('/shop')");
    expect(branch).toMatch(/router\.replace\('\/workout'\);[\s\S]*?requestGymSection\('gym'\);/);
  });
  it('the desk request\'s front read starts when the app is ready (W6)', () => {
    expect(layout).toMatch(/import\('@\/shop\/deskAskFront'\)[\s\S]{0,120}startDeskAskFront\(\)/);
  });
});

describe('(d) the app\'s verify screen', () => {
  const screen = read('app/verify-gym.tsx');
  const leave = arrowOf(screen, 'const leave = ');
  it('found with no `from`: where the join went (the Workout tab, or the check-in); the Workout tab gets the card', () => {
    expect(leave).toContain("const to = found && fromGym && next === '/workout' ? '/shop' : next;");
    expect(leave).toContain("if (found && to === '/workout') showVerifiedNote(link?.gymName ?? '');");
    // The old line that turned every found into the Gym tab is gone.
    expect(leave).not.toContain("const to = found && next === '/workout' ? '/shop' : next;");
  });
  it('found with from=gym: the Gym tab\'s "My gym", no card', () => {
    expect(leave).toMatch(/const fromGym = \(Array\.isArray\(params\.from\) \? params\.from\[0\] : params\.from\) === 'gym';/);
    expect(leave).toContain("if (found && to === '/shop') requestGymSection('gym');");
  });
  it('found with then=checkin: the check-in (afterJoinPath), never turned into the Gym tab', () => {
    expect(leave).toContain("const next = gone ? '/workout' : link ? afterJoinPath(link.joinCode, params.then) : '/shop';");
  });
  it('"Verify later" is unchanged: leave() with found false, no card', () => {
    expect(screen).toContain('onLater={() => leave()}');
    expect(leave).toMatch(/if \(found && to === '\/workout'\)/);
  });
});

describe('(e) the Gym tab\'s "Verify your membership" card', () => {
  it('pushes /verify-gym?from=gym', () => {
    expect(read('shop/MembershipCard.tsx')).toContain("router.push('/verify-gym?from=gym' as never)");
  });
});

describe('(f) the join screen', () => {
  const invite = read('shop/InviteScreen.tsx');
  const toVerified = arrowOf(invite, 'const toVerified = ');
  it('the held join\'s found calls toVerified, which shows the backup note and, from the door, goes to the Gym tab', () => {
    expect(invite).toContain("if (heldHere && step === 'found') toVerified();");
    expect(toVerified).toContain('if (fromDoor) return toGym();');
    expect(toVerified).toContain('showBackupNoteOnce();');
    expect(toVerified).toContain('clearJoined();');
    expect(toVerified).toContain('void clearPendingGym();');
    expect(toVerified).toContain("if (to === '/workout') showVerifiedNote(gymName);");
    expect(toVerified).toMatch(/useGymFirst\.getState\(\)\.held\?\.gymName \?\? useGymShop\.getState\(\)\.link\?\.gymName \?\? ''/);
  });
  it('later and stayOld still call toGym (not verified)', () => {
    expect(arrowOf(invite, 'const laterWith = ')).toContain('if (h?.joined) return toGym();');
    expect(arrowOf(invite, 'const stayOld = ')).toContain('if (useGymFirst.getState().held?.joined) return toGym();');
    expect(arrowOf(invite, 'const toGym = ')).not.toContain('showVerifiedNote');
  });
  it('the Find my gym proof exits never ask for the card themselves: claimIfJoined does, once the proof linked THIS gym', () => {
    // Review of 1b: a waiting proof does not say for which gym, so `hadProof` never shows the card.
    // join-one-journey B3: the join screen asks for it in ONE place, toVerified, which runs only on step 'found', and
    // the engine sets that step only after the claim linked her (keptProof.test.ts: a refused link shows the cards).
    expect(invite.match(/showVerifiedNote\(/g)).toHaveLength(1);
    expect(toVerified).toContain('showVerifiedNote(gymName)');
    // F477 (inviteLanding.test.ts): two more ways to the same place, each after the gym said that she is in: the page's own
    // read when it opens, and the verified card that another reader asked for.
    expect(invite.match(/toVerified\(\)/g)).toHaveLength(3);
    expect(invite).toMatch(/if \(end === 'verified'\) \{\s*void noteInGym\(at\);\s*toVerified\(\);/);
    expect(invite).toMatch(/if \(verifiedMeanwhile\(\{[^}]*\}\)\) toVerified\(\);/);
    // The landings themselves are unchanged: the pages under a join from Connect your gym go, then the place of the join.
    expect(toVerified).toMatch(/router\.dismissAll\(\);\s*router\.replace\(to as never\);/);
    expect(toVerified).toContain("const to = code ? afterJoinPath(code, params.then) : '/shop';");
    // A phone that is in the gym already (R-721): after the link succeeded (noteFoundGym), for the gym it linked.
    const api = read('shop/findGymApi.ts');
    expect(api).toMatch(/noteFoundGym\(link\.memberId[\s\S]{0,600}showVerifiedNote\(link\.gymName \|\| p\.gym\.gymName\);/);
  });
  it('join-one-journey B3: no join without a proof: this screen never joins by itself, and the check-in and the door ride along', () => {
    // Before: a join with no proof went first and /verify-gym came after it. Now the one engine verifies, then joins.
    expect(invite).not.toMatch(/joinFromInvite\(|joinGym\(|\/verify-gym/);
    const verifiedJoin = arrowOf(invite, 'const joinVerified = ');
    expect(verifiedJoin).toContain('...heldRoute(routeWord(params.then), routeWord(params.from))');
    expect(invite).toContain('route={heldRoute(routeWord(params.then), routeWord(params.from))}');
    // From the door a verify that completes still goes back to the Gym tab; the check-in poster to its check-in.
    expect(toVerified).toContain('if (fromDoor) return toGym();');
    expect(arrowOf(invite, 'const toGym = ')).toMatch(/if \(fromDoor\) \{\s*requestGymSection\('gym'\);\s*return router\.replace\('\/shop'\);/);
  });
  it('review of 1b: a Find my gym proof for another gym never skips the verify of this gym', async () => {
    // The code of the gym is compared in one place for every join now.
    const f = await import('@/shop/findGymApi');
    f.rememberFound('p-a', { gymId: 'gym-a', gymName: 'Iron Paradise', joinCode: 'IRONPA', endsOn: null, pass: false }, '9876543210');
    expect(f.takeProofFor('CRISPY', '9876543210')).toBeNull();
    expect(f.takeProofFor('IRONPA', '9876543210')).toMatchObject({ proof: 'p-a' });
    f.forgetFound();
  });
});
