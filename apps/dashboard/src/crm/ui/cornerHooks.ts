/**
 * What the two buttons at the bottom right of the panel both need to know (the AI Assistant's, F201, and Invite &
 * QR poster, F586): is something on top of the page, is a phone's keyboard up, and is the page scrolling down.
 */
import { useEffect, useState } from 'react';

/**
 * Something that a corner button must not cover or sit over: a sheet, a dialog, a toast, and a payment QR on the page (24 Dec
 * 2026, a picture: "Invite poster" stood on the QR of a Shop order, so a phone could not scan it).
 */
function overlayShowing(): boolean {
  return document.querySelector('[aria-modal="true"], [data-floating], [data-pay-qr]') !== null;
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

/** After a text box the corner buttons wait this long before they come back. */
export const BACK_AFTER_TYPING_MS = 350;

/**
 * A phone's keyboard is up: a text box has the focus. It says "no" only a moment after the box lost the focus: a tap on
 * a button of the page takes the focus out of the box in the middle of that same tap, and a corner button that came back
 * at once stood under the finger and took the tap (J70, CI 51452773880: "+ Add a special day" did nothing).
 */
export function useTyping(active: boolean): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    const isField = (el: Element | null): boolean =>
      !!el && (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit'].includes((el as HTMLInputElement).type)) || (el as HTMLElement).isContentEditable);
    let wait = 0;
    const update = (): void => {
      window.clearTimeout(wait);
      if (isField(document.activeElement)) setTyping(true);
      else wait = window.setTimeout(() => setTyping(isField(document.activeElement)), BACK_AFTER_TYPING_MS);
    };
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      window.clearTimeout(wait);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
      // R-1415: a page without the button (Today on a phone) stops the watch; what was typed before must not hide it later.
      setTyping(false);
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
