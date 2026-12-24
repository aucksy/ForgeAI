/**
 * F586 (owner, 23 Dec 2026: "that will be used a lot of the times, and to go again and again in the today section to
 * get it is just a pain"): "Invite & QR poster" at the bottom right of every page, above the AI Assistant's button.
 *
 * - For the owner and the front desk: both may open Invite members. Where there is no AI Assistant (the front desk, a
 *   gym without it), this button stands in its place, so no empty gap shows.
 * - Computer: always with its words. Phone: "Invite poster"; while the page scrolls down it shrinks to the QR square,
 *   as the AI Assistant's button does, and scrolling up brings the words back. It is also the square while a button of the
 *   page would be under its words (F596).
 * - Hidden: on Invite members itself, on the check-in poster's page, on the AI Assistant's page, beside the open side panel, while a sheet, a toast or
 *   the undo bar shows, on a phone while the keyboard is up, and in a gym with no real link to give: the demo gym, and
 *   a gym that is kept only in this browser.
 * - It sets --invite-fab-space, which AppShell adds to the page's bottom padding, so the last row is never hidden.
 * - The quieter look (no fill in the gym panel's orange) keeps one loud button in the corner.
 */
import { useEffect, useRef } from 'react';

import { useAssistant } from '../assistant/useAssistant';
import { useOpener } from '../assistant/ui/parts';
import { useAuth } from '../auth/AuthProvider';
import { useDemo } from '../demo/demoMode';
import { t } from '../lang/lang';
import { useOverlayShowing, useScrollingDown, useStandsOnButton, useTyping } from './cornerHooks';
import { Icon } from './icons';
import { color, font, useIsCompact } from './kit';
import { navigate, useRoute } from './router';

const INVITE_PATH = '/settings/invite';
/** The phone's button with its words is 145 px wide; a little air to its left. */
const PHONE_WIDE = 150;

/** Where the button stands: above the AI Assistant's (its height and a 12 px gap), or in its place. PURE. */
export function inviteBottom(compact: boolean, aboveAssistant: boolean): string {
  const base = compact ? 90 : 28;
  const up = aboveAssistant ? (compact ? 48 : 52) + 12 : 0;
  return compact ? `calc(${base + up}px + env(safe-area-inset-bottom))` : `${base + up}px`;
}

/** The pages with no button: the page it opens, the AI Assistant's page, and the check-in poster (another QR). PURE. */
export function inviteHiddenOn(segments: readonly string[]): boolean {
  if (segments[0] === 'assistant') return true;
  return (segments[0] === 'settings' && segments[1] === 'invite') || (segments[0] === 'attendance' && segments[1] === 'qr');
}

export function InviteFab() {
  const { on: assistantOn } = useAssistant();
  const compact = useIsCompact();
  const { segments } = useRoute();
  const { panel } = useOpener();
  const demo = useDemo() !== null;
  // The demo that starts on the Welcome page is such a gym too: it lives in this browser and has no link.
  const online = useAuth().session?.online === true;
  const hiddenHere = demo || !online || inviteHiddenOn(segments);
  const overlay = useOverlayShowing(!hiddenHere);
  const typing = useTyping(compact && !hiddenHere);
  const down = useScrollingDown(compact && !hiddenHere);
  const panelOpen = assistantOn && panel && !compact;
  const own = useRef<HTMLButtonElement>(null);
  const shown = !hiddenHere && !overlay && !panelOpen && !(compact && typing);
  const onButton = useStandsOnButton(compact && shown, own, PHONE_WIDE);

  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--invite-fab-space', hiddenHere ? '0px' : compact ? '56px' : '40px');
    return () => {
      root.removeProperty('--invite-fab-space');
    };
  }, [hiddenHere, compact]);

  if (!shown) return null;

  const round = compact && (down || onButton);
  const words = compact ? t('Invite poster') : t('Invite & QR poster');
  return (
    <button
      ref={own}
      type="button"
      data-invite-fab
      data-testid="invite-fab"
      onClick={() => {
        navigate(INVITE_PATH);
        // Tapped from far down a long list: the invite page still opens at its top.
        window.scrollTo(0, 0);
      }}
      aria-label={words}
      style={{
        position: 'fixed',
        right: compact ? 16 : 28,
        bottom: inviteBottom(compact, assistantOn),
        zIndex: 34,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 48,
        minWidth: 48,
        padding: round ? 0 : compact ? '0 16px 0 13px' : '0 20px 0 16px',
        borderRadius: 999,
        border: `1px solid ${color.borderStrong}`,
        background: color.surfaceRaised,
        color: color.ink,
        fontFamily: font.body,
        fontWeight: 700,
        fontSize: compact ? 14 : 15,
        boxShadow: '0 8px 22px rgba(0,0,0,0.28)',
        cursor: 'pointer',
        transition: 'padding 160ms ease, width 160ms ease',
        whiteSpace: 'nowrap',
      }}
    >
      <Icon name="invite" size={20} />
      {round ? null : <span>{words}</span>}
    </button>
  );
}
