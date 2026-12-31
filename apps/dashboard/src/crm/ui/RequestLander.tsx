/**
 * R-1124 (F469): Today, opened at one request (ui/openRequest.ts askRequest). The person's row is brought on screen and
 * ringed (landOn.ts), and a join request's own form opens (JoinedOnlineCard `open`), or the Add member form of a clean
 * desk request (F478, DeskAskCard `open`). A line of "Needs you" asks here too (askRow). Opening never answers a request.
 * A request not in the panel yet is read fresh first (the same reads as the top bar's Refresh); only then does a small
 * card say that it is finished, cannot be found, could not be read, or that there is no internet, each with a next step.
 * A form that is open already is left alone: the landing waits until it closes, and then only shows the row. The PIN
 * question after a sign-in is no such form (R-1189): after it the request's form opens.
 * Rules and words: logic/openRequest.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { alertPerson, historyLine, INBOX_WORDS } from '../logic/alertInbox';
import { freshAt } from '../logic/freshness';
import { alertShown } from '../logic/gymAlerts';
import { donePage, findRequest, finishedLine, findRow, requestIdOf, REQUEST_WORDS as W } from '../logic/openRequest';
import { slotOfAnchor, type SlotKind } from '../logic/todayCalm';
import { useCrm } from '../store';
import { pathFromHash } from './addressChanges';
import { Button, Card, Row, color, font, space } from './kit';
import { HANDS, landOn, ringRow } from './landOn';
import { useNeedsYou } from './NeedsYou';
import { useOffline } from './offlineContext';
import { askRequest, askRow, endRequest, formIsOpen, pinPromptIsOpen, useAskedRequest, type AskedRequest, type JoinToOpen } from './openRequest';
import { navigate, replace } from './router';

/** How long a fresh read may take before the card says what is known, and how long a found row may take to be drawn. */
const READ_MS = 10_000;
/**
 * A row this browser already has waits this long for the gym's records of now: another desk may have finished it. This is
 * for a check-in number and a pause or renew request: that person often stands at the door, and no form opens for them.
 */
const FRESH_MS = 3_000;
/** R-1189 (D6): a request to join or to be added waits longer, because its form opens only on fresh records (a slow phone). */
const JOIN_MS = 8_000;
/** After this long a wait says "Opening the request…". */
const SLOW_MS = 600;
const LOOK_MS = 100;
const DRAW_LOOKS = 30;

