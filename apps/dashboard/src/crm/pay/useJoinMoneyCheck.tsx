/**
 * R-1360: the check before "Make member" (Today) and "Add as member" (Enquiries) for a person who joined online: the button
 * says "Checking…", then the form opens, the row shows "Approve", or one sheet asks (ui/JoinMoneySheet.tsx). The rules are in
 * joinMoneyStep.ts. An answer of an older tap, or after the page is left, changes nothing.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { t } from '../lang/lang';
import { firstName } from '../logic/decline';
import { JOIN_MONEY_WORDS } from '../logic/joinPay';
import type { Enquiry } from '../types';
import { JoinMoneySheet, type JoinMoneySheetKind } from '../ui/JoinMoneySheet';
import { askRow, formIsOpen } from '../ui/openRequest';
import { navigate } from '../ui/router';
import { closeAfterAll, heldMoneyStep, joinMoneyStep, type JoinMoneyAnswer } from './joinMoneyStep';
import { cancelRequest, type JoinPay } from './payApi';

/**
 * `unchecked`: the desk goes on although they may have paid online. The form then never says "They have not paid yet", and
 * calls it after the save, so that a payment that is still open is closed.
 */
export type Unchecked = (() => void) | undefined;
type Go = (unchecked: Unchecked) => void;

export function useJoinMoneyCheck(o: {
  /** Where the desk is: on Today the row itself has "Approve". */
  place: 'today' | 'enquiries';
  /** The gym key; null when this gym takes no online payments for sure. */
  key: string | null;
  /** Join payments are held (useJoinPayHeld). */
  held: boolean;
  /** The screen's list, and its own reading of it (which draws the rows again); with a request: that person is asked about first. */
  pays: readonly JoinPay[];
  load: (enquiryId?: string) => Promise<readonly JoinPay[] | null>;
  /** Close the member form: the person paid, so the way is "Approve". */
  leave: () => void;
  /** One line for the desk, or null to clear it. */
  tell: (message: string | null) => void;
}): { busyId: string | null; tap: (enquiry: Enquiry, go: Go) => void; sheet: ReactNode } {
  const live = useRef(o);
  live.current = o;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ enquiry: Enquiry; go: Go; kind: JoinMoneySheetKind; again: boolean; checking: boolean } | null>(null);
  /** The tap that counts. 0 = none runs. */
  const turn = useRef(0);
  /** The tap whose desk went on without an answer; its form is open and not saved. Money that comes in now is told on top of it. */
  const wentOn = useRef(0);
  const running = useRef(false);
  useEffect(
    () => () => {
      turn.current += 1;
    },
    [],
  );

  const find = async (enquiryId: string, late: (answer: JoinMoneyAnswer) => void): Promise<JoinMoneyAnswer> => {
    const { key, held, pays, load } = live.current;
    if (!key) return 'go';
    let closed = false;
    const close = (id: string) => {
      closed = true;
      return cancelRequest(key, id);
    };
    try {
      return held ? await heldMoneyStep(enquiryId, pays, close) : await joinMoneyStep({ enquiryId, load: () => load(enquiryId), close, late });
    } finally {
      // With the person: a silent payment company then stays "we could not check" on the row.
      if (closed) void load(enquiryId);
    }
  };

  const settle = (enquiry: Enquiry, go: Go, answer: JoinMoneyAnswer, again: boolean) => {
    const { place, tell } = live.current;
    const sheet = (kind: JoinMoneySheetKind) => setAsk({ enquiry, go, kind, again, checking: false });
    // R-1415: the desk opened another form while the payments were read: it is not covered. The row says "Make member" again.
    const busyElsewhere = place === 'today' && !again && formIsOpen();
    if (answer === 'unsure') return busyElsewhere ? undefined : sheet('unsure');
    if (answer === 'says' && place === 'enquiries') return sheet('says');
    if (answer === 'paid' && place === 'enquiries') return sheet('paid');
    setAsk(null);
    if (answer === 'failed') return tell(t('Could not check their online payment. Check your internet and try again.'));
    if (place === 'today' && (answer === 'paid' || answer === 'test')) return tell(t('{name} has just paid online. Tap Approve instead.', { name: enquiry.name }));
    if (place === 'today' && answer === 'says') return tell(t(JOIN_MONEY_WORDS.saysToday, { name: enquiry.name }));
    return busyElsewhere ? undefined : go(undefined);
  };
  /** The company was slow: money that came in is told also when the question stands already. */
  const lateFor = (mine: number, enquiry: Enquiry, go: Go) => (answer: JoinMoneyAnswer) => {
    if (answer !== 'paid') return;
    if (wentOn.current === mine) setAsk({ enquiry, go, kind: 'paid', again: false, checking: false });
    else if (turn.current === mine) settle(enquiry, go, answer, false);
  };

  const tap = useCallback((enquiry: Enquiry, go: Go) => {
    if (running.current) return;
    live.current.tell(null);
    wentOn.current = 0;
    // Held: Enquiries opens the form at once, as it always did. Not for a person with an online payment from before.
    const theirs = live.current.pays.some((p) => p.kind === 'join' && p.ref === enquiry.id && p.provider);
    if (!live.current.key || (live.current.held && live.current.place === 'enquiries' && !theirs)) return go(undefined);
    running.current = true;
    turn.current += 1;
    const mine = turn.current;
    setBusyId(enquiry.id);
    void find(enquiry.id, lateFor(mine, enquiry, go)).then((answer) => {
      running.current = false;
      if (turn.current !== mine) return;
      setBusyId(null);
      settle(enquiry, go, answer, false);
    });
    // `find` and `settle` read `live`, so this never goes stale.
  }, []);

  const checkAgain = () => {
    if (!ask || running.current) return;
    running.current = true;
    turn.current += 1;
    const mine = turn.current;
    setAsk({ ...ask, checking: true });
    void find(ask.enquiry.id, lateFor(mine, ask.enquiry, ask.go)).then((answer) => {
      running.current = false;
      if (turn.current === mine) settle(ask.enquiry, ask.go, answer, true);
    });
  };
  const close = () => {
    turn.current += 1;
    setAsk(null);
  };

  const sheet = ask ? (
    <JoinMoneySheet
      name={firstName(ask.enquiry.name)}
      kind={ask.kind}
      checking={ask.checking}
      again={ask.again}
      onAgain={checkAgain}
      onToday={() => {
        close();
        wentOn.current = 0;
        live.current.leave();
        navigate('/');
        askRow('online-join', ask.enquiry.id);
      }}
      onGo={() => {
        const { go, enquiry } = ask;
        const mine = turn.current;
        close();
        wentOn.current = mine;
        const { key, load } = live.current;
        go(() => {
          wentOn.current = 0;
          if (key) void closeAfterAll(enquiry.id, () => load(enquiry.id), (id) => cancelRequest(key, id));
        });
      }}
      onClose={close}
    />
  ) : null;
  return { busyId, tap, sheet };
}
