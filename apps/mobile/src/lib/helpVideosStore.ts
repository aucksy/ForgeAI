/**
 * R-1334: the links of the two Hindi help videos: asked, checked and kept on the phone (one `meta` row, so they show
 * offline too). Nothing about the member goes with the ask, and no page waits for it.
 *
 * NO LATE JUMP: an answer changes this store, never a place that is on the screen. A place takes the links when its page
 * gets the focus and keeps them until the next focus. The one exception is the first page (SignFirst, openFirstPage): it
 * is seen one time only, so its row may appear while she looks; its place is kept from the start, so nothing moves.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';
import { isComeBack } from '@/shop/comeBack';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

import { HELP_VIDEOS_URL, NO_VIDEOS, readHelpVideos, type FirstPage, type HelpVideoLinks } from './helpVideos';
import { hasHelpVideosStandIn, qaHelpVideosFromUrl } from './helpVideosStandIn';

export const HELP_VIDEOS_KEY = 'help_videos';
/** No ask for this long after a good answer (of this run). */
const GOOD_FOR_MS = 60 * 60 * 1000;
/** The next ask after a failed one waits this long. */
const FAILED_WAIT_MS = 30 * 1000;
/** The ask, and the reading of its body, stop after this. */
const STOP_MS = 5000;

export const useHelpVideos = create<{ links: HelpVideoLinks }>(() => ({ links: NO_VIDEOS }));

type From = 'welcome' | 'place';
/** A place whose page has the focus. `ask` runs when the app comes back to the front. */
interface Place {
  from: From;
  ask: () => Promise<void>;
}

const places = new Set<Place>();
let loading: Promise<void> | null = null;
let loaded = false;
/** What the phone has kept; null = nothing good was ever kept. */
let kept: HelpVideoLinks | null = null;
let asking: Promise<void> | null = null;
let goodAt: number | null = null;
let failedAt: number | null = null;
let watching = false;

/** Read the phone's own copy, once in each app run. Never throws. */
export function loadHelpVideos(): Promise<void> {
  loading ??= (async () => {
    try {
      const text = await getMeta(HELP_VIDEOS_KEY);
      kept = text ? readHelpVideos(JSON.parse(text)) : null;
    } catch (e) {
      console.warn('[ForgeErr] help videos: the kept links could not be read', e instanceof Error ? e.name : 'unknown');
      kept = null;
    }
    loaded = true;
    if (kept) useHelpVideos.setState({ links: kept });
  })();
  return loading;
}

/** Take an answer: false = it is broken and nothing changes. A link that is not YouTube counts as no link. */
export async function takeHelpVideos(raw: unknown): Promise<boolean> {
  await loadHelpVideos();
  const links = readHelpVideos(raw);
  if (!links) return false;
  const sent = raw as HelpVideoLinks;
  if ((sent.join && !links.join) || (sent.workout && !links.workout)) console.warn('[ForgeErr] help videos: a link that is not YouTube was dropped');
  kept = links;
  useHelpVideos.setState({ links });
  try {
    await enqueueWrite(() => setMeta(HELP_VIDEOS_KEY, JSON.stringify(links)));
  } catch (e) {
    console.warn('[ForgeErr] help videos: the links could not be saved', e instanceof Error ? e.name : 'unknown');
  }
  return true;
}

const within = (at: number | null, ms: number): boolean => at !== null && Date.now() >= at && Date.now() - at < ms;
const tooSoon = (): boolean => within(goodAt, GOOD_FOR_MS) || within(failedAt, FAILED_WAIT_MS);

async function askOnce(): Promise<void> {
  const noGood = (why: string | number): void => {
    failedAt = Date.now();
    console.warn('[ForgeErr] help videos: no good answer', why);
  };
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), STOP_MS);
  try {
    const r = await fetch(HELP_VIDEOS_URL, { credentials: 'omit', headers: { Accept: 'application/json' }, signal: stop.signal });
    if (!r.ok) return noGood(r.status);
    const raw: unknown = await r.json();
    if (!(await takeHelpVideos(raw))) return noGood('a value is missing');
    goodAt = Date.now();
  } catch (e) {
    if (e instanceof SyntaxError) return noGood('not JSON');
    failedAt = Date.now();
    console.log('[videos] not answered; the kept links stay');
  } finally {
    clearTimeout(timer);
  }
}