/** `onShow` (F592): the join request that is asked for, as soon as it is found: its card draws the row of a later day too. */
export function RequestLander({
  request,
  onShow,
  onJoin,
  onDesk,
  onPlace,
}: {
  request?: string;
  onShow: (j: JoinToOpen) => void;
  /** null: a newer ask came, so a form that still waits for an answer must not open any more. */
  onJoin: (j: JoinToOpen | null) => void;
  onDesk: (j: JoinToOpen | null) => void;
  /** F658: the card this request stands in, as soon as it is known: Today opens it, so the row can be drawn and found. */
  onPlace: (slot: SlotKind) => void;
}) {
  const asked = useAskedRequest();
  const { snapshot, refreshNow } = useCrm();
  const { alerts, inbox, linkRows, planRows, refreshAll } = useNeedsYou();
  const { offline } = useOffline();
  // A gym kept only in this browser (the demo gym) has no server to read again: what it shows is what is true now.
  const local = useAuth().session?.online !== true;
  // The ask whose fresh read has ended, and whether the server answered; the ask whose row was never drawn.
  const [read, setRead] = useState<{ ask: AskedRequest; ok: boolean } | null>(null);
  // The ask that may land now: the records are fresh, or (`sure` false) they did not come in time.
  const [settled, setSettled] = useState<{ ask: AskedRequest; sure: boolean } | null>(null);
  // R-1189: the ask that has waited FRESH_MS: enough for a check-in number and a pause or renew request.
  const [early, setEarly] = useState<AskedRequest | null>(null);
  const [slow, setSlow] = useState<AskedRequest | null>(null);
  const [undrawn, setUndrawn] = useState<AskedRequest | null>(null);
  const live = useRef({ refreshNow, refreshAll, offline, onShow, onJoin, onDesk, onPlace });
  live.current = { refreshNow, refreshAll, offline, onShow, onJoin, onDesk, onPlace };
  const undo = useRef<(() => void) | null>(null);

  // The address of a push alert: the same ask, and "/" in the address, so Refresh and Back never open it again.
  useEffect(() => {
    if (request === undefined) return;
    const id = requestIdOf(`/request/${request}`);
    if (id) askRequest(id);
    replace('/');
  }, [request]);

  // Leaving Today ends the ask: coming back never opens an old request. (Drawn again while Today is still the page, the
  // ask stays.)
  const askedNow = useRef(asked);
  askedNow.current = asked;
  useEffect(
    () => () => {
      undo.current?.();
      if (askedNow.current && pathFromHash(window.location.hash) !== '/') endRequest(askedNow.current);
    },
    [],
  );

  const found = useMemo(
    () => {
      if (!asked) return null;
      const known = { alerts: inbox ? [...inbox.open, ...inbox.history] : alerts, enquiries: snapshot.enquiries, links: linkRows, plans: planRows };
      return asked.row ? findRow(asked.row, known) : findRequest(asked.id, known);
    },
    [asked, inbox, alerts, snapshot.enquiries, linkRows, planRows],
  );
  // Check-in numbers and pause or renewal requests come with the lists, not with the gym's records: they wait for both.
  const askedKind = asked?.row?.kind ?? (inbox ? [...inbox.open, ...inbox.history] : alerts).find((a) => a.id === asked?.id)?.kind;
  const inLists = useRef(false);
  inLists.current = askedKind !== undefined && ['phone-link', 'plan-request', 'phone_link', 'plan_request'].includes(askedKind);
  const rowId = found?.state === 'open' && undrawn !== asked ? found.rowId : null;
  const join = found?.state === 'open' && found.join;
  const desk = found?.state === 'open' && found.desk === true;
  const onlyToday = found?.state === 'today';
  useEffect(() => {
    if (asked && rowId && join) live.current.onShow({ id: rowId, at: Date.now() });
  }, [asked, rowId, join]);

  const listAnchor = found?.state === 'list' ? found.anchor : null;
  const slot: SlotKind | null = rowId ? (join ? 'online-join' : desk ? 'desk-ask' : askedKind === 'phone-link' || askedKind === 'phone_link' ? 'phone-link' : 'plan-request') : listAnchor ? slotOfAnchor(listAnchor) : null;
  // The ask and the card that Today opened for it. A card that is still closed hides the form that opens in it.
  const placedFor = useRef<{ ask: AskedRequest; slot: SlotKind } | null>(null);
  // Never while a form is open: it stands in the card of another line, and that card would close with what is typed in it.
  useEffect(() => {
    if (!asked || !slot || formIsOpen()) return;
    placedFor.current = { ask: asked, slot };
    live.current.onPlace(slot);
  }, [asked, slot]);

  // R-1415: two alerts, one after the other: the newest tap wins. The form of the older one may still wait for the state of
  // the online payments, and it would open over the request of the second alert.
  useEffect(() => {
    if (!asked) return;
    live.current.onJoin(null);
    live.current.onDesk(null);
  }, [asked]);

  // The desk touched the page after the tap: from then on nothing scrolls, takes the keyboard or opens by itself.
  const touched = useRef(false);
  useEffect(() => {
    if (!asked) return undefined;
    touched.current = false;
    const mark = (e: Event) => {
      // R-1189: a tap in the PIN question after a sign-in is not the desk doing something else.
      // Nor is work inside an open form: when that form closes, the page still goes to the asked row (R-1189 pictures: Ravi's
      // outlined row was above the screen, and Neha's "Make member" stood under the thumb).
      if (e.target instanceof Element && e.target.closest('[data-pin-prompt], [aria-modal="true"]')) return;
      touched.current = true;
    };
    for (const e of HANDS) window.addEventListener(e, mark, { capture: true, passive: true });
    return () => {
      for (const e of HANDS) window.removeEventListener(e, mark, true);
    };
  }, [asked]);

  // Every ask reads again first: a request this browser does not have yet, or one another desk finished a moment ago.
  useEffect(() => {
    if (!asked || offline) return undefined;
    if (local) {
      setSettled({ ask: asked, sure: true });
      setRead({ ask: asked, ok: true });
      return undefined;
    }
    let on = true;
    let late = false;
    const start = Date.now();
    const pause = (ms: number) => new Promise((r) => window.setTimeout(r, ms));
    const timers = [
      window.setTimeout(() => setSlow(asked), SLOW_MS),
      window.setTimeout(() => setEarly(asked), FRESH_MS),
      window.setTimeout(() => setSettled((s) => (s?.ask === asked ? s : { ask: asked, sure: false })), JOIN_MS),
      window.setTimeout(() => {
        late = true;
        setRead((r) => (r?.ask === asked ? r : { ask: asked, ok: false }));
      }, READ_MS),
    ];
    // The records, then the lists of the bell and of Today; both marked by freshness.ts when a read worked.
    const until = async (source: 'records' | 'needs', get: () => Promise<unknown>) => {
      while (on && !late) {
        await get().catch((e: unknown) => console.warn('[ForgeErr] open request: reading again', e));
        if ((freshAt(source) ?? -1) >= start) break;
        await pause(1_000);
      }
      // One look later, so what was read is drawn first.
      await pause(LOOK_MS);
    };
    const lists = until('needs', () => live.current.refreshAll());
    const records = until('records', () => live.current.refreshNow()).then(async () => {
      if (inLists.current) await lists;
      if (on && !late) setSettled({ ask: asked, sure: true });
    });
    void Promise.all([records, lists]).then(() => {
      if (on && !late) setRead({ ask: asked, ok: true });
    });
    return () => {
      on = false;
      for (const x of timers) window.clearTimeout(x);
    };
  }, [asked, offline, local]);

  const readOk = read !== null && read.ask === asked && read.ok;
  const mayLand = offline || (settled !== null && settled.ask === asked) || (early !== null && early === asked && inLists.current);
  const sure = settled !== null && settled.ask === asked && settled.sure;
  // Waiting, but not sure which one: its section, with no ring and no form.
  const anchor = found?.state === 'list' && readOk ? found.anchor : null;

  const sureRef = useRef(sure);
  sureRef.current = sure;
  // The ask whose card already said how it ended.
  const told = useRef<AskedRequest | null>(null);

  // Found: land on the row, ring it, and give a join request or a desk request to its card. Then the ask is over.
  useEffect(() => {
    if (!asked) return undefined;
    if (onlyToday) {
      endRequest(asked);
      return undefined;
    }
    if ((!rowId && !anchor) || !mayLand) return undefined;
    let looks = 0;
    let waited = false;
    // A form is open, or was open when the request was found (also the PIN question): the line of this alert is not open yet.
    let placed = !formIsOpen() && placedFor.current?.ask === asked && placedFor.current.slot === slot;
    let timer: number | undefined;
    const look = () => {
      if (formIsOpen()) {
        if (!pinPromptIsOpen()) waited = true;
        placed = false; // the open form has its own line open: the line of this alert opens after it
        timer = window.setTimeout(look, 3 * LOOK_MS);
        return;
      }
      // The form is closed now: its line may still be the open one. One look later the row is on the page.
      if (!placed && slot) {
        placed = true;
        placedFor.current = { ask: asked, slot };
        live.current.onPlace(slot);
        timer = window.setTimeout(look, LOOK_MS);
        return;
      }
      const place = rowId
        ? Array.from(document.querySelectorAll<HTMLElement>('[data-request-row]')).find((el) => el.dataset.requestRow === rowId)
        : document.getElementById(anchor as string);
      if (place) {
        undo.current?.();
        // Found late, after the card said it could not be, or while the desk works: only the ring, nothing moves.
        const quiet = touched.current || told.current === asked;
        const stop = quiet ? () => undefined : landOn(place, null);
        const unring = rowId ? ringRow(place) : () => undefined;
        undo.current = () => {
          stop();
          unring();
        };
        if (rowId && !quiet) place.focus({ preventScroll: true });
        // A form opens only on records read after the tap (another desk may have finished this person).
        if (rowId && !waited && !quiet && sureRef.current) {
          if (join) live.current.onJoin({ id: rowId, at: Date.now() });
          else if (desk) live.current.onDesk({ id: rowId, at: Date.now() });
        }
        endRequest(asked);
        return;
      }
      looks += 1;
      if (looks < DRAW_LOOKS) timer = window.setTimeout(look, LOOK_MS);
      else setUndrawn(asked);
    };
    timer = window.setTimeout(look, 0);
    return () => window.clearTimeout(timer);
  }, [asked, rowId, anchor, slot, join, desk, onlyToday, mayLand]);

  // The card is at the top of the page: a tap made further down must not leave it out of sight.
  const box = useRef<HTMLDivElement>(null);
  const waiting = Boolean(rowId) && !mayLand && slow === asked;
  const shown = Boolean(asked && !anchor && !onlyToday && (!rowId || waiting));
  const ended = shown && !rowId && (offline || (read !== null && read.ask === asked));
  useEffect(() => {
    if (ended) told.current = asked;
  }, [ended, asked]);
  useEffect(() => {
    return shown && box.current && !formIsOpen() ? landOn(box.current, null) : undefined;
  }, [shown, asked]);

  if (!asked || !found || !shown) return null;
  const again = () => (asked.row ? askRow(asked.row.kind, asked.row.id) : askRequest(asked.id));
  // The card's own way out ends the ask at the tap: a quick Back found the old card again while Today was still drawn.
  const leave = (to: string) => {
    navigate(to);
    endRequest(asked);
  };
  const close = (
    <Button variant="ghost" data-testid="request-card-close" onClick={() => endRequest(asked)}>
      {t(W.close)}
    </Button>
  );
  const line = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.ink, overflowWrap: 'anywhere' } as const;
  const rowAsked = asked.row;
  const whose = finishedLine(found.state === 'done' ? alertPerson(found.alert) : rowAsked ? snapshot.enquiries.find((e) => e.id === rowAsked.id)?.name : null);
  let body;
  if (!ended) {
    body = <p style={line}>{t(W.opening)}</p>;
  } else if (found.state === 'done') {
    const a = { ...found.alert, needs: 'action' as const, done: true, doneHow: found.how };
    const said = historyLine(a, alertShown(found.alert).line, {
      enquiries: snapshot.enquiries,
      members: snapshot.members,
      memberships: snapshot.memberships,
      phoneLinks: linkRows,
    });
    const page = donePage(found.alert, found.how);
    body = (
      <>
        <p style={{ ...line, fontWeight: 700 }}>{t(whose.words, whose.values)}</p>
        <p style={line}>{said.line}</p>
        {said.outcome ? <p style={line}>{t(said.outcome)}</p> : null}
        {found.by ? <p style={{ ...line, fontSize: 13, color: color.inkSecondary }}>{t(INBOX_WORDS.doneBy, { name: found.by })}</p> : null}
        <Row gap={space.sm}>
          <Button data-testid="request-card-go" onClick={() => leave(page)}>
            {t(page.startsWith('/enquiries') ? W.openEnquiries : W.openMembers)}
          </Button>
          {close}
        </Row>
      </>
    );
  } else if (asked.row && readOk && !offline) {
    // A line of "Needs you" showed this row a moment ago, and the fresh lists no longer have it: somebody answered it.
    // A pause, a renewal or a check-in number belongs to a member, so its next step is Members.
    body = (
      <>
        <p style={{ ...line, fontWeight: 700 }}>{t(whose.words, whose.values)}</p>
        <Row gap={space.sm}>
          <Button data-testid="request-card-go" onClick={() => leave(inLists.current ? '/members' : '/enquiries')}>
            {t(inLists.current ? W.openMembers : W.openEnquiries)}
          </Button>
          {close}
        </Row>
      </>
    );
  } else {
    body = (
      <>
        <p style={line}>{t(offline ? W.offline : readOk ? W.none : W.failed)}</p>
        <Row gap={space.sm}>
          <Button data-testid="request-card-again" onClick={again}>
            {t(W.tryAgain)}
          </Button>
          {offline ? null : (
            <Button variant="ghost" data-testid="request-card-go" onClick={() => leave('/enquiries')}>
              {t(W.openEnquiries)}
            </Button>
          )}
          {close}
        </Row>
      </>
    );
  }
  return (
    <div ref={box} data-testid="request-card" role="status">
      <Card style={{ marginBottom: space.lg }}>
        <div style={{ display: 'grid', gap: space.sm }}>{body}</div>
      </Card>
    </div>
  );
}
