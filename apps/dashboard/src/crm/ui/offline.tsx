/**
 * Offline front desk, step 3 (owner #7, 18 Oct 2026: "keep the whole CRM working, save changes and
 * sync when the internet is back. Anything that cannot work offline is greyed out/disabled, and a
 * persistent 'Offline mode' banner tells staff only some things work").
 *
 * The banner, the "Waiting to send" mark, and the page shown instead of a page that needs the
 * internet. Every word here went through the member-words pass (24 Oct 2026).
 */
import { useState, type CSSProperties } from 'react';

import { useRole } from '../auth/AuthProvider';
import type { DeskBlocked, DeskState, HeldItem } from '../data/cloud';
import type { HeldMoney, RefusedMember, WaitingRow } from '../data/outbox';
import { dateISOFromEpoch, formatDay } from '../logic/dates';
import { PAY_NOW } from '../logic/gymState';
import { formatINR } from '../logic/money';
import { PAY_PATH } from '../logic/trial';
import { gymFullWaitsWords } from '../shop/gymFull';
import { Button, Card, EmptyState, PageHeader, Pill, color, font, space } from './kit';
import { useOffline } from './offlineContext';
import { navigate } from './router';
import { useCrm } from '../store';

/** "3 waiting to send" (things, not only payments). */
export function waitingWords(n: number): string {
  return `${n} waiting to send`;
}

/** From when the details on screen are: "7:42 pm", and on another day "25 Dec, 7:42 pm" (R-1316). PURE. */
export function detailsFrom(at: number, now: number): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date(now).toDateString() ? time : `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`;
}

/** The calm first line of the bar while offline: "Offline: 3 waiting to send." PURE. */
export function offlineHeadline(n: number): string {
  return n > 0 ? `Offline: ${waitingWords(n)}.` : 'Offline: nothing waiting to send.';
}

const savedThings = (n: number): string => `${n === 1 ? '1 thing' : `${n} things`} saved on this device`;

/** R-1363: online, and nothing can be sent for days: the reason, and what ends it (never "Sending"). PURE. */
export function blockedWords(why: 'paused' | 'plan', n: number, owner: boolean): string {
  const what = `${savedThings(n)} ${n === 1 ? 'waits' : 'wait'}:`;
  if (why === 'paused') return `${what} MettleUp has paused this gym. Everything is sent by itself when the gym is switched on again.`;
  return owner
    ? `${what} your MettleUp plan has run out. Everything is sent by itself after you pay.`
    : `${what} the gym’s MettleUp plan has run out. Everything is sent by itself after the owner pays.`;
}

/** R-1363: "Sign out of this device?" while nothing can be sent: it stays here, and who must come back. PURE. */
export function blockedSignOutWords(why: Exclude<DeskBlocked, null>, n: number): string {
  if (why === 'waits') {
    return `${savedThings(n)} cannot be sent now. The top of the page says why. If you sign out, everything stays on this device. The owner must sign in here again.`;
  }
  const [reason, when] =
    why === 'paused' ? ['MettleUp has paused this gym', 'the gym is switched on'] : ['the gym’s MettleUp plan has run out', 'the plan is paid'];
  return `${savedThings(n)} cannot be sent now, because ${reason}. If you sign out, everything stays on this device. After ${when}, sign in here again, or ask the owner to sign in here.`;
}

/** What one waiting thing is, in the desk's words ("Payment ₹1,000, receipt 2026-27/D1-0001"). PURE. */
export function waitingRowWords(row: WaitingRow): string {
  const money = row.amountP !== null ? formatINR(row.amountP) : null;
  const receipt = row.receiptNo ? `, receipt ${row.receiptNo}` : '';
  switch (row.kind) {
    case 'checkIn':
      return 'Check-in';
    case 'member':
      return 'New member';
    case 'memberEdit':
      return 'Change to details';
    case 'sale':
      return money ? `Plan sold, ${money} paid${receipt}` : 'Plan sold';
    case 'push':
      if (row.cancel) return `Cancel of receipt ${row.receiptNo ?? ''}${money ? `, ${money}` : ''} (not confirmed yet)`;
      return `Payment${money ? ` ${money}` : ''} (not confirmed yet)${receipt}`;
    default:
      return `Payment${money ? ` ${money}` : ''}${receipt}`;
  }
}

