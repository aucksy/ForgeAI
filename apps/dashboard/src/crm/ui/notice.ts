/**
 * R-1189 (design D2b): the pop-up of an open panel (ui/NeedsYou.tsx notify). The same alert also comes as a push, which the
 * service worker shows (public/sw.js). A browser keeps the page's own notices and the worker's apart, so on a computer one
 * alert stood there two times. There the panel now shows it through the worker too, with the same tag: the push takes its
 * place with no second sound, and a tap on it goes the way of every push. On a phone and a tablet nothing changes: Chrome
 * on Android refuses the page's own notice, so only the push shows.
 */
import { platformOf } from '../install';
import { openFromAlert } from './alertTaps';

export interface PanelNotice {
  title: string;
  body: string;
  /** Replaces an older notice of the same thing; one alert has the tag of its push. */
  tag: string;
  /** The page that a tap opens. */
  route: string;
}

/** Through the service worker, with the pictures of a push. False: no active worker, or the browser refused. */
async function byWorker({ title, body, tag, route }: PanelNotice): Promise<boolean> {
  if (!('serviceWorker' in navigator)) return false;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.active) return false;
    await registration.showNotification(title, { body, tag, icon: '/brand/admin-icon-192.png', badge: '/brand/admin-badge-96.png', data: { route } });
    return true;
  } catch (e) {
    console.warn('[needs] the service worker did not show the notice', e);
    return false;
  }
}

/** The page's own notice. */
function byPage({ title, body, tag, route }: PanelNotice): void {
  try {
    const n = new Notification(title, { body, tag });
    n.onclick = () => {
      window.focus();
      openFromAlert(route);
      n.close();
    };
  } catch (e) {
    console.warn('[needs] notice not shown', e);
  }
}

/** Show one notice, one time. Never throws. */
export async function showNotice(notice: PanelNotice): Promise<void> {
  const computer = platformOf(navigator.userAgent, navigator.maxTouchPoints, Math.min(screen.width, screen.height)) === 'computer';
  if (computer && (await byWorker(notice))) return;
  byPage(notice);
}
