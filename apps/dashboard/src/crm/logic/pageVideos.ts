/**
 * F685: the Hindi help videos about the pages of this admin app. The Worker that serves the panel gives them at
 * /api/panel-videos (deploy/panel/panelVideos.js: one entry holds the link and every word about a video), so a new video
 * needs no change here. Asked when the panel opens, then at a page change when the last answer is an hour old: no timer, so a
 * panel that nobody uses asks nothing.
 * No answer, or an answer we cannot read, changes nothing: no button, no error, and no page waits for it.
 */
import { useEffect, useSyncExternalStore } from 'react';

import { canOpen } from '../auth/permissions';
import type { Role } from '../auth/signin';
import { cleanPath } from './newDots';
import { videoUrlOk } from './trainerVideos';

export const PAGE_VIDEOS_URL = '/api/panel-videos';
const CHECK_GAP_MS = 60 * 60_000;
const TIMEOUT_MS = 20_000;

export interface PageVideo {
  key: string;
  /** Where it has a button. The first one is its home in the list of all videos. */
  pages: readonly string[];
  /** Work that only the owner may do. */
  owner: boolean;
  /** The title, in Hindi letters in every panel language. */
  hindi: string;
  line: string;
  hinglish: string;
  secs: number;
  url: string;
}

const words = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** The videos of an answer that can be shown. null: this is not an answer. PURE. */
export function pageVideosFrom(raw: unknown): PageVideo[] | null {
  const list = (raw as { videos?: unknown } | null)?.videos;
  if (!Array.isArray(list)) return null;
  return list.flatMap((v: Partial<Record<keyof PageVideo, unknown>> | null) => {
    if (!v || !words(v.key) || !words(v.hindi) || !words(v.line) || !videoUrlOk(v.url)) return [];
    const pages = Array.isArray(v.pages) ? v.pages.filter((p): p is string => typeof p === 'string' && p.startsWith('/')) : [];
    if (pages.length === 0) return [];
    const secs = typeof v.secs === 'number' && Number.isFinite(v.secs) && v.secs > 0 ? Math.round(v.secs) : 0;
    return [{ key: v.key, pages, owner: v.owner === true, hindi: v.hindi, line: v.line, hinglish: words(v.hinglish) ? v.hinglish : v.line, secs, url: v.url }];
  });
}

/** Pages that stand under another page's address but are a page of their own. */
const OWN = ['/members/app', '/members/import', '/attendance/qr', '/messages/reminders', '/messages/offer'];
/** Under /members these open the list, not one member (CrmApp Screen). */
const MEMBER_LIST = new Set(['new', 'f', 'find']);
/** Under /settings these are tabs of the page Settings, not pages of their own (ui/screens/Settings.tsx). */
const SETTINGS_TABS = new Set(['app', 'data']);

/**
 * The page an address opens: the same screen has many (a tab, a filter, a search, an alert's link). `/money/dues` -> `/money`,
 * `/members/f/expired` -> `/members`, `/members/<id>` -> `/members/:id`, `/request/<id>` -> `/` (Today). PURE.
 */
export function pageKey(path: string): string {
  const p = cleanPath(path);
  const own = OWN.find((o) => p === o || p.startsWith(`${o}/`));
  if (own) return own;
  const [head, id] = p.slice(1).split('/');
  if (!head || head === 'request') return '/';
  if (head === 'members' && id && !MEMBER_LIST.has(id)) return '/members/:id';
  if (head === 'settings' && id && !SETTINGS_TABS.has(id)) return `/settings/${id}`;
  return `/${head}`;
}

/** The videos about this page that this person may see, in the order of the list. PURE. */
export function videosFor(path: string, role: Role, videos: readonly PageVideo[]): PageVideo[] {
  if (!canOpen(role, cleanPath(path))) return [];
  const here = pageKey(path);
  return videos.filter((v) => v.pages.includes(here) && (!v.owner || role === 'owner'));
}