/** The tag beside a waiting thing. PURE. */
export function waitingStateWords(state: WaitingRow['state']): string {
  return state === 'held' ? 'Not sent: ask the owner' : 'Waiting to send';
}

/** "7:42 pm", or "27 Oct, 7:42 pm" when it was not today. PURE (given `now`). */
export function waitingTime(at: number, now: number): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date(now).toDateString() ? time : `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`;
}

/** "See what is waiting": everything kept on this device, oldest first (owner #7, 29 Oct 2026). */
function WaitingListView({ rows, names }: { rows: readonly WaitingRow[]; names: (memberId: string) => string }) {
  const now = Date.now();
  return (
    <ul aria-label="Waiting to send from this device" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 4 }}>
      {rows.map((r) => (
        <li key={r.id} style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center', minWidth: 0 }}>
          <span style={{ flex: '1 1 220px', minWidth: 0, overflowWrap: 'anywhere' }}>
            {waitingRowWords(r)} · {r.name ?? names(r.memberId)} · {waitingTime(r.at, now)}
          </span>
          <Pill tone="warn">{waitingStateWords(r.state)}</Pill>
        </li>
      ))}
    </ul>
  );
}

/** Beside a receipt, member or check-in made on this device and not on the server yet. */
export function WaitingPill({ id }: { id: string }) {
  const { waitingIds } = useOffline();
  if (!waitingIds.has(id)) return null;
  return <Pill tone="warn">Waiting to send</Pill>;
}

/** The day the desk did it: "23 Dec 2026". PURE. */
function takenDay(at: number): string {
  return formatDay(dateISOFromEpoch(at));
}

/**
 * R-1183: what the screens that take money say about a member's money (or plan) that is on this device and not saved.
 * Several payments become one sum. Null when there is none. PURE.
 */
export function heldMoneyWords(rows: readonly HeldMoney[], owner: boolean): string | null {
  if (rows.length === 0) return null;
  const todo = owner ? 'The bar at the top of the page shows why.' : 'Ask the owner.';
  const paid = rows.filter((r) => r.amountP > 0);
  if (paid.length === 0) {
    return `A plan was sold on ${takenDay(rows[0].at)} on this device, but it is not saved. Do not sell it again. ${todo}`;
  }
  const money = formatINR(paid.reduce((sum, r) => sum + r.amountP, 0));
  const when = paid.length === 1 ? `on ${takenDay(paid[0].at)}` : `in ${paid.length} payments`;
  return `${money} was taken ${when} on this device, but it is not saved. Do not take it or type it in again. ${todo}`;
}

/** Where a list only leads to the person (never an amount). */
export const HELD_MONEY_SHORT_WORDS = 'A payment or plan of this member is not saved. Open their page first.';

const heldLineStyle = { fontFamily: font.body, fontSize: 13, lineHeight: 1.4, color: color.warning, overflowWrap: 'anywhere', whiteSpace: 'normal', textAlign: 'left' } as const;

/** R-1183: the full line, where the desk takes money. Nothing when all of this member's money is saved. */
export function HeldMoneyLine({ memberId, style }: { memberId: string; style?: CSSProperties }) {
  const { heldMoney } = useOffline();
  const owner = useRole() === 'owner';
  const words = heldMoneyWords(heldMoney.filter((h) => h.memberId === memberId), owner);
  if (!words) return null;
  return (
    <div data-testid="held-money-line" style={{ ...heldLineStyle, ...style }}>
      {words}
    </div>
  );
}

/** R-1183: the short line with no amount, where a list only leads to the person or starts a fee message. */
export function HeldMoneyMark({ memberId, style }: { memberId: string; style?: CSSProperties }) {
  const { heldMoney } = useOffline();
  if (!heldMoney.some((h) => h.memberId === memberId)) return null;
  return (
    <span data-testid="held-money-mark" style={{ ...heldLineStyle, display: 'block', fontSize: 12, ...style }}>
      {HELD_MONEY_SHORT_WORDS}
    </span>
  );
}

/** R-1183 (D7): the typed mobile is the one of a refused new member on this device. PURE. */
export function refusedMemberWords(m: Pick<RefusedMember, 'name' | 'amountP'>): string {
  const money = m.amountP > 0 ? ` ${formatINR(m.amountP)} was taken.` : '';
  return `${m.name} with this mobile number is already on this device, but not saved.${money} Look at the bar at the top before you add them again.`;
}

