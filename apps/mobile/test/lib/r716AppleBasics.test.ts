/**
 * R-716: Apple basics for the first iPhone store build. Every line below is a "Sees" or "Must NOT see" line of
 * docs/designs/R-716.md (decisions 1-14). Pure answers only (vitest runs with Platform.OS 'android', so each
 * iPhone answer takes the iPhone flag as an argument). Android keeps every answer it gives today. The built
 * iPhone app itself is checked in the cloud by scripts/ci/apple_basics.py.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { EMPTY_PLAN, type PlanBlob } from '@/plan/memberPlan';

// F396 (R-1085): the iPhone link file lives in the panel Worker (one source), not in docs/ios any more.
import { APPLE_APP_SITE_ASSOCIATION } from '../../../../deploy/panel/wellKnown.js';

const MOBILE = join(__dirname, '..', '..');
const SRC = join(MOBILE, 'src');
const REPO = join(MOBILE, '..', '..');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');

type Plugin = string | [string, Record<string, unknown>];
const expo = (JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8')) as { expo: Record<string, unknown> }).expo;
const plugins = expo.plugins as Plugin[];
const props = (name: string): Record<string, unknown> => {
  const p = plugins.find((x) => (Array.isArray(x) ? x[0] : x) === name);
  return Array.isArray(p) ? p[1] : {};
};
const ios = (expo.ios ?? {}) as Record<string, unknown>;
const infoPlist = (ios.infoPlist ?? {}) as Record<string, unknown>;

// The final texts (coordinator, 30 Nov 2026). docs/designs/R-716-permission-facts.md.
const CAMERA =
  "MettleUp uses your camera when you scan your gym's QR poster to join or check in. You can also use the camera to take a photo or video in the app, such as a progress photo, a profile photo, or a video of your own exercise.";
const PHOTOS =
  'MettleUp opens your photos only when you choose a photo or video to add to the app, such as a progress photo, your profile photo, or a video of your own exercise.';
const MIC =
  'MettleUp uses your microphone only while you record a voice message after you tap "Speak" in "Help and feedback", or the sound of a video of your own exercise.';
const SPEECH = 'MettleUp uses speech recognition to turn your voice into text only when you tap a microphone button in a text box.';
const PHOTOS_ADD = 'MettleUp adds a picture or video to your photos only when you choose "Save Image" or "Save Video" in the share menu.';

describe('R-716 Apple keys in the app config', () => {
  it('privacy manifest: every accessed API has a type and at least one reason; no tracking', () => {
    const pm = ios.privacyManifests as { NSPrivacyAccessedAPITypes?: { NSPrivacyAccessedAPIType: string; NSPrivacyAccessedAPITypeReasons: string[] }[]; NSPrivacyTracking?: boolean };
    expect(Array.isArray(pm?.NSPrivacyAccessedAPITypes)).toBe(true);
    expect(pm.NSPrivacyAccessedAPITypes!.length).toBeGreaterThan(0);
    for (const t of pm.NSPrivacyAccessedAPITypes!) {
      expect(t.NSPrivacyAccessedAPIType).toMatch(/^NSPrivacyAccessedAPICategory/);
      expect(t.NSPrivacyAccessedAPITypeReasons.length).toBeGreaterThan(0);
    }
    // UserDefaults is reached by AsyncStorage and expo-secure-store on every launch.
    expect(pm.NSPrivacyAccessedAPITypes!.map((t) => t.NSPrivacyAccessedAPIType)).toContain('NSPrivacyAccessedAPICategoryUserDefaults');
    expect(pm.NSPrivacyTracking ?? false).toBe(false);
  });

  it('export compliance: the app uses no encryption of its own', () => {
    expect(infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
  });

  it('minimum iOS 18.0, set once', () => {
    expect((props('expo-build-properties').ios as Record<string, unknown>)?.deploymentTarget).toBe('18.0');
    const raw = readFileSync(join(MOBILE, 'app.json'), 'utf8');
    expect(raw.match(/deploymentTarget/g)?.length).toBe(1);
  });

  it('verified links: the iPhone hosts are exactly the Android app-link hosts', () => {
    const filters = ((expo.android as Record<string, unknown>).intentFilters as { autoVerify?: boolean; data: { host: string }[] }[]).filter((f) => f.autoVerify);
    const hosts = [...new Set(filters.flatMap((f) => f.data.map((d) => d.host)))].sort();
    expect(hosts.length).toBeGreaterThan(0);
    expect([...((ios.associatedDomains as string[]) ?? [])].sort()).toEqual(hosts.map((h) => `applinks:${h}`));
  });

  it('the iPhone link file the Worker serves names the app and the Android paths', () => {
    const filters = ((expo.android as Record<string, unknown>).intentFilters as { autoVerify?: boolean; data: { pathPrefix: string }[] }[]).filter((f) => f.autoVerify);
    const paths = [...new Set(filters.flatMap((f) => f.data.map((d) => `${d.pathPrefix}*`)))].sort();
    const aasa = APPLE_APP_SITE_ASSOCIATION;
    const d = aasa.applinks.details[0];
    expect(d.appIDs).toEqual([`6LR22K4WZ9.${ios.bundleIdentifier as string}`]);
    expect(d.components.map((c) => c['/']).sort()).toEqual(paths);
    expect(readFileSync(join(REPO, '.github', 'workflows', 'ios-release.yml'), 'utf8')).toContain('TEAM_ID: 6LR22K4WZ9');
  });
});

describe('R-716 permission lines say what the app really does', () => {
  it('camera, photos and speech: the final texts, word for word', () => {
    expect(props('expo-image-picker').cameraPermission).toBe(CAMERA);
    expect(props('expo-image-picker').photosPermission).toBe(PHOTOS);
    expect(props('expo-speech-recognition').speechRecognitionPermission).toBe(SPEECH);
  });

  it('microphone: every plugin that writes the line gives the same final text', () => {
    for (const p of ['expo-image-picker', 'expo-speech-recognition', 'expo-audio']) expect(props(p).microphonePermission, p).toBe(MIC);
  });

  it('add to photos: the line exists, so "Save Image" in the share menu cannot close the app', () => {
    expect(infoPlist.NSPhotoLibraryAddUsageDescription).toBe(PHOTOS_ADD);
  });

  it('no Face ID line: the app never asks for Face ID', () => {
    expect(props('expo-secure-store').faceIDPermission).toBe(false);
    expect(read('lib/keys.ts').includes('requireAuthentication')).toBe(false);
  });

  it('must NOT see: meals, nutrition or the AI coach in any purpose line', () => {
    const lines = [
      ...['expo-image-picker', 'expo-speech-recognition', 'expo-audio'].flatMap((p) => Object.values(props(p)).filter((v) => typeof v === 'string')),
      ...Object.entries(infoPlist).filter(([k, v]) => k.endsWith('UsageDescription') && typeof v === 'string').map(([, v]) => v),
    ] as string[];
    for (const l of lines) expect(l).not.toMatch(/meal|nutrition|coach/i);
  });

  it('a note beside the coach voice button says to widen the microphone line if the coach comes back', () => {
    expect(read('components/chat/InputBar.tsx')).toContain('If the AI coach comes back, update the iPhone microphone text in app.json to include voice typing.');
  });
});

describe('R-716 no background audio mode on iPhone, Android unchanged', () => {
  // Coordinator, 30 Nov 2026: on once the R-720 rest alert is confirmed to use a scheduled notification sound.
  // Confirmed: iPhone run 47018153593 (3 Dec 2026), all four rest-alert parts green with the app away or closed.
  it('the iPhone-only remover is the first plugin (config mods run last-listed first)', () => {
    expect(plugins[0]).toBe('./plugins/ios-no-background-audio/withNoBackgroundAudio.js');
    const src = readFileSync(join(MOBILE, 'plugins', 'ios-no-background-audio', 'withNoBackgroundAudio.js'), 'utf8');
    expect(src).toContain('withInfoPlist');
    expect(src).toContain("'audio'");
    expect(src).not.toMatch(/withAndroidManifest/);
  });

  it('Android keeps the expo-audio defaults (its manifest does not change)', () => {
    expect('enableBackgroundPlayback' in props('expo-audio')).toBe(false);
    expect('enableBackgroundRecording' in props('expo-audio')).toBe(false);
  });

  it('the app never plays sound in the background', async () => {
    const { audioModeFor } = await import('@/tracker/services/workoutSounds');
    expect(audioModeFor('ios').shouldPlayInBackground).toBe(false);
  });
});

describe('R-716 the gym-ended lock on iPhone, exactly as Android', () => {
  type A = (b: PlanBlob, t: string, qa: boolean, on: boolean, iphone: boolean) => { why: string; all: boolean; gymEnded?: { gymName: string } | null };
  const TODAY = '2026-11-30';
  const gym = (lockAfterEnd: boolean): PlanBlob => ({
    ...EMPTY_PLAN,
    trialStartedOn: '2026-08-01',
    gym: { memberId: 'm1', gymName: 'Iron Temple', endsOn: '2026-10-01', lockAfterEnd },
  });

  it('iPhone: a gym that locks after its plan ended no longer locks anything (R-721: iPhone is open in every case)', async () => {
    const accessOf = (await import('@/plan/memberPlan')).accessOf as unknown as A;
    expect(accessOf(gym(true), TODAY, false, true, true)).toEqual({ all: true, why: 'off' });
  });

  it('Android: the same member is locked today (unchanged)', async () => {
    const accessOf = (await import('@/plan/memberPlan')).accessOf as unknown as A;
    const a = accessOf(gym(true), TODAY, false, true, false);
    expect(a.why).toBe('free');
    expect(a.gymEnded?.gymName).toBe('Iron Temple');
  });

  it('iPhone: a gym that does not lock, the free month and the free part stay open (R-715)', async () => {
    const accessOf = (await import('@/plan/memberPlan')).accessOf as unknown as A;
    // A gym that does not lock keeps every feature open after its plan ends (memberAccess: why 'gym').
    expect(accessOf(gym(false), TODAY, false, true, true).all).toBe(true);
    expect(accessOf({ ...EMPTY_PLAN, trialStartedOn: '2026-11-20' }, TODAY, false, true, true).why).toBe('off');
    expect(accessOf({ ...EMPTY_PLAN, trialStartedOn: '2026-08-01' }, TODAY, false, true, true).why).toBe('off');
  });

  it('nothing locks on either phone while the plan switch is off', async () => {
    const accessOf = (await import('@/plan/memberPlan')).accessOf as unknown as A;
    expect(accessOf(gym(true), TODAY, false, false, true).why).toBe('off');
    expect(accessOf(gym(true), TODAY, false, false, false).why).toBe('off');
  });
});

describe('R-716 the iPhone lock pop-up: the gym, one Close, never Plus or a call to pay', () => {
  type Sheet = { title: string; body: string; seePlus: boolean };
  type F = (feature: string, iphone: boolean, gymName: string | null, have?: number | null) => Sheet;
  const FEATURES = ['olderCharts', 'weightSuggestions', 'calculators', 'ownExercises'] as const;

  it('iPhone: names the gym plan, keeps what was logged, no Plus, no price, no pay words', async () => {
    const lockedSheet = (await import('@/plan/planWords') as unknown as { lockedSheet: F }).lockedSheet;
    for (const f of FEATURES) {
      const s = lockedSheet(f, true, 'Iron Temple', 9);
      expect(s.seePlus, f).toBe(false);
      expect(`${s.title} ${s.body}`, f).not.toMatch(/Plus|₹|price|buy|upgrade|renew|pay|free/i);
      expect(s.body, f).toContain('Your plan at Iron Temple has ended.');
      expect(s.body, f).toContain('Everything you have logged stays in the app.');
    }
    expect(lockedSheet('calculators', true, 'Iron Temple').title).toBe('The calculators came with your gym plan');
    expect(lockedSheet('ownExercises', true, 'Iron Temple', 9).title).toBe('You have 9 exercises of your own');
    expect(lockedSheet('ownExercises', true, 'Iron Temple', 9).body).toContain('this one is not saved');
    expect(lockedSheet('ownExercises', true, 'Iron Temple', 9).body).toContain('"Close" keeps what you typed.');
  });

  it('iPhone: no gym name shows no blank', async () => {
    const lockedSheet = (await import('@/plan/planWords') as unknown as { lockedSheet: F }).lockedSheet;
    const s = lockedSheet('calculators', true, null);
    expect(s.body).toContain('Your gym plan has ended.');
    expect(s.body).not.toMatch(/at\s+has|undefined|null/);
  });

  it('Android: the pop-up is exactly as today', async () => {
    const w = await import('@/plan/planWords');
    const lockedSheet = (w as unknown as { lockedSheet: F }).lockedSheet;
    for (const f of FEATURES) {
      const s = lockedSheet(f, false, 'Iron Temple', 9);
      expect(s).toEqual({ title: w.lockedTitle(f, 9), body: w.lockedBody(f), seePlus: true });
    }
  });

  it('the locked suggested-weight line: iPhone names the gym plan, Android as today', async () => {
    const w = await import('@/plan/planWords') as unknown as { suggestionLockedLine: (iphone: boolean) => string; SUGGESTION_LOCKED_LINE: string };
    expect(w.suggestionLockedLine(true)).toBe('Suggested weight and reps ended with your gym plan');
    expect(w.suggestionLockedLine(false)).toBe(w.SUGGESTION_LOCKED_LINE);
  });

  it('every locked place goes through the one sheet; on iPhone it is a notice with Close only', () => {
    const locked = read('plan/locked.ts');
    expect(locked).toContain('lockedSheet(');
    expect(locked).toContain('onIphone()');
    expect(locked).toContain('notice: true');
    const card = read('tracker/components/ExerciseLogCard.tsx');
    expect(card).toContain('suggestionLockedLine(');
    expect(card).not.toContain('SUGGESTION_LOCKED_LINE');
  });

  it('one-rep-max opened while locked on iPhone never lands on the closed Plus page', () => {
    const src = read('app/one-rep-max.tsx');
    expect(src).toContain('onIphone()');
    expect(src).toContain('explainLocked(');
    expect(src).toContain('canGoBack()');
  });
});

describe('R-716 edge swipe on the import screen', () => {
  it('off while the import writes and in the routine steps; on everywhere else', async () => {
    const { importSwipeAllowed } = (await import('@/lib/swipeBack')) as unknown as { importSwipeAllowed: (p: string) => boolean };
    expect(importSwipeAllowed('importing')).toBe(false);
    expect(importSwipeAllowed('routines')).toBe(false);
    for (const p of ['idle', 'preview', 'done', 'undone']) expect(importSwipeAllowed(p), p).toBe(true);
  });

  // G5 code review (3 Dec 2026): Replace keeps the phase 'preview' while it asks and makes the safety copy, and
  // Undo keeps 'done' while it restores. A swipe then left mid-write and the member never saw the result or Undo.
  it('off while the screen is busy or undoing, whatever the phase', async () => {
    const { importSwipeAllowed } = (await import('@/lib/swipeBack')) as unknown as {
      importSwipeAllowed: (p: string, working?: boolean) => boolean;
    };
    for (const p of ['idle', 'preview', 'done', 'undone']) expect(importSwipeAllowed(p, true), p).toBe(false);
    for (const p of ['idle', 'preview', 'done', 'undone']) expect(importSwipeAllowed(p, false), p).toBe(true);
  });

  it('the import screen sets the swipe from its phase', () => {
    const src = read('app/import/index.tsx');
    expect(src).toContain('importSwipeAllowed(phase, busy || undoing)');
    expect(src).toContain('gestureEnabled');
  });

  it('the screens R-715 closed stay closed', async () => {
    const { NO_SWIPE_BACK } = await import('@/lib/swipeBack');
    for (const s of ['session/active', 'plan/build', 'routines/first', 'import/routines']) expect(NO_SWIPE_BACK as readonly string[]).toContain(s);
  });
});
