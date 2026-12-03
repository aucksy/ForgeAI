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
export const CAMERA_MISSING_TEXT = 'This phone has no camera MettleUp can use. Choose a photo from the gallery instead.';

const MISSING = /camera[- ]missing|camera (?:is )?(?:not |un)available|no activity found|ERR_MISSING_ACTIVITY|no camera/i;

/** Is this failure "this phone has no camera"? Ours ('camera-missing') or the picker's own. PURE; never throws. */
export function isCameraMissing(e: unknown): boolean {
  if (e == null) return false;
  const text = typeof e === 'string' ? e : e instanceof Error ? e.message : typeof (e as { message?: unknown }).message === 'string' ? (e as { message: string }).message : '';
  return MISSING.test(text);
}

/** R-878 G5 tests-first stub: today's behaviour (any pick reads the error). Replaced by the fix commit. */
export function cameraMissingFor(_from: string, e: unknown): boolean {
  return isCameraMissing(e);
}
export const GALLERY_FAILED_TEXT = '';
