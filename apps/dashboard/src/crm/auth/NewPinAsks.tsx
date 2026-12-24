/**
 * R-1188: the question on the panel, "Someone asks for a new PIN ... Was it you?". On every page (ui/AppShell.tsx) and
 * above the terms card (TermsGate.tsx), for the person whose login it is and for every owner of the gym business; the
 * gym server decides who sees one. It has no X: it goes when the request ends. "No" acts at once; "Yes" asks once more.
 * One card for each open request, the newest first. Nothing open = nothing drawn, not even a space.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { isDemoLocked } from '../../lib/demoLock';
import { t } from '../lang/lang';
import { startVisiblePoll } from '../logic/visiblePoll';
import { Button, ErrorBanner, Sheet, color, font, radius, space, useIsCompact } from '../ui/kit';
import { useAuth } from './AuthProvider';
import { answerLines, answerNewPin, NEW_PIN_WORDS as W, newPinAsks, waitWhen, type NewPinAnswer, type NewPinAsk } from './newPin';
import { authErrorCode, authErrorWords } from './signin';

const READ_EVERY_MS = 30_000;
/** The words after an answer stay this long. */
const SAID_MS = 15_000;

/** What the card says after an answer. */
function saidWords(a: NewPinAnswer, ask: NewPinAsk): string {
  return answerLines(a, ask.newNumberEnds !== null, ask.me)
    .map((line) => t(line, { name: ask.name }))
    .join(' ');
}

/** The first line says the news: a new number moves too, or the new PIN works already. */
function headline(ask: NewPinAsk): string {
  if (ask.ready) return ask.me ? W.askMeReady : W.askOtherReady;
  if (ask.newNumberEnds) return ask.me ? W.askMeNumber : W.askOtherNumber;
  return ask.me ? W.askMe : W.askOther;
}

const box = {
  marginBottom: space.lg,
  padding: `${space.md}px ${space.lg}px`,
  borderRadius: radius.md,
  border: `1px solid ${color.accent}`,
  background: color.accentSoft,
  fontFamily: font.body,
  fontSize: 14,
  lineHeight: '21px',
  color: color.ink,
} as const;

export function NewPinAsks() {
  const { session } = useAuth();
  const key = session?.online && !isDemoLocked() ? session.ownerKey : null;
  const [asks, setAsks] = useState<NewPinAsk[]>([]);
  const [said, setSaid] = useState<{ id: string; words: string; done: boolean }[]>([]);
  const timers = useRef<number[]>([]);
  /** Goes up with each read and each answer: an older read that comes in late is dropped. */
  const turn = useRef(0);

  const load = useCallback(async () => {
    if (!key) return;
    const mine = ++turn.current;
    try {
      const list = await newPinAsks(key);
      if (mine === turn.current) setAsks(list);
    } catch (e) {
      // Offline, or a server without 0193: an open card stays as it is.
      console.warn('[known device] the open questions could not be read; asked again', e);
    }
  }, [key]);

  useEffect(() => {
    setAsks([]); // another sign-in: never the questions of the one before
    if (!key) return;
    const stop = startVisiblePoll(load, READ_EVERY_MS);
    return () => {
      stop();
      turn.current += 1;
    };
  }, [key, load]);

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((id) => window.clearTimeout(id));
  }, []);

  if (!key || (asks.length === 0 && said.length === 0)) return null;

  const answered = (ask: NewPinAsk, a: NewPinAnswer) => {
    turn.current += 1;
    setAsks((list) => list.filter((x) => x.waitId !== ask.waitId));
    setSaid((list) => [{ id: ask.waitId, words: saidWords(a, ask), done: a.done }, ...list]);
    timers.current.push(window.setTimeout(() => setSaid((list) => list.filter((x) => x.id !== ask.waitId)), SAID_MS));
  };

  return (
    <div data-testid="new-pin-asks">
      {said.map((s) => (
        <div key={s.id} role="status" style={{ ...box, ...(s.done ? { border: `1px solid ${color.good}`, background: color.surfaceRaised } : null), fontWeight: 600 }}>
          {s.done && (
            <svg aria-hidden width={16} height={16} viewBox="0 0 16 16" fill="none" stroke={color.goodText} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: 8, verticalAlign: '-2px' }}>
              <path d="M3 8.5l3.2 3.2L13 5" />
            </svg>
          )}
          {s.words}
        </div>
      ))}
      {asks.map((ask) => (
        <AskCard key={ask.waitId} ask={ask} sessionKey={key} onAnswered={(a) => answered(ask, a)} />
      ))}
    </div>
  );
}

