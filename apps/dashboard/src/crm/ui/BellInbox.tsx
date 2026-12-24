/**
 * R-604 (owner, 16 Nov 2026, "yes alerts fix"): the bell's "Your gym" part as this person's to-do list, from the
 * server's truth (supabase 0098 owner_alert_list; rules in logic/alertInbox.ts).
 *  - Each card looks like something to tap: a border, our own pressed look (never the browser's grey tap cover), a
 *    chevron, the same hover and keyboard focus ring as every row (index.css .tap-row / .bell-card / .tap-icon).
 *  - Each card has its own X ("Remove from your list: <the line>"), a separate 44 px button: tapping X never opens the
 *    page, tapping the card never removes it. X moves the card to History for this person only; on an action item it
 *    never marks the thing done.
 *  - History sits at the top of the panel, folded to one row ("History" and its count); open, every line still opens
 *    its page.
 * The panel (ui/WhatsNew.tsx NewsBell) keeps the lists as they were when it opened: nothing moves under the finger.
 */
import { useId, useState } from 'react';

import { t } from '../lang/lang';
import { cardRoute, historyLine, historyTag, historyWhen, INBOX_WORDS as W, type HistoryFacts, type InboxAlert } from '../logic/alertInbox';
import { BELL_BAND_WORDS, bellVerb, paymentTone, splitBands, type BellBand } from '../logic/bellGroups';
import { alertAge, alertShown, type AlertOrder } from '../logic/gymAlerts';
import { formatDayShort, todayISO } from '../logic/dates';
import { FEE_DUE_WORDS, feeDueRows } from '../logic/feeDue';
import { useCrm } from '../store';
import { FeeDueCard } from './FeeDueCard';
import { GroupCount, GroupLabel, groupLabelText } from './GroupLabel';
import { Button, color, font, radius, space, TOUCH } from './kit';
import { PaymentTag, paymentRowLook } from './PaymentTag';

const tagStyle = { padding: '1px 8px', borderRadius: radius.pill, fontSize: 11, fontWeight: 800 } as const;

function NewTag() {
  return <span style={{ ...tagStyle, background: color.accentSoft, color: color.accentBright }}>{t(W.newTag)}</span>;
}

function QuietTag({ text, testId }: { text: string; testId?: string }) {
  return (
    <span data-done-tag={testId} style={{ ...tagStyle, background: color.surfaceSunken, color: color.inkSecondary }}>
      {text}
    </span>
  );
}

/** The "this opens" mark at the end of a card (a chevron; turns down/up on the History row). */
export function Chevron({ dir = 'right' }: { dir?: 'right' | 'down' | 'up' }) {
  const d = dir === 'right' ? 'M9 6l6 6-6 6' : dir === 'down' ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6';
  return (
    <svg className="tap-chevron" aria-hidden width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ color: color.inkMuted, flex: '0 0 auto' }}>
      <path d={d} />
    </svg>
  );
}

/** The X of a card in the bell, and of a news line on Today (NeedsYou.tsx). */
export function CrossMark() {
  return (
    <svg aria-hidden width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
      <path d="M7 7l10 10M17 7L7 17" />
    </svg>
  );
}

const lineStyle = { fontSize: 14, lineHeight: 1.45, overflowWrap: 'anywhere' } as const;

/** The fees card as news: today's with nobody left to pay, or an older day's (whose list may have changed since). */
function feeNewsLine(at: number, now: number): string {
  const day = todayISO(new Date(at));
  if (day === todayISO(new Date(now))) return t(FEE_DUE_WORDS.empty);
  return t('Fees were due on {day}. Open Dues on Money to see who still has to pay.', { day: formatDayShort(day) });
}

