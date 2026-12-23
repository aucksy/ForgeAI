/**
 * R-1189 (F582, owner, 23 Dec 2026): "tapping the notification on the phone did not really take me to the desired place,
 * but just on the today section". The page's side of a tap on an alert. The service worker (public/sw.js openPanel) asks
 * the open page first: the page answers and opens the alert itself, so nothing loads again and nothing typed is lost.
 * A page that does not answer in time is loaded new by the worker.
 */
import { t } from '../lang/lang';
import { requestIdOf } from '../logic/openRequest';
import { pathFromHash } from './addressChanges';
import { formIsOpen, openPanelRoute, pinPromptIsOpen } from './openRequest';

/** The addresses an alert may open: the same two patterns as in public/sw.js (alertTaps.test.ts compares them). */
export const ROUTE = /^\/[A-Za-z0-9/_-]{0,100}$/;
export const PERSON_ROUTE = /^\/members\/app\/find\/[A-Za-z0-9%._~!'()*-]{1,400}$/;

/** The newest kind of message this page knows. A page from before a new kind of address gives no answer, so it loads new. */
const KNOWN_V = 1;
/** An older tap is over: a page that slept for an hour never jumps to an old alert. */
export const TAP_MS = 60_000;

export const ALERT_ASK = 'A form is open on this page. Open the alert now? What you typed in the form will be lost.'; // member-words

/** The page an alert may open, or null for anything else. PURE. */
export function safeAlertRoute(route: unknown): string | null {
  if (typeof route !== 'string') return null;
  return ROUTE.test(route) || PERSON_ROUTE.test(route) ? route : null;
}

/** Opening `route` would close a form of the desk. On Today, Today itself and a request leave the form where it is. */
function closesAForm(route: string): boolean {
  if (!formIsOpen() || pinPromptIsOpen()) return false;
  const onToday = pathFromHash(window.location.hash) === '/';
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
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent) => onAlertMessage(e.data, e.ports[0]));
  navigator.serviceWorker.startMessages();
}