function AskCard({ ask, sessionKey, onAnswered }: { ask: NewPinAsk; sessionKey: string; onAnswered: (a: NewPinAnswer) => void }) {
  const compact = useIsCompact();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState<'yes' | 'no' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alone = ask.ready ? t(W.askedOnReady, { end: waitWhen(ask.endsAt) }) : t(W.startsAlone, { when: waitWhen(ask.startsAt) });

  const answer = async (yes: boolean) => {
    if (busy) return;
    setBusy(yes ? 'yes' : 'no');
    setError(null);
    try {
      onAnswered(await answerNewPin(sessionKey, ask.waitId, yes));
    } catch (e) {
      console.warn('[known device] the answer was not taken', e);
      // Not sent = nobody answered: say again what then happens by itself.
      setError(authErrorCode(e) === 'OFFLINE' ? `${t(W.notSent)} ${alone}` : authErrorWords(e));
      setBusy(null);
    }
  };

  const name = { name: ask.name };
  const asked = t(W.askedOn, { device: ask.device, time: waitWhen(ask.askedAt) });
  const strong = { fontWeight: 600 } as const;
  const p = { margin: `${space.sm}px 0 0` } as const;
  return (
    <div role="alert" data-keep-clear style={box}>
      <p style={{ margin: 0, fontFamily: font.display, fontSize: 16, fontWeight: 700 }}>{t(headline(ask), name)}</p>
      <p style={p}>{asked}</p>
      <p style={{ ...p, ...strong }}>{alone}</p>
      {ask.newNumberEnds && <p style={{ ...p, ...strong }}>{t(W.newNumber, { end: ask.newNumberEnds })}</p>}
      <p style={p}>{ask.me ? t(W.careMe) : t(W.careOther, name)}</p>
      {error && !sure && <p style={{ ...p, color: color.criticalText, fontWeight: 600 }}>{error}</p>}
      {/* Each button fills its row, at least 48 px high; on a phone they stand one under the other. */}
      <div style={{ display: 'grid', gap: space.sm, marginTop: space.md, gridAutoRows: 'minmax(48px, auto)', gridTemplateColumns: compact ? '1fr' : 'repeat(2, minmax(0, 220px))' }}>
        <Button data-testid="new-pin-no" full wrap disabled={busy !== null} onClick={() => answer(false)}>
          {busy === 'no' ? t('Please wait…') : t(W.no)}
        </Button>
        <Button
          data-testid="new-pin-yes"
          full
          wrap
          variant="ghost"
          disabled={busy !== null}
          onClick={() => {
            setError(null);
            setSure(true);
          }}
        >
          {t(W.yes)}
        </Button>
      </div>
      {sure && (
        <Sheet
          title={t(W.sureTitle)}
          onClose={() => {
            if (!busy) setSure(false);
          }}
        >
          {/* The card stands behind this sheet: who, which device and when are read here again. */}
          <div style={{ fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.ink }}>
            <p style={{ margin: 0, ...strong }}>{ask.me ? t(W.sureForMe) : t(W.sureForOther, name)}</p>
            <p style={p}>{asked}</p>
            {ask.newNumberEnds && <p style={{ ...p, ...strong }}>{t(W.newNumber, { end: ask.newNumberEnds })}</p>}
            <p style={p}>{t(ask.role === 'owner' ? W.sureOwner : W.sureStaff)}</p>
            <p style={{ ...p, ...strong }}>{ask.me ? t(W.sureMe) : t(W.sureOther, name)}</p>
          </div>
          {error && (
            <div style={{ marginTop: space.md }}>
              <ErrorBanner>{error}</ErrorBanner>
            </div>
          )}
          <div style={{ display: 'grid', gap: space.sm, marginTop: space.lg, gridAutoRows: 'minmax(48px, auto)' }}>
            {/* The strong button is the safe one. */}
            <Button data-testid="new-pin-sure-back" full disabled={busy !== null} onClick={() => setSure(false)}>
              {t('Back')}
            </Button>
            <Button data-testid="new-pin-sure-yes" full wrap variant="ghost" disabled={busy !== null} onClick={() => answer(true)}>
              {busy === 'yes' ? t('Please wait…') : t(W.yes)}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
