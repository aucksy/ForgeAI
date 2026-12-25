/**
 * F221, check-in by location (openspec checkin-by-location, D12 and "Words, Panel card"): the owner saves the gym's one
 * spot, and a member who works out there and saves the workout is checked in by itself. This file holds the rules and the words of the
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
  noSpot:
    'Set the spot of {gym} once. After that, a member who works out at your gym and saves the workout in MettleUp is checked in by itself. Members can always use the QR poster too.',
  always:
    'Members need the newest MettleUp app. These visits also count for a workout offer, and you see how many came by location.',
  here: 'Use this spot',
  finding: 'Finding this spot…',
  paste: 'Paste it from Google Maps',
  underHere: 'Stand inside your gym with your phone, then tap.',
  pasteLabel: 'Spot from Google Maps',
  pasteHint: 'In Google Maps, hold your finger on your gym. Copy the two numbers and paste them here.',
  next: 'Next',
  ask: 'Is this {gym}?',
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
  notExact: 'This device cannot find the exact spot. Open this page on your phone, inside your gym, and tap again.',
  blocked:
    'Your browser does not share its location with this page. Allow location for this page, then tap again. Or paste the spot from Google Maps.',
  bad: 'We cannot read a spot in this text. Paste two numbers, for example 19.0760, 72.8777.',
  link: 'Please paste the two numbers, not a link. In Google Maps, hold your finger on your gym to see them.',
  outside: 'This spot is not in India. Please copy the two numbers again.',
  failed: 'Could not save. Check your internet, then tap again.',
  notLoaded: 'We could not load this. Check your internet.',
  tryAgain: 'Try again',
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
