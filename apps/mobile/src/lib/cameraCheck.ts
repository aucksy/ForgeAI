/**
 * R-878: is the phone's camera there, before anything tries to start it? (docs/designs/R-878.md)
 *
 * Device QA 47103454806 / 47103459392: opening the gym QR scanner closed the whole app. CameraX (inside
 * expo-camera's CameraView) checks at start that every camera the phone DECLARES really exists, and throws
 * "Device reporting less cameras than anticipated" on the main thread when one is missing; nothing can catch it
 * from JS. So the scanner reads the phone's real cameras first (forge-phone `cameraFacts`, Android only) and never
 * mounts the camera view when CameraX would throw. iPhone has no CameraX: expo-camera reports a missing camera
 * through onMountError, so iPhone gets no facts and keeps that path.
 *
 * The photo screens use the system camera app (another app: it cannot crash ours). There only a phone with NO
 * camera at all is "missing", and the picker's own no-camera errors read the same way.
 * Everything here is PURE except `readCameraFacts`.
 */
import { Platform } from 'react-native';

import { phoneNative } from '@/tracker/phone/native';

/** What Android says about its cameras: the features it declares and the cameras it really has. */
export interface CameraFacts {
  saysBack: boolean;
  saysFront: boolean;
  back: number;
  front: number;
  total: number;
  /** Why the camera list could not be read (the camera service failed), else null. */
  error: string | null;
}

/** The facts on Android; null on iPhone, on a build without the call, or when the call fails (unknown). PURE. */
export function cameraFactsFrom(os: string, native: { cameraFacts?: () => CameraFacts | null } | null | undefined): CameraFacts | null {
  if (os !== 'android' || !native || typeof native.cameraFacts !== 'function') return null;
  try {
    return native.cameraFacts() ?? null;
  } catch (e) {
    console.log('[ForgeInfo] camera facts could not be read', e instanceof Error ? e.message : String(e));
    return null;
  }
}

/** This phone's camera facts (see cameraFactsFrom). Never throws. */
export function readCameraFacts(): CameraFacts | null {
  try {
    return cameraFactsFrom(Platform.OS, phoneNative() as { cameraFacts?: () => CameraFacts | null } | null);
  } catch {
    return null; // quiet: unknown keeps today's behaviour
  }
}

/** Why the live scanner must not start the camera, or null when it may. PURE. */
export function scannerCameraProblem(f: CameraFacts | null): string | null {
  if (!f) return null;
  if (f.error) return `the camera list could not be read (${f.error})`;
  if (f.back < 1) return 'no back camera';
  if (f.saysFront && f.front < 1) return 'a front camera is declared but missing';
  return null;
}

/** Why a photo screen cannot open the camera app, or null when it may. PURE. */
export function photoCameraProblem(f: CameraFacts | null): string | null {
  if (!f || f.error) return null;
  return f.total < 1 ? 'no camera on this phone' : null;
}

/**
 * R-881 (carried R-878): an iPhone that is not a real device (the simulator) has no camera, and asking
 * expo-image-picker for one there closes the app inside UIKit ('Source type 1 not available'; iPhone trials
 * 47161235395 / 47185938595), where JS cannot catch it. Every real iPhone has a camera, so only a definite
 * "not a device" counts; unknown keeps the camera. PURE.
 */
export function iphoneCameraFacts(os: string, isDevice: boolean | null | undefined): CameraFacts | null {
  if (os !== 'ios' || isDevice !== false) return null;
  return { saysBack: false, saysFront: false, back: 0, front: 0, total: 0, error: null };
}

/** expo-device's answer, read lazily so tests and older builds never load the native module. Never throws. */
function iphoneIsDevice(): boolean | null {
  try {
    return (require('expo-device') as { isDevice?: boolean }).isDevice ?? null;
  } catch {
    return null; // quiet: unknown keeps the camera
  }
}

/** Why "Take a photo" must not open the camera, on either platform, or null when it may. Never throws. */
export function photoCameraMissing(): string | null {
  const facts = readCameraFacts() ?? (Platform.OS === 'ios' ? iphoneCameraFacts(Platform.OS, iphoneIsDevice()) : null);
  const problem = photoCameraProblem(facts);
  if (problem) console.log('[ForgeInfo] Take a photo: camera not opened:', problem);
  return problem;
}

export interface CameraPermissionLike {
  granted: boolean;
  canAskAgain: boolean;
  status: string;
}

export type ScannerView = 'wait' | 'noCamera' | 'asking' | 'refused' | 'settings' | 'live';

/** What the scanner panel shows. A camera that is not there, or did not start, beats every permission state. PURE. */
export function scannerView(s: { cameraProblem: string | null; permission: CameraPermissionLike | null | undefined; mountFailed: boolean }): ScannerView {
  if (s.cameraProblem || s.mountFailed) return 'noCamera';
  const p = s.permission;
  if (!p) return 'wait';
  if (p.granted) return 'live';
  if (!p.canAskAgain) return 'settings';
  return p.status === 'denied' ? 'refused' : 'asking';
}

/** Ask for the camera by itself? Never when there is no usable camera. PURE. */
export function shouldAskCamera(s: { cameraProblem: string | null; permission: CameraPermissionLike | null | undefined }): boolean {
  return !s.cameraProblem && !!s.permission && !s.permission.granted && s.permission.canAskAgain;
}

/** The photo screens' line when the phone has no camera. */
export const CAMERA_MISSING_TEXT = 'Your phone does not have a working camera to take a photo. Tap "Choose from gallery" to pick a photo from your phone instead.';

const MISSING = /camera[- ]missing|camera (?:is )?(?:not |un)available|no activity found|ERR_MISSING_ACTIVITY|no camera/i;

/** Is this failure "this phone has no camera"? Ours ('camera-missing') or the picker's own. PURE; never throws. */
export function isCameraMissing(e: unknown): boolean {
  if (e == null) return false;
  const text = typeof e === 'string' ? e : e instanceof Error ? e.message : typeof (e as { message?: unknown }).message === 'string' ? (e as { message: string }).message : '';
  return MISSING.test(text);
}

/**
 * Is this failure "this phone has no camera", for THIS pick? Only a camera pick can be: a gallery pick that fails
 * (Android's 'No Activity found', a file that would not copy) is a gallery failure, never "no camera" (R-878 G5
 * code review A: the gallery path showed the no-camera line). `from`: 'gallery', or the camera ('camera', 'photo',
 * 'video'). PURE; never throws.
 */
export function cameraMissingFor(from: string, e: unknown): boolean {
  return from !== 'gallery' && isCameraMissing(e);
}

/** The photo screens' line when the gallery pick failed (its own words, never the camera's). */
export const GALLERY_FAILED_TEXT = 'We could not open your phone gallery or add the photo you picked. Please try again.';
