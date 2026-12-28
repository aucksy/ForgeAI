/**
 * R-1400 (F646): in the demo, WhatsApp opens with the text only, and a call button opens nothing.
 *
 * One step over the page, so no screen and no shared code (shop/invite.ts) has to know the demo: it writes the address
 * of each link, and it stands before `window.open` for the buttons that open WhatsApp themselves. Switched on by
 * main.tsx for /demo, and by PracticeGymLinks.tsx while the practice gym of a new owner is open. `demoHref`,
 * `isHeldLink` and `peopleNumbers` are PURE.
 */
import type { CrmSnapshot } from '../data/adapter';

/** Is this number (its last 10 digits) one of the demo's? */
export type IsHeld = (ten: string) => boolean;

/** Sent on `window` when a call or SMS link of the demo was tapped: the demo bar says that it does nothing here. */
export const DEMO_HELD_EVENT = 'mettleup-demo-held';

const BASE = 'https://app.mettleup.fit';
const WHATSAPP_HOSTS = new Set(['wa.me', 'api.whatsapp.com', 'web.whatsapp.com']);
/** A bare https://wa.me/ opens WhatsApp's own web page, so a button with no text of its own gets this one. */
const NO_TEXT = 'Hello';

const lastTen = (s: string): string => s.replace(/\D/g, '').slice(-10);

/**
 * The numbers (last 10 digits) of the people of a gym. The practice gym changes the links of these people only: the
 * sign-in form that it can open has a chat with MettleUp's own number. PURE.
 */
export function peopleNumbers(snap: Pick<CrmSnapshot, 'members' | 'enquiries'>): ReadonlySet<string> {
  const phones = [...snap.members.flatMap((m) => [m.phone, m.emergencyPhone]), ...snap.enquiries.map((e) => e.phone)];
  return new Set(phones.map((p) => lastTen(p ?? '')).filter(Boolean));
}

/** The address a link has in the demo; anything that is no WhatsApp, call or SMS address comes back as it was. PURE. */
export function demoHref(href: string, isHeld: IsHeld = () => true): string {
  let u: URL;
  try {
    u = new URL(href, BASE);
  } catch {
    return href;
  }
  if (u.protocol === 'tel:' || u.protocol === 'sms:') {
    const ten = lastTen(u.pathname);
    return ten && !isHeld(ten) ? href : u.protocol;
  }
  if (u.protocol !== 'whatsapp:' && !WHATSAPP_HOSTS.has(u.hostname)) return href;
  const ten = lastTen(u.hostname === 'wa.me' ? u.pathname : (u.searchParams.get('phone') ?? ''));
  if (ten && !isHeld(ten)) return href;
  const text = u.searchParams.get('text') ?? '';
  return `https://wa.me/?text=${encodeURIComponent(text.trim() ? text : NO_TEXT)}`;
}

/** A call or SMS link that opens nothing. PURE. */
export function isHeldLink(href: string): boolean {
  return href === 'tel:' || href === 'sms:';
}

/** Switches the link step on for the whole page. Gives back its own uninstall. */
export function installDemoLinks(isHeld: IsHeld = () => true): () => void {
  const wrote = new WeakMap<HTMLAnchorElement, { was: string; now: string }>();
  const fix = (a: HTMLAnchorElement): void => {
    const was = a.getAttribute('href');
    if (was === null) return;
    const now = demoHref(was, isHeld);
    // Written only when it differs: the observer sees this write too, and must not go round.
    if (now === was) return;
    wrote.set(a, { was, now });
    a.setAttribute('href', now);
  };
  const fixIn = (node: Node): void => {
    if (!(node instanceof Element)) return;
    if (node.matches('a[href]')) fix(node as HTMLAnchorElement);
    node.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(fix);
  };

  document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach(fix);
  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'attributes') {
        if (r.target instanceof Element && r.target.matches('a[href]')) fix(r.target as HTMLAnchorElement);
      } else {
        r.addedNodes.forEach(fixIn);
      }
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });

  // Not stopped, only its opening: the page's own "called" step on the same link still runs.
  const onClick = (e: MouseEvent): void => {
    const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!link || !isHeldLink(link.getAttribute('href') ?? '')) return;
    e.preventDefault();
    window.dispatchEvent(new Event(DEMO_HELD_EVENT));
  };
  document.addEventListener('click', onClick, true);

  const realOpen = window.open;
  const wrap: typeof window.open = (url, ...rest) => realOpen.call(window, url === undefined ? url : demoHref(String(url), isHeld), ...rest);
  window.open = wrap;

  // An iPhone makes a call link of its own from a number in plain text; not here.
  const meta = document.createElement('meta');
  meta.name = 'format-detection';
  meta.content = 'telephone=no';
  document.head.appendChild(meta);

  return () => {
    observer.disconnect();
    document.removeEventListener('click', onClick, true);
    if (window.open === wrap) window.open = realOpen;
    meta.remove();
    document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
      const w = wrote.get(a);
      // A link that the page itself gave a new address meanwhile is left alone.
      if (w && a.getAttribute('href') === w.now) a.setAttribute('href', w.was);
    });
  };
}