/** R-1183 (D7): where a new person is added. `phone`: E.164, or null while it is not complete. A warning, never a block. */
export function RefusedMemberNote({ phone, style }: { phone: string | null; style?: CSSProperties }) {
  const { refusedMembers } = useOffline();
  const m = phone ? refusedMembers.find((r) => r.phone === phone) : undefined;
  if (!m) return null;
  return (
    <div role="note" data-testid="refused-member-note" style={{ ...heldLineStyle, ...style }}>
      {refusedMemberWords(m)}
    </div>
  );
}

type MemberHeld = Pick<HeldItem, 'memberName' | 'moneyWithIt' | 'planWithIt' | 'hasReceipt' | 'memberMissing'>;

/** "₹2,000 taken on 23 Dec 2026", or "₹2,500 taken in 2 payments". PURE. */
function moneyTaken(m: { amountP: number; at: number; n: number }): string {
  return `${formatINR(m.amountP)} taken ${m.n === 1 ? `on ${takenDay(m.at)}` : `in ${m.n} payments`}`;
}

/** The bar, on the line of a refused new member: the money that waits with them. PURE. */
export function heldMemberMoneyWords(h: MemberHeld): string | null {
  return h.moneyWithIt ? `${moneyTaken(h.moneyWithIt)} waits with this member and is not saved.` : null;
}

/** R-1207 (D19): the member may hold a paper for money that goes with this item: what to do first. Empty: no money. PURE. */
function receiptOutWords(h: MemberHeld): string {
  if (h.hasReceipt && !h.memberMissing) return ' The member may have this receipt. Tell them, or tap “Save as cancelled receipt” instead.';
  return h.moneyWithIt || h.hasReceipt ? ' The member may have a receipt for this money. Tell them first.' : '';
}

/** The question before "Yes, remove it": names everything that goes. PURE. */
export function removeHeldWords(h: MemberHeld): string {
  return `${heldGoesWords(h)}${receiptOutWords(h)}`;
}

function heldGoesWords(h: MemberHeld): string {
  if (h.moneyWithIt) {
    return `Remove ${h.memberName} from this device for good? Their plan and ${moneyTaken(h.moneyWithIt)} will be gone too. They were never saved.`;
  }
  if (h.planWithIt) return `Remove ${h.memberName} from this device for good? Their plan will be gone too. It was never saved.`;
  return 'Remove it from this device for good? It was never sent, so it will be gone.';
}

/** R-1363: a refused payment, plan or change of somebody who has a page here: the bar opens it. PURE. */
export function opensPage(h: Pick<HeldItem, 'kind' | 'onList' | 'memberMissing'>): boolean {
  return h.kind !== 'member' && h.onList && !h.memberMissing;
}

/**
 * The bar at the top of every page: while offline (what still works, how many wait), while things
 * wait or were refused, a moment after everything went ("All sent"), and the notes from sending.
 * Review SHOULD 3: a refused receipt shows here only (never in the totals); the owner saves it as a
 * cancelled receipt or removes it from this device (after a confirm).
 */
