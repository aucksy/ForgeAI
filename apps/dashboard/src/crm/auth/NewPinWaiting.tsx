/**
 * R-1188: "Your new PIN is waiting". Shown after "Save new PIN" on a phone or computer that is new for this login:
 * when the new PIN starts, that the old one still works, and the ways to get in sooner. It asks the gym server every
 * 5 seconds while the page is in view: after a Yes it signs in by itself; when the start time has come it offers
 * "Sign in"; after a No, or when the request ended, it says so. The PIN and the key of the request stay in memory only.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { t } from '../lang/lang';
import { startVisiblePoll } from '../logic/visiblePoll';
import { Button, ErrorBanner, color, font, space } from '../ui/kit';
import { replace } from '../ui/router';
import * as authApi from './api';
import { useAuth } from './AuthProvider';
import { CallMe } from './CallMe';
import { GymPicker } from './GymPicker';
import { PickGymError, type GymChoice } from './gymPick';
import { NEW_PIN_WORDS as W, newPinState, waitSteps, waitWhen, type NewPinStatus, type WaitingPin } from './newPin';
import { useSayPinWaits } from './pinWaitShown';
import { authErrorCode, authErrorWords, OTHER_WAYS, SignInError, SUPPORT_EMAIL } from './signin';

/** What the page needs to sign in later: the number, the new PIN and the picked gym. */
export interface Waiting {
  ten: string;
  pin: string;
  gymId?: string;
  ask: WaitingPin;
}

const ASK_EVERY_MS = 5_000;

const line = { margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.ink } as const;
const title = { margin: `${space.md}px 0 0`, fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink } as const;

/** A line with our email address as a link. */
function WithEmail({ words }: { words: string }) {
  const [before, after] = words.split(SUPPORT_EMAIL);
  if (after === undefined) return <>{words}</>;
  return (
    <>
      {before}
      <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: color.accentBright, fontWeight: 600 }}>
        {SUPPORT_EMAIL}
      </a>
      {after}
    </>
  );
}

function stoppedWords(role: 'owner' | 'staff', hasOldPin: boolean): string {
  if (role === 'owner') return hasOldPin ? W.stopped : W.stoppedNoPin;
  return hasOldPin ? W.stoppedStaff : W.stoppedStaffNoPin;
}

