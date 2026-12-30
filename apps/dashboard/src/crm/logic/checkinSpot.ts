/**
 * F221, check-in by location (openspec checkin-by-location, D12 and "Words, Panel card"): the owner saves the gym's one
 * spot, and a member who works out there and saves the workout is checked in automatically. This file holds the rules and the words of the
 * card in Settings (ui/CheckinSpotCard.tsx). The calls are in shop/checkinSpotApi.ts. PURE: no position is ever logged.
 */

import type { Visit } from '../types';
import { addDays, type DateISO } from './dates';

/** A spot from this device may be this many metres wrong, and no more: a desk computer often knows only the area. */
export const SPOT_MAX_ERROR_M = 50;

/** The box around India that the gym's server takes. */
const INDIA = { latMin: 6, latMax: 38, lngMin: 68, lngMax: 98 } as const;

export const CHECKIN_SPOT_WORDS = {
  title: 'Check-in by location',
  /** The reason (F664): also the hint of the step in "Set up your gym". */
  why: 'When a member works out at your gym and saves the workout in the MettleUp app, MettleUp marks their attendance. They allow location once.',
  /** Aakash, 27 Dec 2026 (question 34): with this on, the app has no check-in button; the owner reads it before the tap. */
  noButton: 'The newest member app then has no check-in button. Members can still scan your QR poster or check in at the desk.',
  needsApp: 'Members need the newest MettleUp app.',
  how: 'How it works',
  /** Under "How it works". */
  inTheApp:
    'When this is on, the Gym tab of the newest member app has no check-in button. If a member does not allow location, or the app cannot find them at your gym, the app offers to scan the QR poster after the workout. A member who does not save a workout can scan the QR poster with the phone’s camera, or check in at the front desk.',
  always:
    'Members need the newest MettleUp app. A new or changed spot reaches their phones within 12 hours. These visits also count for a workout offer, and you see how many came by location.',
  here: 'Use this spot',
  finding: 'Finding this spot…',
  paste: 'Paste it from Google Maps',
  underHere: 'Stand inside your gym with your phone, then tap “Use this spot”.',
  pasteLabel: 'Spot from Google Maps',
  pasteHint: 'In Google Maps, hold your finger on your gym. Copy the two numbers and paste them here.',
  next: 'Next',
  ask: 'Is this {gym}?',
  askDo: 'Open the map. If the pin is on your gym, tap “Yes, save”.',
  map: 'See the spot on Google Maps',
  yes: 'Yes, save',
  back: 'No, go back',
  set: 'Members check in by location at {gym}. Saved on {day}. Visits by location in 7 days: {n}.',
  again: 'Set the spot again',
  turnOff: 'Turn off',
  off: 'Check-in by location is off. Your spot is saved.',
  turnOn: 'Turn on',
  branches: 'Check-in by location is for gyms with one branch for now. Members of your branches use the QR poster or the desk.',
  offAsk: 'Turn off check-in by location?',
  offAskBody: 'Members then check in at the desk or with the QR poster.',
  keepOn: 'Keep it on',
  notExact: 'This device cannot find the exact spot. Open this page on your phone, inside your gym, and tap again. Or paste the spot from Google Maps.',
  blocked:
    'Your browser does not share its location with this page. Allow location for this page, then tap again. Or paste the spot from Google Maps.',
  bad: 'We cannot read a spot in this text. Paste two numbers, for example 19.0760, 72.8777.',
  link: 'Please paste the two numbers, not a link. In Google Maps, hold your finger on your gym to see them.',
  outside: 'This spot is not in India. Please copy the two numbers again.',
  failed: 'Could not save. Check your internet, then tap again.',
  notLoaded: 'We could not load this. Check your internet.',
  tryAgain: 'Try again',
  /** Only on the page of the step in "Set up your gym" (ui/screens/LocationStep.tsx). */
  notHere: 'Not at your gym now? Leave this step open and do it there.',
  skip: 'Skip this step',
  skipped: 'You skipped this step. You can turn it on here at any time.',
  toList: 'Back to “Set up your gym”',
} as const;

/** What the gym's server answers: the saved spot (or none), and whether the gym has more than one branch. */
export interface CheckinSpotAnswer {
  spot: { lat: number; lng: number; on: boolean; savedAt: number | null } | null;
  branches: boolean;
}

/** The server's answer, read with care. Throws when it is not an answer at all. PURE. */
export function checkinSpotFrom(raw: unknown): CheckinSpotAnswer {
  if (!raw || typeof raw !== 'object') throw new Error('check-in spot: the answer could not be read');
  const o = raw as { spot?: unknown; branches?: unknown };
  const s = o.spot && typeof o.spot === 'object' ? (o.spot as { lat?: unknown; lng?: unknown; on?: unknown; savedAt?: unknown }) : null;
  const branches = o.branches === true;
  if (!s) return { spot: null, branches };
  if (typeof s.lat !== 'number' || typeof s.lng !== 'number') throw new Error('check-in spot: the answer could not be read');
  const at = typeof s.savedAt === 'number' ? s.savedAt : typeof s.savedAt === 'string' ? Date.parse(s.savedAt) : NaN;
  return { spot: { lat: s.lat, lng: s.lng, on: s.on === true, savedAt: Number.isFinite(at) ? at : null }, branches };
}