export function DeskBar({
  state,
  allSent,
  names,
  onSendAgain,
  onDismiss,
  onAction,
}: {
  state: DeskState;
  allSent: boolean;
  /** Member names by id (for the refused items). */
  names: (memberId: string) => string;
  onSendAgain: () => void;
  onDismiss: (noteId: string) => void;
  onAction: (kind: 'cancelled' | 'remove' | 'today', id: string) => Promise<void>;
}) {
  const owner = useRole() === 'owner';
  const [confirming, setConfirming] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const act =(kind: 'cancelled' | 'remove' | 'today', id: string) => {
    setFailed(null);
    setConfirming(null);
    onAction(kind, id).catch((e: unknown) => {
      console.warn('[offline desk] owner action', kind, e);
      setFailed(e instanceof Error ? e.message : 'That didn’t work. Please try again.');
    });
  };
  const at = detailsFrom(state.savedAt || state.since || Date.now(), Date.now());
  const showOffline = state.offline;
  // R-1183: what is not saved is never "waiting to send".
  const toSend = state.waiting - state.stuck;
  const sending = toSend - state.waits.length;
  // The gym's space is full: one line for all of them (the names are in "See what is waiting").
  const noSpace = state.waits.filter((w) => w.noSpace).length;
  const nameOf = (id: string) => state.heldMoney.find((h) => h.memberId === id)?.memberName ?? names(id);
  const unsentOnline = !state.offline && sending > 0;
  if (!showOffline && !unsentOnline && state.held.length === 0 && state.waits.length === 0 && state.notes.length === 0 && !allSent) return null;
  return (
    <div
      role="status"
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        background: color.surfaceSunken,
        color: color.ink,
        borderBottom: `2px solid ${showOffline || state.held.length > 0 ? color.warning : color.border}`,
        padding: '8px 16px',
        fontSize: 14,
        lineHeight: 1.4,
        fontFamily: font.body,
        display: 'grid',
        gap: 6,
      }}
    >
      {showOffline && (
        <div>
          <strong>{offlineHeadline(toSend)}</strong> No internet. Check-ins, payments and new members are saved on this
          device and sent when the internet is back. Other things wait. Details shown are from {at}.
        </div>
      )}
      {noSpace > 0 && <div data-testid="no-space-line">{gymFullWaitsWords(noSpace)}</div>}
      {state.list.length > 0 && (
        <div>
          <Button variant="quiet" onClick={() => setListOpen((o) => !o)}>
            {listOpen ? 'Hide the list' : 'See what is waiting'}
          </Button>
        </div>
      )}
      {listOpen && state.list.length > 0 && <WaitingListView rows={state.list} names={nameOf} />}
      {showOffline && !state.canPayOffline && (
        <div>Connect this device to the internet once so it can take payments offline.</div>
      )}
      {unsentOnline && (state.blocked === null || state.blocked === 'waits') && <div>Internet is back. Sending {sending} saved on this device…</div>}
      {unsentOnline && state.blocked !== null && state.blocked !== 'waits' && (
        <div data-testid="blocked-line" style={{ color: color.warning }}>
          {blockedWords(state.blocked, sending, owner)}
          {state.blocked === 'plan' && owner && (
            <>
              {' '}
              <a href={`#${PAY_PATH}`} style={{ color: color.accentBright, fontWeight: 700, textDecoration: 'underline', whiteSpace: 'nowrap' }}>
                {PAY_NOW}
              </a>
            </>
          )}
        </div>
      )}
      {allSent && !showOffline && !unsentOnline && <div>All sent. Everything saved on this device is now online.</div>}
      {failed && <div role="alert" style={{ color: color.criticalText }}>{failed}</div>}
      {state.waits.filter((w) => !w.noSpace).map((w) => (
        <div key={w.id} style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
          <span style={{ flex: '1 1 220px', minWidth: 0 }}>
            <strong>{names(w.memberId)}:</strong> {w.words}
          </span>
          {w.clockAhead && owner && (
            <Button variant="ghost" onClick={() => act('today', w.id)}>
              Send with today's date
            </Button>
          )}
        </div>
      ))}
      {state.held.map((h) => (
        <div key={h.id} style={{ display: 'grid', gap: 4 }}>
          <span style={{ color: color.warning }}>
            <strong>{h.memberName}:</strong> {h.words}
            {h.withIt > 0 ? ` ${h.withIt === 1 ? '1 more thing' : `${h.withIt} more things`} for this member wait with it.` : ''}
            {h.moneyWithIt ? ` ${heldMemberMoneyWords(h)}` : ''}
          </span>
          {(owner || opensPage(h)) && (
            <span style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm }}>
              {opensPage(h) && (
                <Button variant="ghost" data-testid="held-open-member" onClick={() => navigate(`/members/${h.memberId}`)}>
                  Open their page
                </Button>
              )}
              {owner && h.hasReceipt && !h.memberMissing && (
                <Button variant="ghost" onClick={() => act('cancelled', h.id)}>
                  Save as cancelled receipt
                </Button>
              )}
              {!owner ? null : confirming === h.id ? (
                <>
                  <span data-testid="held-remove-question">{removeHeldWords(h)}</span>
                  <Button variant="ghost" tone="danger" onClick={() => act('remove', h.id)}>
                    Yes, remove it
                  </Button>
                  <Button variant="quiet" onClick={() => setConfirming(null)}>
                    Keep it
                  </Button>
                </>
              ) : (
                <Button variant="quiet" tone="danger" onClick={() => setConfirming(h.id)}>
                  Remove from this device
                </Button>
              )}
            </span>
          )}
        </div>
      ))}
      {state.held.length > 0 && !showOffline && (
        <div>
          <Button variant="ghost" onClick={onSendAgain}>
            Try sending again
          </Button>
        </div>
      )}
      {state.notes.map((n) => (
        <div key={n.id} style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' }}>
          <span style={{ flex: '1 1 220px', minWidth: 0 }}>{n.text}</span>
          <Button variant="quiet" onClick={() => onDismiss(n.id)} ariaLabel={`OK, hide: ${n.text}`}>
            OK
          </Button>
        </div>
      ))}
    </div>
  );
}
/** Instead of a page that cannot work offline (messages, staff, branches, import, settings pages). */
export function NeedsInternetPage({ what }: { what: string }) {
  return (
    <>
      <PageHeader title={what} />
      <Card>
        <EmptyState
          title={`${what} needs the internet`}
          body="This page opens when the internet is back. Open Members to save check-ins, payments and new members now."
        />
      </Card>
    </>
  );
}

