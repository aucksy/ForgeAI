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
  it.fails('iPhone: no native facts, so the scanner keeps expo-camera\'s own "did not start" path', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.cameraFactsFrom('ios', { cameraFacts: () => EMULATOR })).toBeNull();
    expect(m.scannerCameraProblem(null)).toBeNull();
    expect(m.photoCameraProblem(null)).toBeNull();
  });
  it.fails('Android: reads the facts; an older build without the call, or a call that throws, counts as unknown', async () => {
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
  it.fails('the QA emulator (back camera declared, none there) is a problem: CameraX would crash', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem(EMULATOR)).toMatch(/back camera/);
  });
  it.fails('a normal phone is fine', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem(NORMAL)).toBeNull();
  });
  it.fails('a front camera declared but missing is a problem too (CameraX checks every declared camera)', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem({ ...NORMAL, front: 0, total: 1 })).toMatch(/front camera/);
  });
  it.fails('no back camera at all is a problem even when none is declared (the poster needs the back camera)', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem({ ...EMULATOR, saysBack: false })).toMatch(/back camera/);
  });
  it.fails('the camera list could not be read: a problem, with the reason', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerCameraProblem({ ...NORMAL, error: 'CameraAccessException: disabled' })).toMatch(/CameraAccessException/);
  });
});

describe('R-878: the scanner panel states, in order', () => {
  it.fails('no usable camera beats every permission state, and the permission is never asked', async () => {
    const m = await import('@/lib/cameraCheck');
    for (const permission of [null, { granted: false, canAskAgain: true, status: 'undetermined' }, { granted: true, canAskAgain: true, status: 'granted' }]) {
      expect(m.scannerView({ cameraProblem: 'no back camera', permission, mountFailed: false })).toBe('noCamera');
    }
    expect(m.shouldAskCamera({ cameraProblem: 'no back camera', permission: { granted: false, canAskAgain: true, status: 'undetermined' } })).toBe(false);
    expect(m.shouldAskCamera({ cameraProblem: null, permission: { granted: false, canAskAgain: true, status: 'undetermined' } })).toBe(true);
  });
  it.fails('a camera that fails to start shows the same calm state', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.scannerView({ cameraProblem: null, permission: { granted: true, canAskAgain: true, status: 'granted' }, mountFailed: true })).toBe('noCamera');
  });
  it.fails('permission: not read yet, asking, refused, refused for good (Settings), allowed', async () => {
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
  it.fails('only a phone with zero cameras is "missing" (any camera lets the camera app open)', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.photoCameraProblem(NO_CAMERA)).toMatch(/no camera/);
    expect(m.photoCameraProblem(EMULATOR)).toBeNull();
  });
  it.fails("our 'camera-missing' and the picker's own no-camera errors read as missing; a refusal does not", async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.isCameraMissing(new Error('camera-missing'))).toBe(true);
    expect(m.isCameraMissing(new Error('Camera not available on simulator'))).toBe(true);
    expect(m.isCameraMissing(new Error('No Activity found to handle Intent { act=android.media.action.IMAGE_CAPTURE }'))).toBe(true);
    expect(m.isCameraMissing(new Error('camera-denied'))).toBe(false);
    expect(m.isCameraMissing(new Error('User rejected permissions'))).toBe(false);
    expect(m.isCameraMissing(null)).toBe(false);
  });
  it.fails('the words say why and what to do', async () => {
    const m = await import('@/lib/cameraCheck');
    expect(m.CAMERA_MISSING_TEXT).toBe("This phone has no camera MettleUp can use. Choose a photo from the gallery instead.");
  });
});

describe('R-878: the words (member-words: plain, why, what to do)', () => {
  it.fails('scanner: why it cannot start, the way forward that works for both check-in and join, and a close button', async () => {
    const { SCAN_WORDS } = await import('@/shop/scanPoster');
    expect(SCAN_WORDS.noCamera).toBe("This phone's camera isn't working, so the scanner can't start. The front desk can check you in, or give you your gym's code to type.");
    expect((SCAN_WORDS as Record<string, string>).close).toBe('Close the scanner');
  });
  it.fails('welcome step: the same fact, and typing the code below', async () => {
    const { WELCOME_SCAN_WORDS } = await import('@/onboarding/welcomeGym');
    expect(WELCOME_SCAN_WORDS.noCamera).toBe("The camera isn't working on this phone, so type your gym's code below instead.");
  });
});

describe('R-878 family guard: every camera entry uses the check', () => {
  it.fails('the scanner panel decides with scannerView, logs a failed start, and offers a close', () => {
    const s = src('src/shop/PosterScanner.tsx');
    expect(s).toMatch(/scannerView\(/);
    expect(s).toMatch(/scannerCameraProblem\(/);
    expect(s).toMatch(/reportCaught\('gym\/scanner'/);
    expect(s).toMatch(/\[ForgeInfo\] gym scanner: no usable camera/);
    expect(s).toMatch(/onClose/);
  });
  it.fails('the /scan screen passes its close', () => {
    expect(src('src/shop/ScanPosterScreen.tsx')).toMatch(/onClose=\{close\}/);
  });
  it.fails('the native module answers cameraFacts', () => {
    expect(src('modules/forge-phone/android/src/main/java/com/forgeai/phone/ForgePhoneModule.kt')).toMatch(/Function\("cameraFacts"\)/);
    expect(src('src/tracker/phone/native.ts')).toMatch(/cameraFacts\?\(\)/);
  });
  it.fails('every photo service checks for a camera after the permission ask', () => {
    for (const f of ['profilePhoto', 'progressPhotos', 'workoutPhotos', 'exerciseMedia']) {
      const s = src(`src/tracker/services/${f}.ts`);
      const ask = s.indexOf('requestCameraPermissionsAsync');
      const check = s.indexOf('photoCameraProblem(');
      expect(check, f).toBeGreaterThan(ask);
      expect(ask, f).toBeGreaterThan(-1);
    }
  });
  it.fails('every photo screen says the no-camera line instead of "try again"', () => {
    for (const f of ['src/app/edit-profile.tsx', 'src/app/photos/index.tsx', 'src/app/measures/add.tsx', 'src/app/library/new.tsx', 'src/tracker/services/workoutPhotos.ts']) {
      expect(src(f), f).toMatch(/isCameraMissing\(/);
    }
  });
});
