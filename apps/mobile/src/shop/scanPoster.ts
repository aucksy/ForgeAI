/**
 * "Scan the poster" / "Check in" on the Gym tab and in Settings → Join your gym. The gym's poster at
 * the desk carries a QR code with its check-in link (https://<gym-link host>/c/CODE); an invite QR
 * carries /j/CODE. Both open the matching screen (CheckInScreen, or join that gym).
 *
 * R-228 (owner, 30 Oct 2026: "It launches the phone camera and takes a picture"): the button used to
 * send Android's photo-camera action and hope the camera app read QR codes. Many do not in photo
 * mode, so members only took a picture. MettleUp now has its own scanner (ScanPosterScreen, expo-camera,
 * QR only, live camera only: R-152, never a saved photo). This file is the PURE half.
 */
import { checkInCodeFromUrl } from './checkIn';
import { inviteCodeFromUrl } from './pendingInvite';

/** Where a scanned QR goes: the check-in screen, the join screen, or null when it is not a gym's. PURE. */
export function posterRoute(data: string | null | undefined): `/c/${string}` | `/j/${string}` | null {
  const checkIn = checkInCodeFromUrl(data);
  if (checkIn) return `/c/${checkIn}`;
  const invite = inviteCodeFromUrl(data);
  if (invite) return `/j/${invite}`;
  return null;
}

/** The line under the button: what happens when it is tapped. */
export const SCAN_POSTER_LINE = "Point your camera at the QR code on the poster at your gym's desk.";

/** The words on the scanner screen (member-words skill, R-98). */
export const SCAN_WORDS = {
  title: 'Scan the gym poster',
  aim: "Point your camera at the QR code on the poster at your gym's desk.",
  notOurs: "Wrong QR code. Scan the MettleUp poster at your gym's desk.",
  asking: 'MettleUp needs your camera to scan the poster and check you in.',
  allow: 'Allow camera',
  camOff: 'Camera is off for MettleUp. Turn it on in Settings, or check in at the desk.',
  openSettings: 'Open Settings',
  // R-878: the camera is not there or did not start. Check-in is camera only (R-152), so the desk is the way.
  noCamera: 'Your phone camera is not working, so the scanner cannot start. Ask the front desk to check you in instead.',
  // R-878 G5: no gym yet, so the scanner was opened to join: the code works without a camera.
  noCameraJoin: 'Your phone camera is not working, so the scanner cannot start. Tap "Type a gym code" to enter your gym\'s join code instead. The front desk can give you this code.',
  typeCode: 'Type a gym code',
  close: 'Close the scanner',
} as const;

/**
 * R-878 G5 (feel review, Device QA 47131602699 rel-r878-d1 / b1): what the scanner says when the camera cannot
 * start. A member already in a gym opened it to CHECK IN: check-in is camera only (R-152), so the front desk is the
 * way and nothing about joining. A member with no gym opened it to JOIN: the code works instead, and the card
 * offers "Type a gym code". PURE.
 */
export function scannerNoCamera(inGym: boolean): { line: string; typeCode: boolean } {
  return inGym ? { line: SCAN_WORDS.noCamera, typeCode: false } : { line: SCAN_WORDS.noCameraJoin, typeCode: true };
}

/**
 * "Type a gym code" on the scanner's no-camera card, and on Find my gym, opens the Gym tab with the code box open
 * (its Join your gym card). One ask, taken once. join-one-journey B1: a member who has a gym has no such card, so her
 * ask is not kept: it would open the box much later, after she left that gym.
 */
let codeBoxAsked = false;
export function askForCodeBox(inGym = false): void {
  if (!inGym) codeBoxAsked = true;
}
/** join-one-journey B1: is the code box asked for? The ask stays for the box (the Gym tab door looks here first). */
export function peekCodeBoxAsk(): boolean {
  return codeBoxAsked;
}
export function takeCodeBoxAsk(): boolean {
  const asked = codeBoxAsked;
  codeBoxAsked = false;
  return asked;
}