/** On Today: money taken on this device while offline that is not on the server yet. */
export function WaitingMoneyLine({ state }: { state: DeskState | null }) {
  if (!state || state.payments === 0) return null;
  return (
    <div style={{ fontFamily: font.body, fontSize: 13, color: color.warning, marginBottom: space.md }}>
      {formatINR(state.paidP)} in {state.payments === 1 ? '1 payment' : `${state.payments} payments`} taken on this device is waiting to send.
    </div>
  );
}

/**
 * R-448 (10 Nov 2026, owner "okay go ahead" to a fresh-eyes finding): "Clear this device's saved data" sat under
 * "Danger zone: these can't be undone" and read as if it could delete the gym. What it really does (unchanged):
 * deletes this device's offline copy of the gym AND anything still waiting to send from this device. The gym's
 * records on the server are never touched, and the copy downloads again the next time this device is online.
 * The words below say that, what it does NOT delete, and when to use it. PURE.
 */
export const CLEAR_DEVICE_WORDS = {
  title: 'Offline copy on this device',
  what: 'This phone or computer keeps a copy of your gym, so the desk still works when the internet is down. Clearing it deletes only that copy. Your gym’s records online stay safe, and a fresh copy downloads the next time this device is online.',
  when: 'Use it only while the internet is working, and only if this device shows old details that do not update, or if MettleUp support asks you to.',
  button: 'Clear offline copy',
  askNothingWaiting: 'Clear the offline copy on this device? Nothing is deleted from your gym’s records online.',
  yes: 'Yes, clear it',
  keep: 'Keep it',
  done: 'Offline copy cleared. Your gym’s records online are safe. A fresh copy downloads while this device is online.',
} as const;

/** R-1183 (D4): what "Clear offline copy" deletes that was never saved. */
export interface NotSaved {
  /** Payments, and their sum. */
  payments: number;
  paidP: number;
  /** Plans sold with nothing paid. */
  plans: number;
  /** Everything else that was refused: new members, changes and check-ins. */
  others: number;
}

export const NOTHING_NOT_SAVED: NotSaved = { payments: 0, paidP: 0, plans: 0, others: 0 };

/** What this device holds that the server refused, counted once each. PURE. */
export function notSavedOf(desk: Pick<DeskState, 'stuck' | 'heldMoney'>): NotSaved {
  const paid = desk.heldMoney.filter((h) => h.amountP > 0);
  return {
    payments: paid.length,
    paidP: paid.reduce((sum, h) => sum + h.amountP, 0),
    plans: desk.heldMoney.length - paid.length,
    others: desk.stuck - desk.heldMoney.length,
  };
}

