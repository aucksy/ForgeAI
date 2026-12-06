/**
 * R-878: a camera that cannot start never crashes the app (docs/designs/R-878.md).
 *
 * Device QA 47103454806 / 47103459392 (part u782b): "Scan the QR code at your gym" closed the app to the home
 * screen. CameraX (inside expo-camera's CameraView) throws "Device reporting less cameras than anticipated" on
 * the main thread when the phone declares a camera that is not there (the QA emulator has no back camera), and
 * nothing catches it. The scanner now reads the phone's real cameras first and never mounts the camera view when
 * CameraX would throw; it says so calmly, logs why, and offers a way back. The photo screens (system camera app)
 * say "choose from the gallery" instead of "try again" when the phone has no camera at all.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..', '..');
const src = (p: string) => readFileSync(join(root, p), 'utf8');

const EMULATOR = { saysBack: true, saysFront: true, back: 0, front: 1, total: 1, error: null };
const NORMAL = { saysBack: true, saysFront: true, back: 1, front: 1, total: 2, error: null };
const NO_CAMERA = { saysBack: false, saysFront: false, back: 0, front: 0, total: 0, error: null };

describe('R-878: the phone camera facts (iPhone and Android sides)', () => {
  it('iPhone: no native facts, so the scanner keeps expo-camera\'s own "did not start" path', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.cameraFactsFrom('ios', { cameraFacts: () => EMULATOR })).toBeNull();
    expect(m.scannerCameraProblem(null)).toBeNull();
    expect(m.photoCameraProblem(null)).toBeNull();
  });
  it('Android: reads the facts; an older build without the call, or a call that throws, counts as unknown', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.cameraFactsFrom('android', { cameraFacts: () => NORMAL })).toEqual(NORMAL);
    expect(m.cameraFactsFrom('android', {})).toBeNull();
    expect(m.cameraFactsFrom('android', null)).toBeNull();
    expect(
      m.cameraFactsFrom('android', {
        cameraFacts: () => {
          throw new Error('boom');
        },
      }),
    ).toBeNull();
  });
});

describe('R-878: when the scanner must not start the camera', () => {
  it('the QA emulator (back camera declared, none there) is a problem: CameraX would crash', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem(EMULATOR)).toMatch(/back camera/);
  });
  it('a normal phone is fine', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem(NORMAL)).toBeNull();
  });
  it('a front camera declared but missing is a problem too (CameraX checks every declared camera)', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem({ ...NORMAL, front: 0, total: 1 })).toMatch(/front camera/);
  });
  it('no back camera at all is a problem even when none is declared (the poster needs the back camera)', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem({ ...EMULATOR, saysBack: false })).toMatch(/back camera/);
  });
  it('the camera list could not be read: a problem, with the reason', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem({ ...NORMAL, error: 'CameraAccessException: disabled' })).toMatch(/CameraAccessException/);
  });
});

describe('R-878: the scanner panel states, in order', () => {
  it('no usable camera beats every permission state, and the permission is never asked', async () => {
    const m = await import('@/lib/cameraCheck');
    for (const permission of [null, { granted: false, canAskAgain: true, status: 'undetermined' }, { granted: true, canAskAgain: true, status: 'granted' }]) {
      expect(m.scannerView({ cameraProblem: 'no back camera', permission, mountFailed: false })).toBe('noCamera');
    }
    expect(m.shouldAskCamera({ cameraProblem: 'no back camera', permission: { granted: false, canAskAgain: true, status: 'undetermined' } })).toBe(false);
    expect(m.shouldAskCamera({ cameraProblem: null, permission: { granted: false, canAskAgain: true, status: 'undetermined' } })).toBe(true);
  });
  it('a camera that fails to start shows the same calm state', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerView({ cameraProblem: null, permission: { granted: true, canAskAgain: true, status: 'granted' }, mountFailed: true })).toBe('noCamera');
  });
  it('permission: not read yet, asking, refused, refused for good (Settings), allowed', async () => {
    const m = await import('@/lib/cameraCheck');
    const v = (permission: { granted: boolean; canAskAgain: boolean; status: string } | null) => m.scannerView({ cameraProblem: null, permission, mountFailed: false });
    expect(v(null)).toBe('wait');
    expect(v({ granted: false, canAskAgain: true, status: 'undetermined' })).toBe('asking');
    expect(v({ granted: false, canAskAgain: true, status: 'denied' })).toBe('refused');
    expect(v({ granted: false, canAskAgain: false, status: 'denied' })).toBe('settings');
    expect(v({ granted: true, canAskAgain: true, status: 'granted' })).toBe('live');
  });
});

describe('R-878: photo screens with no camera at all', () => {
  it('only a phone with zero cameras is "missing" (any camera lets the camera app open)', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.photoCameraProblem(NO_CAMERA)).toMatch(/no camera/);
    expect(m.photoCameraProblem(EMULATOR)).toBeNull();
  });
  it("our 'camera-missing' and the picker's own no-camera errors read as missing; a refusal does not", async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.isCameraMissing(new Error('camera-missing'))).toBe(true);
    expect(m.isCameraMissing(new Error('Camera not available on simulator'))).toBe(true);
    expect(m.isCameraMissing(new Error('No Activity found to handle Intent { act=android.media.action.IMAGE_CAPTURE }'))).toBe(true);
    expect(m.isCameraMissing(new Error('camera-denied'))).toBe(false);
    expect(m.isCameraMissing(new Error('User rejected permissions'))).toBe(false);
    expect(m.isCameraMissing(null)).toBe(false);
  });
  it('the words say why and what to do', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.CAMERA_MISSING_TEXT).toBe('Your phone does not have a working camera to take a photo. Tap "Choose from gallery" to pick a photo from your phone instead.');
  });
});

describe('R-878: the words (member-words: plain, why, what to do)', () => {
  it('scanner: why it cannot start, the front desk for check-in (the join line is below, R-878 G5), and a close button', async () => {
    const { SCAN_WORDS } = await import('@/shop/scanPoster');
    expect(SCAN_WORDS.noCamera).toBe('Your phone camera is not working, so the scanner cannot start. Ask the front desk to check you in instead.');
    expect((SCAN_WORDS as Record<string, string>).close).toBe('Close the scanner');
  });
  it('welcome step: the same fact, and typing the code below', async () => {
    const { WELCOME_SCAN_WORDS } = await import('@/onboarding/welcomeGym');
    expect(WELCOME_SCAN_WORDS.noCamera).toBe("The camera isn't working on this phone, so type your gym's code below instead.");
  });
});

describe('R-878 family guard: every camera entry uses the check', () => {
  it('the scanner panel decides with scannerView, logs a failed start, and offers a close', () => {
    const s = src('src/shop/PosterScanner.tsx');
    expect(s).toMatch(/scannerView\(/);
    expect(s).toMatch(/scannerCameraProblem\(/);
    expect(s).toMatch(/reportCaught\('gym\/scanner'/);
    expect(s).toMatch(/\[ForgeInfo\] gym scanner: no usable camera/);
    expect(s).toMatch(/onClose/);
  });
  it('the /scan screen passes its close', () => {
    expect(src('src/shop/ScanPosterScreen.tsx')).toMatch(/onClose=\{close\}/);
  });
  it('the native module answers cameraFacts', () => {
    expect(src('modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt')).toMatch(/Function\("cameraFacts"\)/);
    expect(src('src/tracker/phone/native.ts')).toMatch(/cameraFacts\?\(\)/);
  });
  it('every photo service checks for a camera after the permission ask', () => {
    for (const f of ['profilePhoto', 'progressPhotos', 'workoutPhotos', 'exerciseMedia']) {
      const s = src(`src/tracker/services/${f}.ts`);
      const ask = s.indexOf('requestCameraPermissionsAsync');
      const check = s.indexOf('photoCameraMissing(');
      expect(check, f).toBeGreaterThan(ask);
      expect(ask, f).toBeGreaterThan(-1);
    }
  });
  it('every photo screen says the no-camera line instead of "try again"', () => {
    for (const f of ['src/app/edit-profile.tsx', 'src/app/photos/index.tsx', 'src/app/measures/add.tsx', 'src/app/library/new.tsx', 'src/tracker/services/workoutPhotos.ts']) {
      // R-878 G5: through cameraMissingFor (isCameraMissing for a camera pick only).
      expect(src(f), f).toMatch(/cameraMissingFor\(/);
    }
  });
});

/**
 * R-878 G5 fixes (3 Dec 2026): code review A (a GALLERY failure showed "this phone has no camera") and the second
 * feel review's dead ends on Device QA 47131602699 (rel-r878-b1, c1, c2, d1, e3).
 */
