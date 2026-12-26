/**
 * The words for a gym whose space on MettleUp is full (the server's GYM_FULL), and for a gym that has added its pictures
 * of the day (PICTURES_TODAY). One place, because the records, the shop, diet plans, photos and the web page all say them.
 *
 * GYM_FULL and PICTURES_TODAY can stand beside an older code ("GYM_FULL TOO_MANY PLAN_BASIC"), so that a panel page that
 * is still open from before knows what to do. Look for these two FIRST, before any other code.
 */
import { t, translate } from '../lang/lang';
import { readCloudGym } from './cloudGym';

export const GYM_FULL_WORDS =
  'This was not saved, because your gym’s space on MettleUp is full. Everything saved before is safe. Write to contact@mettleup.fit and we will add space.'; // member-words

/** A gym made with "Start demo". */
export const GYM_FULL_DEMO_WORDS =
  'This was not saved, because your gym’s space on MettleUp is full. Everything saved before is safe. To go on, open Settings and follow “This is the demo gym”.'; // member-words

export const PICTURES_TODAY_WORDS =
  'No more pictures can be added today. Everything else still saves. Try again after 24 hours, or write to contact@mettleup.fit.'; // member-words

/** Why a thing done with no internet waits on this device; also the bar's line for one (English, as the bar's other lines). */
export const GYM_FULL_WAITS_WORDS =
  '1 thing is not sent yet, because your gym’s space on MettleUp is full. It is kept on this device and goes by itself when there is space. Do not clear this browser. Write to contact@mettleup.fit and we will add space.'; // member-words

/** New money for a member whose earlier payment waits on this device for space. */
export const PAYMENT_WAITS_WORDS =
  'An earlier payment of this member is kept on this device and goes by itself when there is space. Do not take it again. Write to contact@mettleup.fit and we will add space.'; // member-words

/** The gym has as many member photos as it can have for now (the server's PHOTOS_FULL). */
export const PHOTOS_FULL_WORDS =
  'No more member photos can be added yet. Everything else still saves. Write to contact@mettleup.fit and we will add space.'; // member-words

/** "Put gym online" that stopped because the space is full: said after the sentence with the reason. */
export const GO_ONLINE_FULL_WORDS = 'Nothing in this browser was lost. After we add space, tap “Finish going online”.'; // member-words

/** The bar's one line for everything that waits for space. PURE. */
export function gymFullWaitsWords(n: number): string {
  if (n === 1) return GYM_FULL_WAITS_WORDS;
  return `${n} things are not sent yet, because your gym’s space on MettleUp is full. They are kept on this device and go by themselves when there is space. Do not clear this browser. Write to contact@mettleup.fit and we will add space.`; // member-words
}

/** The server says that the gym's space is full. PURE. */
export function isGymFull(text: string): boolean {
  return /\bGYM_FULL\b/.test(text);
}

/** The server says that this gym has added its pictures of the day. PURE. */
export function isPicturesToday(text: string): boolean {
  return /\bPICTURES_TODAY\b/.test(text);
}

/** The server says that the gym cannot have more member photos for now. PURE. */
export function isPhotosFull(text: string): boolean {
  return /\bPHOTOS_FULL\b/.test(text);
}

/** What to say on this device. */
export function gymFullWords(): string {
  return t(readCloudGym()?.demo === true ? GYM_FULL_DEMO_WORDS : GYM_FULL_WORDS);
}

/** A failure that is already in words is the sentence above (either gym, either language). */
export function saysGymFull(words: string | null | undefined): boolean {
  return !!words && [GYM_FULL_WORDS, GYM_FULL_DEMO_WORDS].some((w) => words === w || words === translate('hinglish', w));
}

export function picturesTodayWords(): string {
  return t(PICTURES_TODAY_WORDS);
}

export function paymentWaitsWords(): string {
  return t(PAYMENT_WAITS_WORDS);
}

export function photosFullWords(): string {
  return t(PHOTOS_FULL_WORDS);
}