/** The name of a page, as the menu says it, for the list of all videos. One that is not here stands under "More". */
const PAGE_NAMES: Readonly<Record<string, string>> = {
  '/': 'Today',
  '/members': 'Members',
  '/members/:id': 'One member’s page',
  '/members/import': 'Members',
  '/attendance': 'Visits',
  '/money': 'Money',
  '/enquiries': 'Enquiries',
  '/member-messages': 'Member messages',
  '/settings/invite': 'Invite members',
  '/plans': 'Plans',
  '/shop': 'Shop',
  '/expenses': 'Expenses',
  '/growth': 'Your growth',
  '/trainers': 'Trainers',
  '/workouts': 'Workout plans',
  '/diet': 'Diet plans',
  '/trainer': 'Training progress',
  '/challenges': 'Challenges',
  '/messages': 'Messages & offers',
  '/messages/reminders': 'Automatic reminders',
  '/messages/offer': 'Workout offer',
  '/setup': 'Set up your gym',
  '/settings/timings': 'Gym timings',
  '/settings/branding': 'Branding',
  '/settings/people': 'Staff & sign-in',
  '/settings/mettleup': 'Pay MettleUp',
  '/settings': 'Settings',
  '/assistant': 'AI Assistant',
  '/feedback': 'Help and feedback',
};
export const PAGE_VIDEO_GROUPS: readonly string[] = [...new Set(Object.values(PAGE_NAMES)), 'More'];

export interface PageVideoGroup {
  /** The page's name in English; t() says it in the panel's language. */
  name: string;
  videos: PageVideo[];
}

/** Every video this person may see, each one once under the name of its first page, in the order of the list. PURE. */
export function allVideosFor(role: Role, videos: readonly PageVideo[]): PageVideoGroup[] {
  const groups = new Map<string, PageVideo[]>();
  for (const v of videos) {
    const home = v.pages[0] ?? '';
    if ((v.owner && role !== 'owner') || !canOpen(role, home)) continue;
    const name = PAGE_NAMES[home] ?? 'More';
    groups.set(name, [...(groups.get(name) ?? []), v]);
  }
  return [...groups].map(([name, list]) => ({ name, videos: list }));
}

/** 153 -> "2:33". PURE. */
export function lengthWords(secs: number): string {
  return secs > 0 ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}` : '';
}

const NONE: readonly PageVideo[] = [];
let known: readonly PageVideo[] = NONE;
let answeredAt: number | null = null;
let asking: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Ask the Worker. Never throws. Nothing waits for it, so a slow line gets its time. */
export function checkPageVideos(fetchImpl: typeof fetch = fetch): Promise<void> {
  asking ??= (async () => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    try {
      const r = await fetchImpl(PAGE_VIDEOS_URL, { cache: 'no-store', signal: stop.signal });
      const next = r.ok ? pageVideosFrom(await r.json()) : null;
      if (next === null) throw new Error(`answer ${r.status}`);
      answeredAt = Date.now();
      if (JSON.stringify(next) !== JSON.stringify(known)) {
        known = next;
        for (const f of listeners) f();
      }
    } catch (e) {
      console.info('[help] the page videos were not loaded; what was known stays', e instanceof Error ? e.message : e);
    } finally {
      clearTimeout(timer);
      asking = null;
    }
  })();
  return asking;
}

/** Asks when nothing is known yet, or when the last answer is an hour old. */
function look(): void {
  if (answeredAt === null || Date.now() - answeredAt >= CHECK_GAP_MS) void checkPageVideos();
}

function subscribe(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** Every video known now. It looks at each page change and when the internet is back. `on` false (the demo gym): none, never asked. */
export function usePageVideos(on: boolean, path: string): readonly PageVideo[] {
  useEffect(() => {
    if (!on) return;
    look();
    window.addEventListener('online', look);
    return () => window.removeEventListener('online', look);
  }, [on, path]);
  return useSyncExternalStore(subscribe, () => (on ? known : NONE), () => NONE);
}
