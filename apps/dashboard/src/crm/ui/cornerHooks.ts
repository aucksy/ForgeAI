/**
 * What the two buttons at the bottom right of the panel both need to know (the AI Assistant's, F201, and Invite &
 * QR poster, F586): is something on top of the page, is a phone's keyboard up, is the page scrolling down.
 */
import { useEffect, useState } from 'react';

/** Something on top of the page that a corner button must not cover or sit over: a sheet, a dialog, a toast. */
function overlayShowing(): boolean {
  return document.querySelector('[aria-modal="true"], [data-floating]') !== null;
}

export function useOverlayShowing(active: boolean): boolean {
  const [showing, setShowing] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    let frame = 0;
    const check = (): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setShowing(overlayShowing()));
    };
    check();
    const watch = new MutationObserver(check);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
    };
  }, [active]);
  return showing;
}

/** A phone's keyboard is up: a text box has the focus. */
export function useTyping(active: boolean): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    const isField = (el: Element | null): boolean =>
      !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes((el as HTMLInputElement).type)) || (el as HTMLElement).isContentEditable);
    const update = (): void => setTyping(isField(document.activeElement));
    // Focus leaving a box lands on the next one a moment later: check after it settles.
    const later = (): void => void window.setTimeout(update, 0);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', later);
    return () => {
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', later);
    };
  }, [active]);
  return typing;
}

/** True while the page is scrolling down (the phone's button shrinks), false when it goes back up. */
export function useScrollingDown(active: boolean): boolean {
  const [down, setDown] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    let last = window.scrollY;
    const onScroll = (): void => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 6) return;
      setDown(y > last && y > 80);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [active]);
  return down;
}
