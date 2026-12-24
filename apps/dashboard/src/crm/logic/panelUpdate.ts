/**
 * R-1202 (openspec desk-small-truths, D1): a tab that stands open while we put a new version of the panel live keeps the
 * old one for days. This asks our own site, at most once an hour and only while the tab is in view, which script its page
 * names now. Another name whose file is really there is an update: ui/UpdateLine.tsx says so. Nothing loads by itself.
 */
import { useSyncExternalStore } from 'react';

import { startVisiblePoll } from './visiblePoll';

export const UPDATE_WORDS = {
  line: 'MettleUp was updated. Save what you are doing, then reload this page.',
  reload: 'Reload',
  ask: 'Something on this page is not saved. Reload now? It will be lost.',
  failed: 'The page could not be reloaded. Check the internet and try again.',
  fileNotMade: 'The file was not made, because a part of this page did not load. Check the internet, reload this page, then try again.',
  fileNotRead: 'This is not about your file. A part of this page did not load. Check the internet, reload this page, then pick the file again.',
} as const;

/** Between two questions to our site, counted from the last real answer (or from the moment the page opened). */
export const CHECK_GAP_MS = 60 * 60_000;
/** How often a tab in view looks if the hour is over. A look inside the hour asks nothing. */
export const LOOK_MS = 15 * 60_000;

/** Our site has this long for each answer; after it the answer is 'unknown', so the button never waits for ever. */
export const ANSWER_MS = 10_000;

export type UpdateAnswer = 'newer' | 'same' | 'unknown';

const ASSET = /^\/assets\/[^"'?#\s]+\.js$/;

/** The address of the first script of our build that a page names, or null (a Wi-Fi sign-in page, an error page). PURE. */
export function scriptOf(html: string): string | null {
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
    const src = /\ssrc="([^"]+)"/i.exec(tag)?.[1] ?? '';
    if (/\stype="module"/i.test(tag) && ASSET.test(src)) return src;
  }
  return null;
}

/** The script this page itself runs; null on a dev server. */
export function ownScript(doc: Pick<Document, 'querySelector'> = document): string | null {
  return doc.querySelector('script[type="module"][src^="/assets/"]')?.getAttribute('src') ?? null;
}

let answer: 'newer' | 'same' | null = null;
let answeredAt = Date.now();
let asking: Promise<UpdateAnswer> | null = null;
const listeners = new Set<() => void>();

/** One question to our site, with its time limit (AbortController: older browsers have no AbortSignal.timeout). */
async function askSite<T>(url: string, init: RequestInit, read: (res: Response) => Promise<T>): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ANSWER_MS);
  try {
    return await read(await fetch(url, { ...init, cache: 'no-store', signal: stop.signal }));
  } finally {
    clearTimeout(timer);
  }
}

const typeOf = (res: Response) => res.headers.get('Content-Type') ?? '';

async function ask(own: string): Promise<UpdateAnswer> {
  try {
    const now = await askSite('/', {}, async (res) => (res.ok && /text\/html/i.test(typeOf(res)) ? scriptOf(await res.text()) : null));
    if (now === null) return 'unknown';
    if (now !== own) {
      // While a deploy is half out, the page can name a script that is not there yet (our site then answers with a page).
      const there = await askSite(now, { method: 'HEAD' }, async (res) => res.ok && /javascript/i.test(typeOf(res)));
      if (!there) return 'unknown';
    }
    answer = now === own ? 'same' : 'newer';
    answeredAt = Date.now();
    for (const l of [...listeners]) l();
    return answer;
  } catch (e) {
    console.info('[update] our site did not answer; the next look asks again', e);
    return 'unknown';
  }
}

/** Is another version live? `force`: ask now (a tap on "Reload", a part that did not load). Two calls share one question. */
export async function checkForUpdate(force = false): Promise<UpdateAnswer> {
  const own = ownScript();
  if (own === null) return 'unknown';
  if (!force && Date.now() - answeredAt < CHECK_GAP_MS) return answer ?? 'unknown';
  asking ??= ask(own).finally(() => {
    asking = null;
  });
  return asking;
}

/** True while the last real answer says that another version is live. */
export function useUpdateWaits(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => answer === 'newer',
    () => false,
  );
}

/** Looks while the tab is in view; returns the stop. */
export function startUpdateCheck(): () => void {
  return startVisiblePoll(async () => {
    await checkForUpdate();
  }, LOOK_MS);
}

export function resetUpdateForTests(): void {
  answer = null;
  answeredAt = Date.now();
  asking = null;
}

/** A part of the panel that loads only when it is needed did not come: never the fault of the gym's file. */
export class PartNotLoadedError extends Error {
  constructor(cause: unknown) {
    super(`A part of the page did not load: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = 'PartNotLoadedError';
  }
}

/** `import()` stays written in the caller's arrow, so the build finds it: `loadPart(() => import('xlsx'))`. */
export async function loadPart<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (e) {
    throw new PartNotLoadedError(e);
  }
}
