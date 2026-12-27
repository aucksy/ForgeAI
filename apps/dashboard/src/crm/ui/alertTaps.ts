/**
 * R-1189 (F582, owner, 23 Dec 2026): "tapping the notification on the phone did not really take me to the desired place,
 * but just on the today section". The page's side of a tap on an alert. The service worker (public/sw.js openPanel) asks
 * the open page first: the page answers and opens the alert itself, so nothing loads again and nothing typed is lost.
 * A page that does not answer in time is loaded new by the worker, unless it holds TAPS_LOCK: then it is only busy.
 */
import { t } from '../lang/lang';
import { requestIdOf } from '../logic/openRequest';
import { NEWS_MESSAGE, sayNews } from '../logic/panelNews';
import { pathFromHash } from './addressChanges';
import { formIsOpen, openPanelRoute, pinPromptIsOpen } from './openRequest';

/** The addresses an alert may open: the same two patterns as in public/sw.js (alertTaps.test.ts compares them). */
export const ROUTE = /^\/[A-Za-z0-9/_-]{0,100}$/;
export const PERSON_ROUTE = /^\/members\/app\/find\/[A-Za-z0-9%._~!'()*-]{1,400}$/;

/** The newest kind of message this page knows. A page from before a new kind of address gives no answer, so it loads new. */
const KNOWN_V = 1;
/** Held by this page while it lives, so the worker knows a page that is only busy (public/sw.js takesTaps). */
export const TAPS_LOCK = `mettleup-alert-taps-v${KNOWN_V}`;
/** An older tap is over: a page that slept for an hour never jumps to an old alert. */
export const TAP_MS = 60_000;

export const ALERT_ASK = 'A form is open on this page. Open the alert now? What you typed in the form will be lost.'; // member-words

/** The page an alert may open, or null for anything else. PURE. */
export function safeAlertRoute(route: unknown): string | null {
  if (typeof route !== 'string') return null;
  return ROUTE.test(route) || PERSON_ROUTE.test(route) ? route : null;
}

/** A box for longer words outside a pop-up (a reply, a note) that the desk typed in last. */
let typedIn: { isConnected: boolean; value: string } | null = null;

function onInput(e: Event): void {
  const box = e.target as (HTMLTextAreaElement | null);
  if (box?.tagName === 'TEXTAREA') typedIn = box;
}

/** Words of the desk stand in a box on the page itself: another page loses them. */
function wordsWait(): boolean {
  return typedIn !== null && typedIn.isConnected && typedIn.value.trim() !== '';
}

/** A form is open, or words of the desk stand in a box: loading the page new would lose them (ui/UpdateLine.tsx). */
export function formHasWork(): boolean {
  return formIsOpen() || wordsWait();
}

/** Opening `route` would close a form of the desk. On Today, Today itself and a request leave the form where it is. */
function closesAForm(route: string): boolean {
  if (pinPromptIsOpen() || !formHasWork()) return false;
  const here = pathFromHash(window.location.hash);
  if (route === here) return false; // the page of the alert is open already: nothing closes
  const onToday = here === '/';
  return !(onToday && (route === '/' || requestIdOf(route) !== null));
}

/** The alert that waits until the desk looks at the page: a browser answers a question on a hidden page by itself. */
let kept: { route: string; at: number } | null = null;

function onLook(): void {
  if (document.visibilityState !== 'visible') return;
  document.removeEventListener('visibilitychange', onLook);
  const waiting = kept;
  kept = null;
  if (waiting && Date.now() - waiting.at <= TAP_MS) openFromAlert(waiting.route);
}

/** Open an alert's page. It asks first when that closes a form; "Cancel" moves nothing, and the bell keeps the alert. */
export function openFromAlert(route: string): void {
  kept = null;
  if (!closesAForm(route)) {
    openPanelRoute(route);
    return;
  }
  if (document.visibilityState !== 'visible') {
    kept = { route, at: Date.now() };
    document.addEventListener('visibilitychange', onLook);
    return;
  }
  if (window.confirm(t(ALERT_ASK))) openPanelRoute(route);
}

/** A message of the service worker. It is answered at once, also while the page is hidden. */
export function onAlertMessage(data: unknown, port: Pick<MessagePort, 'postMessage'> | undefined): void {
  if (!data || typeof data !== 'object') return;
  const m = data as { type?: unknown; v?: unknown; route?: unknown; at?: unknown };
  if (m.type === NEWS_MESSAGE) {
    sayNews();
    return;
  }
  if (m.type !== 'mettleup-open' || typeof m.v !== 'number' || m.v > KNOWN_V) return;
  if (typeof m.at !== 'number' || Date.now() - m.at > TAP_MS) return;
  const route = safeAlertRoute(m.route);
  if (route === null) return;
  port?.postMessage({ ok: true });
  openFromAlert(route);
}

/** Once, before React draws (src/main.tsx); never in the demo gym. */
export function listenForAlertTaps(): void {
  // The worker loaded this page new for an alert ("/?open=<time>#/request/<id>"): only the page stays in the address.
  if (/[?&]open=/.test(window.location.search)) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);
  }
  if (!('serviceWorker' in navigator)) return;
  // This runs before React draws: a browser that lacks a part of it must never leave the whole admin app blank (cloud run
  // 51419730508). Without it a tap loads the page new, as before R-1189.
  try {
    navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => onAlertMessage(e.data, e.ports?.[0]));
    navigator.serviceWorker.startMessages?.();
    document.addEventListener('input', onInput, true);
    // Kept until the page closes. "shared": every open tab of the panel may hold it.
    navigator.locks
      ?.request(TAPS_LOCK, { mode: 'shared' }, () => new Promise<never>(() => undefined))
      .catch((err: unknown) => console.warn('[alerts] the page could not hold its lock', err));
  } catch (err) {
    console.warn('[alerts] this browser cannot take a tap on an alert in the open page', err);
  }
}
