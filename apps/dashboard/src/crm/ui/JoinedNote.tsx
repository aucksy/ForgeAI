/**
 * R-978 slice 1, ask A: steps 5 and 6 of the ONE journey (logic/memberJourney.ts). After the one member form saves,
 * whichever way in (Members, Enquiries, Joined in the app, a request from Today or the bell, paid online or at the
 * desk), the member's page opens with the same next step: who joined, the receipt, what is still due, and the same
 * optional message to the member (the receipt on WhatsApp). Nothing is sent unless the desk taps it.
 *
 * R-995 item 1 (owner's pick, 11 Dec board "doneScreen"): when a plan was sold, a "Saved" screen comes first, in
 * place of the page: who, the big amount, then "Send receipt on WhatsApp", "Open {name}’s page", "Open receipt" and
 * "Add another member"; R-1189: also "Next request" while somebody else asked today. No plan sold: the old short note on the page ("No plan yet: sell one from this page").
 */

import { useState } from 'react';

import { color } from '../../theme';
import { t } from '../lang/lang';
import { journeyDone, JOURNEY_WORDS, SAVED_WORDS, saleNow, savedView, type JourneyDone, type JourneyResult, type SavedKind, type SavedLine } from '../logic/memberJourney';
import { messageGym } from '../logic/whatsapp';
import { navigate } from './router';
import { useCrm } from '../store';
import { Button, Card, PageHeader, Pill, Row, font, space } from './kit';
import { NextRequestButton } from './NextRequestButton';
import { noteLink, ReceiptSend } from './ReceiptSend';

type Joined = Pick<JourneyResult, 'member' | 'sold'> & { back?: boolean; online?: boolean };

/** The journey just saved, kept until that member's page opens (one at a time; a reload forgets it). */
let pending: Joined | null = null;
let how: { back: boolean; online: boolean } | null = null;

/** R-995 item 1: how the save went, said on the Saved screen ("is back", "paid online"). Call before rememberJoined. */
export function noteJoinedHow(o: { back: boolean; online: boolean }): void {
  how = o;
}

/** Called by the one member form right after it saves (every way in). */
export function rememberJoined(done: Pick<JourneyResult, 'member' | 'sold'>): void {
  pending = { ...done, back: how?.back ?? false, online: how?.online ?? false };
  how = null;
}

function takeJoined(memberId: string): Joined | null {
  if (!pending || pending.member.id !== memberId) return null;
  const done = pending;
  pending = null;
  return done;
}

/**
 * The member page asks once per member it shows (the page is reused when it moves from one member to the next, so
 * the member id is watched). `saved`: a plan was sold, the Saved screen shows until "Open {name}’s page".
 */
export function useJustJoined(memberId: string): { done: Joined | null; saved: boolean; openPage: () => void } {
  const [state, setState] = useState(() => ({ id: memberId, done: takeJoined(memberId), open: false }));
  if (state.id !== memberId) setState({ id: memberId, done: takeJoined(memberId), open: false });
  const done = state.id === memberId ? state.done : null;
  return { done, saved: Boolean(done?.sold) && !state.open, openPage: () => setState((s) => ({ ...s, open: true })) };
}

const say = (l: SavedLine) => t(SAVED_WORDS[l.key], l.values);