/** Is this inside the box around India? PURE. */
export function spotInIndia(lat: number, lng: number): boolean {
  return lat >= INDIA.latMin && lat <= INDIA.latMax && lng >= INDIA.lngMin && lng <= INDIA.lngMax;
}

export type PastedSpot = { ok: true; lat: number; lng: number } | { ok: false; problem: 'bad' | 'link' | 'outside' };

const LINK = /https?:|www\.|goo\.gl|google\.[a-z]/i;
const NUMBER = '[-+]?\\d{1,3}(?:\\.\\d+)?';
const TWO_NUMBERS = new RegExp(`^(${NUMBER})(?:\\s*,\\s*|\\s+)(${NUMBER})$`);

/** Two numbers with a comma or a space between them, in or out of round brackets. PURE. */
export function readPastedSpot(text: string): PastedSpot {
  if (LINK.test(text)) return { ok: false, problem: 'link' };
  const trimmed = text.trim();
  const inside = /^\((.*)\)$/s.exec(trimmed);
  const m = TWO_NUMBERS.exec((inside ? inside[1]! : trimmed).trim());
  if (!m) return { ok: false, problem: 'bad' };
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return spotInIndia(lat, lng) ? { ok: true, lat, lng } : { ok: false, problem: 'outside' };
}

/** 'notExact' when the device's own error is over 50 m, or not known. PURE. */
export function spotProblem(accuracyM: number | null | undefined): 'notExact' | null {
  return typeof accuracyM === 'number' && Number.isFinite(accuracyM) && accuracyM >= 0 && accuracyM <= SPOT_MAX_ERROR_M ? null : 'notExact';
}

/**
 * The words when the browser gave no location. `code` is the browser's own error code; null = a browser that cannot give
 * a location at all. Only a "no" (1) is about permission; 2 (not available) and 3 (too slow) are about the device. PURE.
 */
export function locationErrorWords(code: number | null): string {
  return code === null || code === 1 ? CHECKIN_SPOT_WORDS.blocked : CHECKIN_SPOT_WORDS.notExact;
}

export type SpotRefusal = 'BRANCHES' | 'NOT_EXACT' | 'BAD_SPOT' | 'SUSPENDED';

/** The server's clear "no" in an error's text; null = any other failure, where the change may still have been saved. PURE. */
export function spotRefusal(text: string): SpotRefusal | null {
  return (['BRANCHES', 'NOT_EXACT', 'BAD_SPOT', 'SUSPENDED'] as const).find((code) => new RegExp(`\\b${code}\\b`).test(text)) ?? null;
}

/** What the owner asked for: this spot (a save also switches it on), or on / off. */
export type SpotChange = { lat: number; lng: number } | { on: boolean };

/** Two numbers of a spot this close are the same spot. */
const SAME_SPOT = 0.000001;

/** Does the server already have what the owner asked for? The answer to a change can get lost on the way back. PURE. */
export function spotChangeDone(now: CheckinSpotAnswer, asked: SpotChange): boolean {
  const s = now.spot;
  if (!s) return false;
  if ('on' in asked) return s.on === asked.on;
  return s.on && Math.abs(s.lat - asked.lat) <= SAME_SPOT && Math.abs(s.lng - asked.lng) <= SAME_SPOT;
}

/**
 * Is check-in by location in use at this gym? Only then do the words of the workout offer name it: the spot is on (the
 * owner's screen knows this), a visit came by location, or a counted day of an offer is by location only. PURE.
 */
export function locationInUse(o: { spotOn: boolean; visits: readonly Pick<Visit, 'how'>[]; offerMembers: readonly { byLocation: number }[] }): boolean {
  return o.spotOn || o.visits.some((v) => v.how === 'near') || o.offerMembers.some((m) => m.byLocation > 0);
}

/** The spot on Google Maps, for the owner to look at before saving. PURE. */
export function spotMapUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

/**
 * D4: the desk (or a scan that the desk confirmed) takes over a visit by location. It stays one visit with its own id and
 * its first time; only the way it was made changes. Any other visit comes back as it is. PURE.
 */
export function takeOverNear(visit: Visit, source: Visit['source']): Visit {
  if (visit.how !== 'near') return visit;
  const { how: _near, ...rest } = visit;
  return { ...rest, source };
}

/** Visits by location today and in the 6 days before it, so a wrong spot shows as 0. PURE. */
export function nearVisitsIn7Days(visits: readonly Pick<Visit, 'how' | 'visitedOn'>[], today: DateISO): number {
  const first = addDays(today, -6);
  return visits.filter((v) => v.how === 'near' && v.visitedOn >= first && v.visitedOn <= today).length;
}
