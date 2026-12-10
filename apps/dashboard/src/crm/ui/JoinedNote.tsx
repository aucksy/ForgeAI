/**
 * R-978 slice 1, ask A: steps 5 and 6 of the ONE journey (logic/memberJourney.ts). After the one member form saves,
 * whichever way in (Members, Enquiries, Joined in the app, a request from Today or the bell, paid online or at the
 * desk), the member's page opens with the same note: who joined, the receipt, what is still due, and the same
 * optional message to the member (the receipt on WhatsApp). Nothing is sent unless the desk taps it.
 */

import { useState } from 'react';

import { t } from '../lang/lang';
import { journeyDone, JOURNEY_WORDS, type JourneyResult } from '../logic/memberJourney';
import { validateE164 } from '../logic/members';
import { messageGym } from '../logic/whatsapp';
import { whatsAppHref } from '../shop/invite';
import { useCrm } from '../store';
import { Card, Row, color, font, space } from './kit';

/** The journey just saved, kept until that member's page opens (one at a time; a reload forgets it). */
let pending: Pick<JourneyResult, 'member' | 'sold'> | null = null;

/** Called by the one member form right after it saves (every way in). */
export function rememberJoined(done: Pick<JourneyResult, 'member' | 'sold'>): void {
  pending = done;
}

function takeJoined(memberId: string): Pick<JourneyResult, 'member' | 'sold'> | null {
  if (!pending || pending.member.id !== memberId) return null;
  const done = pending;
  pending = null;
  return done;
}

/** The note at the top of the member's page, right after they joined. `stillDueP`: the page's own total owed. */
export function JoinedNote({ memberId, stillDueP }: { memberId: string; stillDueP: number }) {
  const { snapshot } = useCrm();
  const [done] = useState(() => takeJoined(memberId));
  if (!done || done.member.id !== memberId) return null;
  // R-978: "No plan yet: sell one from this page" goes once a plan is sold from this page (it was true only at joining).
  if (!done.sold && snapshot.memberships.some((m) => m.memberId === memberId)) return null;
  const note = journeyDone(done, messageGym(snapshot), stillDueP);
  const phone = validateE164(done.member.phone);
  return (
    <Card style={{ marginBottom: space.lg, borderColor: color.accentBright }}>
      <div data-testid="r978-joined-note" style={{ fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.ink, display: 'grid', gap: space.sm }}>
        <span>
          {note.lines.map((l, i) => (
            <span key={l.key}>
              {i > 0 ? ' ' : ''}
              {i === 0 ? <strong>{t(JOURNEY_WORDS[l.key], l.values)}</strong> : t(JOURNEY_WORDS[l.key], l.values)}
            </span>
          ))}
        </span>
        <Row gap={space.sm}>
          {note.paymentId && (
            <a href={`#/receipts/${note.paymentId}`} data-testid="r978-joined-receipt" style={linkStyle}>
              {t(JOURNEY_WORDS.openReceipt)}
            </a>
          )}
          {note.message && phone && (
            <a href={whatsAppHref(note.message, phone)} target="_blank" rel="noreferrer" data-testid="r978-joined-whatsapp" style={linkStyle}>
              {t(JOURNEY_WORDS.sendReceipt)}
            </a>
          )}
        </Row>
      </div>
    </Card>
  );
}

const linkStyle: React.CSSProperties = { minHeight: 44, display: 'inline-flex', alignItems: 'center', color: color.accentBright, fontFamily: font.body, fontSize: 14, fontWeight: 700 };