describe('R-878 G5: a gallery failure is its own failure', () => {
  it('only a camera pick can be "no camera"; a gallery pick never is', async () => {
    const m = await import('@/lib/cameraCheck');
    const noActivity = new Error('No Activity found to handle Intent { act=android.intent.action.GET_CONTENT }');
    expect(m.cameraMissingFor('gallery', noActivity)).toBe(false);
    expect(m.cameraMissingFor('gallery', new Error('camera-missing'))).toBe(false);
    expect(m.cameraMissingFor('camera', noActivity)).toBe(true);
    expect(m.cameraMissingFor('photo', new Error('camera-missing'))).toBe(true);
    expect(m.cameraMissingFor('video', new Error('Camera not available on simulator'))).toBe(true);
    expect(m.cameraMissingFor('camera', new Error('camera-denied'))).toBe(false);
  });
  it('every photo screen decides "no camera" by the pick, and has its own gallery line', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.GALLERY_FAILED_TEXT).toBe('We could not open your phone gallery or add the photo you picked. Please try again.');
    for (const f of ['src/app/edit-profile.tsx', 'src/app/photos/index.tsx', 'src/app/measures/add.tsx', 'src/app/library/new.tsx', 'src/tracker/services/workoutPhotos.ts']) {
      expect(src(f), f).toMatch(/cameraMissingFor\(/);
      expect(src(f), f).toMatch(/GALLERY_FAILED_TEXT/);
      expect(src(f), f).not.toMatch(/isCameraMissing\(e\)/);
    }
    expect(src('src/tracker/components/WorkoutPhotos.tsx')).toMatch(/reportWorkoutPhotoProblem\(e, undefined, from\)/);
  });
});