/** R-995 item 1: the Saved screen, in place of the member page, right after a plan was sold in the one form. */
export function SavedScreen({ done, stillDueP, onOpenPage, onAddAnother }: { done: Joined; stillDueP: number; onOpenPage: () => void; onAddAnother: () => void }) {
  const { snapshot } = useCrm();
  const sold = done.sold;
  const pay = sold?.payment ?? null;
  const kind: SavedKind = done.back ? 'back' : 'member';
  const v = savedView({
    kind,
    name: done.member.fullName,
    receivedP: pay?.amountP ?? 0,
    method: pay?.method ?? null,
    online: Boolean(done.online),
    dueP: stillDueP,
    dueOn: sold?.membership.dueOn ?? null,
    hasPayment: Boolean(pay),
  });
  const note = journeyDone({ ...done, sold: saleNow(done.sold, snapshot.memberships, snapshot.payments) }, messageGym(snapshot), stillDueP, snapshot.payments.filter((p) => p.memberId === done.member.id));
  return (
    <>
      <PageHeader title={t(SAVED_WORDS.screen)} />
      <Card>
        <div data-testid="r995-saved" style={{ maxWidth: 460, margin: '0 auto', display: 'grid', gap: space.lg, padding: `${space.md}px 0` }}>
          <div style={{ display: 'grid', justifyItems: 'center', gap: space.sm, textAlign: 'center' }}>
            <span aria-hidden style={{ width: 56, height: 56, borderRadius: 999, display: 'grid', placeItems: 'center', background: color.surfaceSunken, color: color.goodText, fontSize: 26, fontWeight: 700 }}>
              ✓
            </span>
            <h2 data-testid="r995-saved-title" style={{ margin: 0, fontFamily: font.display, fontSize: 20, fontWeight: 700, color: color.ink, overflowWrap: 'anywhere' }}>
              {say(v.title)}
            </h2>
            {v.amount && (
              <span data-testid="r995-saved-amount" style={{ fontFamily: font.display, fontSize: 34, lineHeight: '40px', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: v.tone === 'due' ? color.warning : color.ink }}>
                {v.amount}
              </span>
            )}
            {v.amountLine && <span style={{ fontFamily: font.body, fontSize: 14, fontWeight: 700, color: color.inkSecondary }}>{say(v.amountLine)}</span>}
            {v.duePill && (
              <span data-testid="r995-saved-due">
                <Pill tone="warn">{say(v.duePill)}</Pill>
              </span>
            )}
          </div>
          <div style={{ display: 'grid', gap: space.sm }}>
            {v.receipt && <SendReceipt done={done} note={note} look="saved" />}
            <NextRequestButton />
            <Button variant="ghost" full onClick={onOpenPage} data-testid="r995-saved-open-page">
              {say(v.openPage)}
            </Button>
            {v.receipt && note.paymentId && (
              <Button variant="ghost" full onClick={() => navigate(`/receipts/${note.paymentId}`)} data-testid="r978-joined-receipt">
                {t(SAVED_WORDS.openReceipt)}
              </Button>
            )}
            <Row gap={space.sm}>
              <span style={{ margin: '0 auto' }}>
                {/* G5 feel review 12 Dec: the board's orange underlined link, so the desk's next action reads as tappable. */}
                <button
                  type="button"
                  onClick={onAddAnother}
                  data-testid="r995-saved-again"
                  style={{ background: 'none', border: 0, padding: `0 ${space.md}px`, minHeight: 44, color: color.accentBright, fontFamily: font.body, fontSize: 15, fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
                >
                  {t(SAVED_WORDS.again)}
                </button>
              </span>
            </Row>
          </div>
        </div>
      </Card>
    </>
  );
}

/** The note at the top of the member's page, right after they joined with no plan. `stillDueP`: the page's own total owed. */
export function JoinedNote({ done, memberId, stillDueP }: { done: Joined | null; memberId: string; stillDueP: number }) {
  const { snapshot } = useCrm();
  if (!done || done.member.id !== memberId) return null;
  // R-978: "No plan yet: sell one from this page" goes once a plan is sold from this page (it was true only at joining).
  if (!done.sold && snapshot.memberships.some((m) => m.memberId === memberId)) return null;
  // The name as it is now: it can be corrected while this note shows.
  const member = snapshot.members.find((m) => m.id === memberId) ?? done.member;
  const note = journeyDone({ ...done, member, sold: saleNow(done.sold, snapshot.memberships, snapshot.payments) }, messageGym(snapshot), stillDueP, snapshot.payments.filter((p) => p.memberId === done.member.id));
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
        <NextRequestButton />
        {/* One link on each line: side by side they were easy to mix up (design check, 24 Dec 2026). */}
        <div style={{ display: 'grid', justifyItems: 'start' }}>
          {note.paymentId && (
            <a href={`#/receipts/${note.paymentId}`} data-testid="r978-joined-receipt" style={noteLink}>
              {t(JOURNEY_WORDS.openReceipt)}
            </a>
          )}
          <SendReceipt done={done} note={note} look="link" />
        </div>
      </div>
    </Card>
  );
}

/**
 * "Send receipt on WhatsApp" for the payment just taken; nothing when no money was taken or its receipt was cancelled since.
 * The number is the member's number now, not the one at the moment of saving: it may be corrected while this shows (F484).
 */
function SendReceipt({ done, note, look }: { done: Joined; note: JourneyDone; look: 'saved' | 'link' }) {
  const { snapshot } = useCrm();
  if (!note.paymentId || !note.message || !note.linkMessage) return null;
  return (
    <ReceiptSend
      paymentId={note.paymentId}
      memberId={done.member.id}
      membershipId={done.sold?.membership.id ?? null}
      memberName={done.member.fullName}
      phone={snapshot.members.find((m) => m.id === done.member.id)?.phone ?? null}
      label={t(look === 'saved' ? SAVED_WORDS.sendReceipt : JOURNEY_WORDS.sendReceipt)}
      look={look}
      testId="r978-joined-whatsapp"
      text={note.message}
      linkText={note.linkMessage}
    />
  );
}