/** One card of the main list: the card opens its page, the X beside it removes it from this person's list. */
function InboxCard({
  a,
  isNew,
  doneNow,
  orders,
  now,
  onGo,
  onRemove,
  line,
  feesClear = false,
}: {
  a: InboxAlert;
  /** Nobody is left to pay today: today's fees card is news (no verb), as in its group. */
  feesClear?: boolean;
  /** Fresh eyes (12 Dec 2026): the app's own line for this kind, when the server's would no longer be true. */
  line?: string;
  isNew: boolean;
  doneNow: boolean;
  orders: readonly AlertOrder[];
  now: number;
  onGo: (a: InboxAlert, route: string) => void;
  onRemove: (a: InboxAlert, line: string) => void;
}) {
  const shown = alertShown(a, orders);
  const tone = paymentTone(a);
  const pay = tone ? paymentRowLook(tone) : null;
  const done = doneNow || shown.done;
  // R-1007: a job's one verb (opens the page where it is done); news has none. R-1003's "Waiting for you" tag is now
  // the group the card sits in.
  const verb = bellVerb(a, now, feesClear);
  const route = cardRoute(a, shown.route);
  return (
    <li
      className="bell-card"
      data-alert-card={a.id}
      data-needs={a.needs}
      style={{
        display: 'flex',
        alignItems: 'stretch',
        borderRadius: radius.md,
        border: `1px solid ${color.border}`,
        borderLeft: pay ? pay.borderLeft : `3px solid ${isNew ? color.accent : color.border}`,
        background: pay ? pay.background : isNew ? color.surfaceRaised : 'transparent',
        overflow: 'hidden',
      }}
    >
      <div style={{ flex: '1 1 auto', minWidth: 0, display: 'grid' }}>
      <button
        type="button"
        className="tap-row"
        data-testid="bell-card-open"
        data-pay-row={tone ?? undefined}
        // R-687 G5: a card that knows its person opens the page at them (a payment: Money on that day, searched).
        onClick={() => onGo(a, route)}
        style={{
          width: '100%',
          minWidth: 0,
          minHeight: TOUCH,
          display: 'flex',
          alignItems: 'center',
          gap: space.sm,
          textAlign: 'left',
          cursor: 'pointer',
          padding: `${space.sm}px ${space.xs}px ${space.sm}px ${space.md}px`,
          border: 'none',
          borderRadius: 0,
          background: 'transparent',
          color: color.ink,
          fontFamily: font.body,
        }}
      >
        <span style={{ display: 'grid', gap: 4, minWidth: 0, flex: '1 1 auto' }}>
          {tone || isNew || done ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
              {tone ? <PaymentTag tone={tone} /> : null}
              {isNew ? <NewTag /> : null}
              {done ? <QuietTag text={t(W.done)} testId="" /> : null}
            </span>
          ) : null}
          <span style={{ ...lineStyle, fontWeight: a.urgent && !done ? 600 : 400 }}>{line ?? shown.line}</span>
          <span style={{ fontSize: 12, color: color.inkSecondary }}>{alertAge(a.at, now)}</span>
        </span>
        <Chevron />
      </button>
      {verb && !done ? (
        <div data-verb="" style={{ padding: `0 ${space.sm}px ${space.sm}px ${space.md}px` }}>
          <Button data-testid="bell-verb" ariaLabel={t(W.verbLabel, { verb: t(verb), line: shown.line })} onClick={() => onGo(a, route)}>
            {t(verb)}
          </Button>
        </div>
      ) : null}
      </div>
      <button
        type="button"
        className="tap-icon"
        data-remove={a.id}
        aria-label={t(W.removeLabel, { line: shown.line })}
        title={t(W.removeTitle)}
        onClick={() => onRemove(a, shown.line)}
        style={{
          flex: '0 0 auto',
          width: TOUCH,
          minHeight: TOUCH,
          display: 'grid',
          placeItems: 'center',
          padding: 0,
          border: 'none',
          borderLeft: `1px solid ${color.border}`,
          background: 'transparent',
          color: color.inkSecondary,
          cursor: 'pointer',
        }}
      >
        <CrossMark />
      </button>
    </li>
  );
}