describe('R-878 G5: no dead ends after "no camera"', () => {
  it('where the words say "choose from the gallery", that button is there', () => {
    // Sheets (profile photo, exercise media): the sheet's own button opens the gallery; Close stays.
    for (const f of ['src/app/edit-profile.tsx', 'src/app/library/new.tsx']) {
      expect(src(f), f).toMatch(/confirmLabel: 'Choose from gallery'/);
      expect(src(f), f).toMatch(/cancelLabel: 'Close'/);
    }
    // Lines (progress photos, workout photos): a "Choose from gallery" button under the line.
    for (const f of ['src/app/photos/index.tsx', 'src/tracker/components/WorkoutPhotos.tsx']) {
      expect(src(f), f).toMatch(/cameraMissing \? <GhostButton label="Choose from gallery"/);
    }
    // Progress photos' empty page stops saying "Take one" once the camera is known missing.
    expect(src('src/app/photos/index.tsx')).toMatch(/cameraMissing\s*\?\s*'Tap "Add a photo" and choose one from your gallery/);
  });
  it('the "No camera" sheet never sits over a "Saving the photo…" that is not happening (rel-r878-c2, run 47156379507)', () => {
    // The busy state clears BEFORE the sheet opens, on both sheet screens.
    for (const [f, busy] of [['src/app/edit-profile.tsx', 'setPhotoBusy'], ['src/app/library/new.tsx', 'setMediaBusy']]) {
      const s = src(f);
      const sheet = s.indexOf("title: 'No camera'");
      const before = s.slice(s.lastIndexOf('cameraMissingFor(', sheet), sheet);
      expect(before, f).toContain(`${busy}(false)`);
    }
  });
  it('check-in scanner ends at the front desk; a join scanner offers "Type a gym code"', async () => {
    const s = await import('@/shop/scanPoster');
    expect(s.scannerNoCamera(true)).toEqual({ line: 'Your phone camera is not working, so the scanner cannot start. Ask the front desk to check you in instead.', typeCode: false });
    expect(s.scannerNoCamera(false)).toEqual({
      line: 'Your phone camera is not working, so the scanner cannot start. Tap "Type a gym code" to enter your gym\'s join code instead. The front desk can give you this code.',
      typeCode: true,
    });
    expect((s.SCAN_WORDS as Record<string, string>).typeCode).toBe('Type a gym code');
    const screen = src('src/shop/ScanPosterScreen.tsx');
    expect(screen).toMatch(/scannerNoCamera\(inGym\)/);
    expect(screen).toMatch(/useGymShop\(/);
  });
  it('"Type a gym code" opens the code box on the screen the scanner closes to', async () => {
    const s = await import('@/shop/scanPoster');
    s.askForCodeBox();
    expect(s.takeCodeBoxAsk()).toBe(true);
    expect(s.takeCodeBoxAsk()).toBe(false);
    expect(src('src/shop/ScanPosterScreen.tsx')).toMatch(/askForCodeBox\(\)/);
    for (const f of ['src/app/connect-gym.tsx', 'src/components/settings/JoinGymCard.tsx']) expect(src(f), f).toMatch(/takeCodeBoxAsk\(\)/);
  });
  it('welcome step: once the camera failed, the scan box does not come back', () => {
    expect(src('src/shop/PosterScanner.tsx')).toMatch(/onNoCamera\?\.\(\)/);
    const w = src('src/onboarding/components/WelcomeGymCode.tsx');
    expect(w).toMatch(/onNoCamera=\{/);
    expect(w).toMatch(/scanning \|\| noCamera/);
  });
  it('Device QA turns the phone and sends it to the background on every no-camera screen', () => {
    const sh = src('qa/run-device-qa.sh');
    for (const pg of ['scan', 'checkin', 'photos', 'welcome']) expect(sh, pg).toMatch(new RegExp(`r878_life ${pg} `));
  });
});

describe('R-881 (carried R-878): "Take a photo" on an iPhone with no camera never closes the app', () => {
  // iPhone trials 47161235395 / 47185938595: expo-image-picker asked a simulator (no camera) for the camera and
  // UIKit closed the app ('Source type 1 not available'); nothing in JS can catch it, so the check runs first.
  it('an iPhone that is not a real device has no camera; a real iPhone or an unknown answer keeps the camera', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.photoCameraProblem(m.iphoneCameraFacts('ios', false))).toBe('no camera on this phone');
    expect(m.iphoneCameraFacts('ios', true)).toBeNull();
    expect(m.iphoneCameraFacts('ios', null)).toBeNull();
    expect(m.iphoneCameraFacts('ios', undefined)).toBeNull();
    expect(m.iphoneCameraFacts('android', false)).toBeNull();
  });
  it('every "Take a photo" path asks photoCameraMissing (Android facts or the iPhone check) before the picker', () => {
    for (const p of ['src/tracker/services/exerciseMedia.ts', 'src/tracker/services/profilePhoto.ts',
      'src/tracker/services/progressPhotos.ts', 'src/tracker/services/workoutPhotos.ts']) {
      const s = src(p);
      expect(s, p).toContain("if (photoCameraMissing()) throw new Error('camera-missing')");
      expect(s.indexOf('photoCameraMissing()'), p).toBeLessThan(s.indexOf('launchCameraAsync'));
    }
  });
  it('photoCameraMissing never throws and reads expo-device lazily (no native import at module load)', () => {
    const s = src('src/lib/cameraCheck.ts');
    expect(s).toContain("require('expo-device')");
    expect(s).not.toMatch(/^import .*expo-device/m);
  });
});
