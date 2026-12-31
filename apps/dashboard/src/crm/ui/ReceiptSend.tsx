/**
 * F484 (openspec/changes/receipt-link-on-whatsapp, design D11): the button that sends a receipt on WhatsApp, the same in
 * its three places: the Receipt screen, the "Saved" step and the short note on the member's page. It is a real link, so
 * WhatsApp opens in one tap: the short message with the private link once the gym server gave one, else the plain message
 * of F455. Under it, one line says what is sent and who can open it. Nothing is sent unless the desk taps it.
 *
 * Draw it only for a receipt that exists and is not cancelled. R-1207: it is not there while the save of the payment is not
 * confirmed, because the receipt number can still change.
 */
import { useEffect, type CSSProperties } from 'react';

import { color, gradients } from '../../theme';
import { t } from '../lang/lang';
import { validateE164 } from '../logic/members';
import type { ReceiptLink } from '../logic/whatsapp';
import { whatsAppHref } from '../shop/invite';
import { useCrm } from '../store';
import { font } from './kit';
import { RECEIPT_SEND_WORDS, sendLine, useReceiptLink } from './useReceiptLink';

export interface ReceiptSendProps {
  paymentId: string;
  memberId: string;
  membershipId: string | null;
  memberName: string;
  /** The member's number NOW (`snapshot.members`): the link is asked for with it, and the message goes to it. */
  phone: string | null;
  /** The button's words as this place shows them (already through t() where the place does that). */
  label: string;
  /** main: the Receipt screen. saved: the "Saved" step. link: the short note. */
  look: 'main' | 'saved' | 'link';
  /** On the link itself; the grey button of "making" has its own. */
  testId?: string;
  /** The plain message, sent when there is no link. */
  text: string;
  /** The short message with the link. */
  linkText: (link: ReceiptLink) => string;
  /** True while the gym server says that another desk cancelled this receipt: the Receipt screen then has no Print. */
  onGone?: (gone: boolean) => void;
}

export function ReceiptSend({ paymentId, memberId, membershipId, memberName, phone: typed, label, look, testId, text, linkText, onGone }: ReceiptSendProps) {
  const { desk } = useCrm();
  const unconfirmed = desk?.unconfirmedIds.includes(paymentId) ?? false;
  const phone = typed ? validateE164(typed) : null;
  const state = useReceiptLink({ paymentId, memberId, membershipId, phone });
  const gone = state.kind === 'gone';
  useEffect(() => {
    onGone?.(gone);
    return () => onGone?.(false);
  }, [onGone, gone]);
  if (!phone || unconfirmed) return null;
  if (state.kind === 'making') {
    return (
      <button type="button" disabled data-testid="f484-making" style={{ ...LOOKS[look], ...(look === 'link' ? greyLink : grey) }}>
        {t(RECEIPT_SEND_WORDS.making)}
      </button>
    );
  }
  const line = sendLine(state, memberName, label);
  return (
    <>
      {state.kind !== 'gone' && state.kind !== 'moved' && (
        <a href={whatsAppHref(state.kind === 'ready' ? linkText(state.link) : text, phone)} target="_blank" rel="noreferrer" data-testid={testId} style={LOOKS[look]}>
          {label}
        </a>
      )}
      {line && (
        <p className="no-print" role={gone ? 'alert' : undefined} data-testid="f484-send-note" style={gone ? { ...NOTES[look], color: color.criticalText, fontWeight: 700 } : NOTES[look]}>
          {t(line.words, line.values)}
        </p>
      )}
    </>
  );
}

const pill: CSSProperties = { justifyContent: 'center', alignItems: 'center', padding: '0 20px', borderRadius: 999, background: gradients.ember, color: '#1F0D05', fontFamily: font.body, fontWeight: 700, textDecoration: 'none' };

/** The look of the note's links; its "Open the receipt" beside this button has the same. */
export const noteLink: CSSProperties = { minHeight: 44, display: 'inline-flex', alignItems: 'center', color: color.accentBright, fontFamily: font.body, fontSize: 14, fontWeight: 700 };

const LOOKS: Record<ReceiptSendProps['look'], CSSProperties> = {
  main: { ...pill, flex: 1, display: 'inline-flex', minHeight: 44, fontSize: 14 },
  saved: { ...pill, display: 'flex', minHeight: 48, fontSize: 15 },
  link: noteLink,
};

const greyLink: CSSProperties = { background: 'none', border: 0, padding: 0, color: color.inkSecondary, cursor: 'default', textAlign: 'left' };
const grey: CSSProperties = { background: color.surfaceSunken, border: `1px solid ${color.border}`, color: color.inkSecondary, cursor: 'default' };

const note: CSSProperties = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: '20px', color: color.inkSecondary, overflowWrap: 'anywhere' };
const NOTES: Record<ReceiptSendProps['look'], CSSProperties> = {
  // A row with Print after the button: the line takes the whole width under both.
  main: { ...note, flexBasis: '100%', order: 1 },
  saved: { ...note, textAlign: 'center' },
  link: { ...note, flexBasis: '100%' },
};