/** One sentence for each kind of thing that was never saved. PURE. */
function notSavedWords(l: NotSaved): string[] {
  const goes = (n: number, one: string, many: string) => `${n === 1 ? `1 ${one} was` : `${n} ${many} were`} never saved. ${n === 1 ? 'It' : 'They'} will be gone too.`;
  return [
    ...(l.payments > 0 ? [`${formatINR(l.paidP)} in ${l.payments === 1 ? '1 payment' : `${l.payments} payments`} was never saved. It will be gone too.`] : []),
    ...(l.plans > 0 ? [goes(l.plans, 'plan with nothing paid', 'plans with nothing paid')] : []),
    ...(l.others > 0 ? [goes(l.others, 'new member, change or check-in', 'new members, changes or check-ins')] : []),
  ];
}

/**
 * The confirm when something on this device has not reached the gym's records yet: what it is, and that clearing
 * deletes it for good while everything else stays safe online. `n`: what still waits to be sent; what the server
 * refused is never called "waiting to send" (R-1183): it has its own sentences (`notSaved`). PURE.
 */
export function clearDeviceWaitingWords(n: number, payments: number, paidP: number, notSaved: NotSaved = NOTHING_NOT_SAVED): string {
  const lost = notSavedWords(notSaved);
  if (n === 0) return ['Clear the offline copy on this device?', ...lost, 'Everything else in your gym’s records stays safe online.'].join(' ');
  const money = payments > 0 ? `, including ${payments === 1 ? '1 payment' : `${payments} payments`} of ${formatINR(paidP)}` : '';
  const them = n === 1 ? 'It is' : 'They are';
  return [
    `${waitingWords(n)} from this device${money}. ${them} not in your gym’s records yet. Clearing deletes ${n === 1 ? 'it' : 'them'} for good. Everything else in your gym’s records stays safe online.`,
    ...lost,
  ].join(' ');
}

/** The confirm's red button: names what goes. PURE. */
export function clearDeviceYes(n: number): string {
  return n === 0 ? CLEAR_DEVICE_WORDS.yes : `Delete ${n === 1 ? 'it' : `all ${n}`} and clear`;
}

/**
 * Owner only (Settings -> Sign-in & data): the offline copy of the gym on this device, and anything still waiting
 * to be sent. Nothing waiting: one calm confirm. Something waiting: the confirm lists it and says it is lost.
 */
export function ClearDeviceCard() {
  const { desk, deskAction } = useCrm();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (!desk) return null;
  const n = desk.waiting;
  const clear = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await deskAction('clear');
      setDone(true);
      setAsking(false);
    } catch (e) {
      console.warn('[offline desk] clear this device', e);
      setFailed(e instanceof Error ? e.message : 'That didn’t work. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const small = { margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkSecondary } as const;
  return (
    <section aria-label={CLEAR_DEVICE_WORDS.title} style={{ display: 'grid', gap: space.sm, fontFamily: font.body, fontSize: 14 }}>
      <p style={{ margin: 0, fontFamily: font.body, fontSize: 13, fontWeight: 700, color: color.ink }}>{CLEAR_DEVICE_WORDS.title}</p>
      <p style={small}>{CLEAR_DEVICE_WORDS.what}</p>
      <p style={small}>{CLEAR_DEVICE_WORDS.when}</p>
      {done && <div role="status">{CLEAR_DEVICE_WORDS.done}</div>}
      {failed && <div role="alert" style={{ color: color.criticalText }}>{failed}</div>}
      {!asking ? (
        <span>
          {/* Red only while something would be lost (R-448). */}
          <Button variant="ghost" tone={n > 0 ? 'danger' : undefined} needsInternet={n > 0} onClick={() => setAsking(true)}>
            {CLEAR_DEVICE_WORDS.button}
          </Button>
        </span>
      ) : (
        <div role="group" aria-label={`${CLEAR_DEVICE_WORDS.button}?`} style={{ display: 'grid', gap: space.sm }}>
          <span style={n > 0 ? { color: color.criticalText, fontWeight: 600 } : undefined}>
            {n === 0 ? CLEAR_DEVICE_WORDS.askNothingWaiting : clearDeviceWaitingWords(n - desk.stuck, desk.payments, desk.paidP, notSavedOf(desk))}
          </span>
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: space.sm }}>
            <Button tone={n > 0 ? 'danger' : undefined} disabled={busy} onClick={() => void clear()}>
              {clearDeviceYes(n)}
            </Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              {CLEAR_DEVICE_WORDS.keep}
            </Button>
          </span>
        </div>
      )}
    </section>
  );
}