/** The one listener: the app came back to the front, so each place in focus may ask again. */
function watchFront(): void {
  if (watching) return;
  watching = true;
  let prev: string = AppState.currentState;
  AppState.addEventListener('change', (next) => {
    // iOS can pass "inactive" on the way back from the background; only a real come-back counts, not the shade.
    const back = isComeBack(prev, next);
    if (next !== 'inactive' || prev !== 'background') prev = next;
    if (back) for (const p of places) void p.ask();
  });
}

/** Ask for the links when it is time (design D1, "When it asks"). Never throws; the member never sees a fault. */
export async function askHelpVideos(from: From): Promise<void> {
  await loadHelpVideos();
  if (hasHelpVideosStandIn()) return;
  watchFront();
  if (asking) return asking;
  if (tooSoon()) return;
  if (from === 'place') {
    try {
      await useActiveWorkout.getState().hydrate();
    } catch (e) {
      console.warn('[ForgeErr] help videos: the open workout could not be read', e);
      return;
    }
    if (useActiveWorkout.getState().active) return;
    if (![...places].some((p) => p.from === 'place')) return;
    // Another place can have asked while this one waited.
    if (asking) return asking;
    if (tooSoon()) return;
  }
  asking = askOnce().finally(() => {
    asking = null;
  });
  return asking;
}

/** A place got the focus: it takes the kept links, then asks. What this returns runs when the focus goes. */
export function openHelpVideoPlace(from: From, take: (links: HelpVideoLinks) => void): () => void {
  let live = true;
  const place: Place = { from, ask: () => askHelpVideos(from) };
  places.add(place);
  void loadHelpVideos().then(() => {
    if (!live) return;
    take(useHelpVideos.getState().links);
    void place.ask();
  });
  return () => {
    live = false;
    places.delete(place);
  };
}

/** The links for a place on a page of the app: taken at each focus, kept until the next one. */
export function useHelpVideoLinks(): HelpVideoLinks {
  const [links, setLinks] = useState<HelpVideoLinks>(() => useHelpVideos.getState().links);
  useFocusEffect(useCallback(() => openHelpVideoPlace('place', setLinks), []));
  return links;
}

/** The same inside the welcome, which has no pages with a focus: being drawn is its focus. */
export function useHelpVideoLinksWelcome(): HelpVideoLinks {
  const [links, setLinks] = useState<HelpVideoLinks>(() => useHelpVideos.getState().links);
  useEffect(() => openHelpVideoPlace('welcome', setLinks), []);
  return links;
}

/** The first page as it is drawn now: `welcome` = the app is at its welcome, the only time this page asks. */
export function firstPageNow(welcome: boolean): FirstPage {
  const standIn = hasHelpVideosStandIn();
  const asks = welcome && !standIn && kept === null && (asking !== null || !tooSoon());
  return { standIn, saved: loaded ? kept : 'reading', ask: asks ? 'running' : 'none', link: '' };
}

/** The first page opened: the kept copy, then (none kept) the ask, and its answer in the kept place. */
export function openFirstPage(welcome: boolean, set: (p: FirstPage) => void): () => void {
  let live = true;
  let start: FirstPage | null = null;
  const ask = async (): Promise<void> => {
    if (!welcome) return;
    await askHelpVideos('welcome');
    if (live && start?.ask === 'running') set({ ...start, ask: 'ended', link: useHelpVideos.getState().links.join });
  };
  const place: Place = { from: 'welcome', ask };
  places.add(place);
  void loadHelpVideos().then(() => {
    if (!live) return;
    start = firstPageNow(welcome);
    set(start);
    void ask();
  });
  return () => {
    live = false;
    places.delete(place);
  };
}

export function useFirstPage(welcome: boolean): FirstPage {
  const [page, setPage] = useState<FirstPage>(() => firstPageNow(welcome));
  useEffect(() => openFirstPage(welcome, setPage), [welcome]);
  return page;
}

/** QA builds only: mettleup://qa-videos on the welcome, where the root layout reads the link. True when it was one. */
export function applyQaVideosLink(url: string | null | undefined): boolean {
  const links = hasHelpVideosStandIn() ? qaHelpVideosFromUrl(url) : null;
  if (!links) return false;
  void takeHelpVideos(links);
  return true;
}

/** For tests: a new run of the app. */
export function resetHelpVideosForTests(): void {
  places.clear();
  loading = asking = null;
  loaded = watching = false;
  kept = null;
  goodAt = failedAt = null;
  useHelpVideos.setState({ links: NO_VIDEOS });
}