/** "Your gym": the main list. `items`: as frozen when the panel opened, each with "done since it opened". */
export function BellInbox({
  items,
  fresh,
  orders,
  first,
  onGo,
  onRemove,
}: {
  items: readonly { alert: InboxAlert; doneNow: boolean }[];
  fresh: ReadonlySet<string>;
  orders: readonly AlertOrder[];
  first: boolean;
  onGo: (a: InboxAlert, route: string) => void;
  onRemove: (a: InboxAlert, line: string) => void;
}) {
  const now = Date.now();
  const { snapshot, today } = useCrm();
  // Today's fees card is a job only while someone is still due; read once when the panel opens, so the card never
  // jumps between groups under the finger when the last member pays.
  const [feesClear] = useState(
    () => feeDueRows({ members: snapshot.members, memberships: snapshot.memberships, payments: snapshot.payments, today, max: 1 }).total === 0,
  );
  const bands = splitBands(items, now, feesClear);
  const card = ({ alert, doneNow }: { alert: InboxAlert; doneNow: boolean }) =>
    // R-893: today's "Due amount reminders" is a live card (rows from the gym's data, "Remind me later"); an older one
    // stays the plain line, so its rows are never another day's.
    // Fresh eyes (12 Dec 2026): a fees card with nobody left to pay, or from another day, is a plain news card like the
    // rest (age, open, X), with words that are true now: the server's "3 members have a fee due today" was not.
    alert.kind === 'fee_due' && todayISO(new Date(alert.at)) === todayISO(new Date(now)) && !feesClear ? (
      <FeeDueCard key={alert.id} day={todayISO(new Date(alert.at))} />
    ) : (
      <InboxCard
        key={alert.id}
        a={alert}
        line={alert.kind === 'fee_due' ? feeNewsLine(alert.at, now) : undefined}
        feesClear={feesClear}
        isNew={fresh.has(`alert-${alert.id}`)}
        doneNow={doneNow}
        orders={orders}
        now={now}
        onGo={onGo}
        onRemove={onRemove}
      />
    );
  if (bands.length === 0) {
    // Fresh eyes (12 Dec 2026): room under the sentence, so it does not touch the next group's line.
    return (
      <div style={{ display: 'grid', gap: space.xs, paddingBottom: space.sm }}>
        <p data-testid="bell-all-done" style={{ margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.inkSecondary }}>
          {t(W.allDone)}
        </p>
      </div>
    );
  }
  // R-1007 (Design A): the gym's alerts in groups, in the board's order; an empty group is left out. A card keeps its
  // group while the panel is open (a job done here stays in place, marked Done), so nothing moves under the finger.
  return (
    <div data-testid="bell-gym-alerts" style={{ display: 'grid', gap: space.xs }}>
      {bands.map((g, i) => (
        <section key={g.band} data-band={g.band} aria-label={t(BELL_BAND_WORDS[g.band])} style={{ display: 'grid', gap: space.xs }}>
          <GroupLabel as="h3" first={first && i === 0} count={g.items.length}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: space.sm }}>
              <BandMark band={g.band} />
              {t(BELL_BAND_WORDS[g.band])}
            </span>
          </GroupLabel>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: space.xs }}>
            {g.items.map(card)}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The group's small round mark, in the group's colour (the board's alert, clock and info signs). */
function BandMark({ band }: { band: BellBand }) {
  const tone = band === 'now' ? color.criticalText : band === 'today' ? color.warning : color.inkSecondary;
  const d =
    band === 'now'
      ? 'M12 8v4M12 16h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z'
      : band === 'today'
        ? 'M12 6v6l4 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z'
        : 'M12 16v-4M12 8h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z';
  return (
    <svg aria-hidden width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={tone} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" style={{ flex: '0 0 auto' }}>
      <path d={d} />
    </svg>
  );
}

/**
 * History, folded to one row at the top of the panel; open, each line opens its page. Always there (also with 0), so
 * the first card removed with the X never pushes the list down under the finger.
 */
export function BellHistory({
  items,
  orders,
  facts,
  onGo,
}: {
  items: readonly InboxAlert[];
  orders: readonly AlertOrder[];
  /** What the panel knows beyond the alert (records, check-in numbers), so the outcome matches the page it opens. */
  facts?: HistoryFacts;
  onGo: (a: InboxAlert, route: string) => void;
}) {
  const [unfolded, setUnfolded] = useState(false);
  const listId = useId();
  const now = Date.now();
  return (
    <section aria-label={t(W.history)} data-testid="bell-history" style={{ display: 'grid', gap: space.xs, marginBottom: space.md }}>
      <button
        type="button"
        className="tap-row bell-fold"
        aria-expanded={unfolded}
        aria-controls={listId}
        onClick={() => setUnfolded(!unfolded)}
        style={{
          width: '100%',
          minHeight: TOUCH,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: space.sm,
          padding: `${space.xs}px ${space.md}px`,
          border: `1px solid ${color.border}`,
          borderRadius: radius.md,
          background: 'transparent',
          color: color.ink,
          cursor: 'pointer',
        }}
      >
        <span style={{ ...groupLabelText, display: 'flex', alignItems: 'center', gap: space.sm }}>
          {t(W.history)}
          <GroupCount n={items.length} />
        </span>
        <Chevron dir={unfolded ? 'up' : 'down'} />
      </button>
      {unfolded ? (
        <div id={listId} style={{ display: 'grid', gap: space.xs }}>
          <p data-testid="bell-history-hint" style={{ margin: 0, fontFamily: font.body, fontSize: 12, lineHeight: 1.5, color: color.inkMuted }}>
            {t(items.length === 0 ? W.historyEmpty : W.historyHint)}
          </p>
          {items.length === 0 ? null : (
          <ul data-testid="bell-history-list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: space.xs }}>
            {items.map((a) => {
              const shown = alertShown(a, orders);
              // R-687 G5 round 4: the tag says what happened (and who did it); a finished line reads as news, not an
              // order. Code review 4: the time says which time it is (done, opened, removed, or came in for news
              // nobody opened), and it is the time History is sorted by.
              const tag = a.left === 'done' && a.doneBy ? t(W.doneBy, { name: a.doneBy }) : t(historyTag(a));
              const past = historyLine(a, shown.line, facts);
              // Code review 4: the time it was dealt with ("Done 2 h ago"), the order History is sorted in.
              const when = historyWhen(a, now);
              return (
                <li key={a.id} className="bell-card" data-history-card={a.id} data-left={a.left} style={{ borderRadius: radius.md, border: `1px solid ${color.border}`, overflow: 'hidden' }}>
                  <button
                    type="button"
                    className="tap-row"
                    // R-687 (F232): a finished request whose page was Today opens where it now lives, at its person.
                    onClick={() => onGo(a, cardRoute(a, shown.route))}
                    style={{
                      width: '100%',
                      minHeight: TOUCH,
                      display: 'flex',
                      alignItems: 'center',
                      gap: space.sm,
                      textAlign: 'left',
                      cursor: 'pointer',
                      padding: `${space.sm}px ${space.sm}px ${space.sm}px ${space.md}px`,
                      border: 'none',
                      borderRadius: 0,
                      background: 'transparent',
                      color: color.ink,
                      fontFamily: font.body,
                    }}
                  >
                    <span style={{ display: 'grid', gap: 4, minWidth: 0, flex: '1 1 auto' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' }}>
                        <span data-history-tag><QuietTag text={tag} /></span>
                      </span>
                      <span data-history-line style={{ ...lineStyle, color: color.inkSecondary }}>
                        {past.line}
                      </span>
                      {/* Code review 4: what happened is its own line, in the panel's language (it was glued to the
                          server's English line, so Hinglish read half English). */}
                      {past.outcome ? (
                        <span data-history-outcome style={{ ...lineStyle, color: color.ink }}>
                          {t(past.outcome)}
                        </span>
                      ) : null}
                      <span data-history-time style={{ fontSize: 12, color: color.inkMuted }}>{t(when.words, { when: when.when })}</span>
                    </span>
                    <Chevron />
                  </button>
                </li>
              );
            })}
          </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}