export function NewPinWaiting({ waiting, onBack }: { waiting: Waiting; onBack: () => void }) {
  const { adopt } = useAuth();
  useSayPinWaits();
  const { ask, ten, pin, gymId } = waiting;
  const [status, setStatus] = useState<NewPinStatus>({ ...ask, state: 'waiting' });
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Sign-in got no answer: the button is there to try again. */
  const [again, setAgain] = useState(false);
  const [choices, setChoices] = useState<GymChoice[] | null>(null);
  const state = status.state;
  const role = status.role ?? ask.role;
  const hasOldPin = status.hasOldPin ?? ask.hasOldPin;
  const startsAt = status.startsAt ?? ask.startsAt;
  const endsAt = status.endsAt ?? ask.endsAt;

  const signIn = useCallback(
    async (gym?: string) => {
      setBusy(true);
      setError(null);
      setAgain(false);
      try {
        const signed = await authApi.signIn(ten, pin, gym);
        replace('/');
        adopt(signed, { online: true });
      } catch (e) {
        if (e instanceof PickGymError) {
          setChoices(e.gyms);
        } else {
          setError(authErrorWords(e));
          setAgain((e instanceof SignInError ? e.code : authErrorCode(e)) === 'OFFLINE');
        }
        setBusy(false);
      }
    },
    [adopt, ten, pin],
  );

  // Asked while the request can still change; a Yes, a No and the end are final.
  const open = state === 'waiting' || state === 'ready';
  useEffect(() => {
    if (!open) return;
    let live = true;
    const stop = startVisiblePoll(async () => {
      try {
        const s = await newPinState(ask.waitKey);
        if (!live) return;
        setOffline(false);
        setStatus(s);
      } catch (e) {
        console.warn('[known device] the state of the new PIN could not be read; asked again', e);
        if (live) setOffline(true);
      }
    }, ASK_EVERY_MS);
    return () => {
      live = false;
      stop();
    };
  }, [open, ask.waitKey]);

  // Somebody said Yes: sign in once, by itself. (After a tap on "Sign in" here, that tap is the sign-in.)
  const signed = useRef(false);
  useEffect(() => {
    if (state !== 'started' || signed.current) return;
    signed.current = true;
    void signIn(gymId);
  }, [state, signIn, gymId]);

  const back = (
    <div style={{ marginTop: space.sm }}>
      {/* Beside "Sign in" it is only words: two big buttons with almost the same name confuse. */}
      <Button data-testid="new-pin-back" variant={state === 'ready' ? 'quiet' : 'ghost'} full disabled={busy} onClick={onBack}>
        {t('Back to sign in')}
      </Button>
    </div>
  );

  if (choices) {
    return (
      <>
        <GymPicker gyms={choices} busy={busy} saved onPick={(id) => void signIn(id)} onBack={onBack} />
        {error && <ErrorBanner>{error}</ErrorBanner>}
      </>
    );
  }

  const TITLES = { waiting: W.waitTitle, ready: W.readyTitle, started: W.readyTitle, stopped: W.stoppedTitle, over: W.overTitle } as const;
  const name = t(TITLES[state]);
  return (
    <section aria-label={name} data-testid="new-pin-waiting" data-state={state}>
      <div aria-live="polite">
        <h3 style={title}>{name}</h3>
        {state === 'waiting' && (
          <>
            <p style={line}>{t(W.wait, { when: waitWhen(startsAt) })}</p>
            <p style={line}>{t(hasOldPin ? W.oldPin : W.noPin)}</p>
          </>
        )}
        {state === 'ready' && <p style={line}>{t(W.ready, { end: waitWhen(endsAt) })}</p>}
        {state === 'started' && busy && <p style={line}>{t('Please wait…')}</p>}
        {state === 'stopped' && (
          <p style={line}>{t(stoppedWords(role, hasOldPin))}</p>
        )}
        {state === 'over' && <p style={line}>{t(W.over)}</p>}
        {open && offline && (
          <p role="status" style={{ ...line, color: color.warning, fontWeight: 600 }}>
            {t(W.offline)}
          </p>
        )}
      </div>
      {state === 'waiting' && (
        <>
          <section aria-label={t(W.soonerTitle)} style={{ display: 'grid', gap: space.sm, marginTop: space.md, padding: space.md, borderRadius: 10, background: color.surfaceSunken }}>
            <h4 style={{ margin: 0, fontFamily: font.display, fontSize: 15, fontWeight: 700, color: color.ink }}>{t(W.soonerTitle)}</h4>
            {waitSteps(role, hasOldPin).map((step, i) => (
              <p key={step} style={{ ...line, margin: 0 }}>
                {i + 1}. <WithEmail words={t(step)} />
              </p>
            ))}
            {role === 'owner' && (
              <>
                <CallMe startPhone={ten} />
                <p style={{ ...line, margin: 0 }}>
                  <WithEmail words={t(OTHER_WAYS.email)} />
                </p>
              </>
            )}
          </section>
          <p style={line}>{t(W.closePage, { when: waitWhen(startsAt), end: waitWhen(endsAt) })}</p>
        </>
      )}
      {state === 'stopped' && role === 'owner' && (
        <div style={{ display: 'grid', gap: space.sm, marginTop: space.md }}>
          <CallMe startPhone={ten} />
          <p style={{ ...line, margin: 0 }}>
            <WithEmail words={t(OTHER_WAYS.email)} />
          </p>
        </div>
      )}
      {error && (
        <div style={{ marginTop: space.md }}>
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}
      {(state === 'ready' || (state === 'started' && again)) && (
        <div style={{ marginTop: space.lg }}>
          <Button
            data-testid="new-pin-sign-in"
            full
            disabled={busy}
            onClick={() => {
              signed.current = true;
              void signIn(gymId);
            }}
          >
            {busy ? t('Please wait…') : t('Sign in')}
          </Button>
        </div>
      )}
      {back}
    </section>
  );
}
