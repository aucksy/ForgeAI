/**
 * F221, check-in by location: the owner's card in Settings, under "Gym timings" (openspec checkin-by-location, D12, D14).
 *
 * The owner saves the gym's one spot: with this phone inside the gym, or as two numbers from Google Maps. Both ways ask
 * "Is this {gym}?" first. When it is on, the card counts the visits by location of 7 days, so a wrong spot shows as 0.
 * F664 (R-1424): the same card is the page of the step in "Set up your gym" (`page`, ui/screens/LocationStep.tsx). The
 * buttons come first, and the long lines are closed under "How it works" (his rule of 28 Dec 2026).
 * Owner only (Settings shows the front desk another page). Hidden until the gym's server has the calls
 * (shop/checkinSpotApi.ts), and for a gym that is not online. No position is ever written to the console.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { SUSPENDED_WORDS } from '../auth/signin';
import { t } from '../lang/lang';
import {
  CHECKIN_SPOT_WORDS as W,
  locationErrorWords,
  nearVisitsIn7Days,
  readPastedSpot,
  spotChangeDone,
  spotInIndia,
  spotMapUrl,
  spotProblem,
  spotRefusal,
  type CheckinSpotAnswer,
  type SpotChange,
} from '../logic/checkinSpot';
import { dateISOFromEpoch, formatDay } from '../logic/dates';
import { checkinSpotServer, getCheckinSpot, saveCheckinSpot, setCheckinSpotOn, spotSeenBefore, type NewSpot } from '../shop/checkinSpotApi';
import { errorText } from '../shop/logic';
import { useCrm } from '../store';
import { Redirect } from './router';
import { Button, Card, ErrorBanner, Row, SectionTitle, Sheet, TOUCH, TextField, color, font, space } from './kit';

const quiet = { margin: 0, fontFamily: font.body, fontSize: 14, color: color.inkSecondary } as const;
const small = { ...quiet, fontSize: 13, color: color.inkMuted, marginTop: space.sm } as const;

function MapLink({ lat, lng }: { lat: number; lng: number }) {
  return (
    <a
      href={spotMapUrl(lat, lng)}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="checkin-spot-map"
      style={{ display: 'inline-flex', alignItems: 'center', minHeight: TOUCH, fontFamily: font.body, fontSize: 14, color: color.accentBright }}
    >
      {t(W.map)}
    </a>
  );
}

/** The two long texts, closed until tapped (as "How is this worked out?" in ProgressView.tsx). */
function HowItWorks() {
  return (
    <details data-testid="checkin-spot-how" style={{ marginTop: space.md }}>
      <summary style={{ cursor: 'pointer', fontFamily: font.body, fontSize: 14, lineHeight: `${TOUCH - 16}px`, color: color.ink, textDecoration: 'underline', textUnderlineOffset: 3, padding: `${space.sm}px 0` }}>
        {t(W.how)}
      </summary>
      <p style={{ ...small, marginTop: 0 }}>{t(W.inTheApp)}</p>
      <p style={small}>{t(W.always)}</p>
    </details>
  );
}

/**
 * `page`: the page of the step. Its head says the title and the reason, and the card also says that it loads or could not.
 * `note`: one line of that page, directly under the two ways to set the spot (under the card, the round QR button hid it).
 */
export function CheckinSpotCard({ page = false, note }: { page?: boolean; note?: string }) {
  const { session } = useAuth();
  const { snapshot, today } = useCrm();
  const gym = snapshot.gym.name;
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const [answer, setAnswer] = useState<CheckinSpotAnswer | null>(null);
  const [notLoaded, setNotLoaded] = useState(false);
  /** This gym's server does not have check-in by location. */
  const [gone, setGone] = useState(false);
  const [finding, setFinding] = useState(false);
  /** A saved spot is being replaced: the two ways to set it show again. */
  const [again, setAgain] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  /** The spot that waits for "Yes, save". */
  const [ask, setAsk] = useState<NewSpot | null>(null);
  const [askOff, setAskOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Settings can close, or another gym can open, while the device or the server is still answering.
  const keyNow = useRef<string | null>(null);
  useEffect(() => {
    keyNow.current = key;
    return () => {
      keyNow.current = null;
    };
  }, [key]);

  const load = useCallback(async () => {
    if (!key) return;
    if (checkinSpotServer() === 'no') {
      setGone(true);
      return;
    }
    try {
      const r = await getCheckinSpot(key);
      if (keyNow.current !== key) return;
      setAnswer(r === 'missing' ? null : r);
      setGone(r === 'missing');
      setNotLoaded(false);
    } catch (e) {
      console.warn('[check-in spot] reading the spot', e);
      // A device that never had an answer cannot know if this gym's server has the calls: the card stays hidden.
      if (keyNow.current === key && (page || spotSeenBefore())) setNotLoaded(true);
    }
  }, [key, page]);

  useEffect(() => {
    setAnswer(null);
    setNotLoaded(false);
    setGone(false);
    setFinding(false);
    setAgain(false);
    setPasting(false);
    setText('');
    setPasteError(null);
    setAsk(null);
    setAskOff(false);
    setBusy(false);
    setError(null);
    void load();
  }, [load]);

  const nearN = useMemo(() => nearVisitsIn7Days(snapshot.visits, today), [snapshot.visits, today]);

  if (page && (!key || gone)) return <Redirect to="/setup" />;
  if (!key) return null;
  if (!answer && !notLoaded) {
    return page ? (
      <Card style={{ marginBottom: space.lg }}>
        <p style={quiet}>{t('Loading…')}</p>
      </Card>
    ) : null;
  }

  const findHere = () => {
    setError(null);
    if (!navigator.geolocation) {
      console.info('[check-in spot] this browser cannot give a location');
      setError(locationErrorWords(null));
      return;
    }
    const startedFor = key;
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (keyNow.current !== startedFor) return;
        setFinding(false);
        const accuracyM = Math.ceil(coords.accuracy);
        // A device in the gym that says "not in India" does not know where it is.
        if (spotProblem(accuracyM) || !spotInIndia(coords.latitude, coords.longitude)) {
          setError(W.notExact);
          return;
        }
        setAsk({ lat: coords.latitude, lng: coords.longitude, how: 'here', accuracyM });
      },
      (e) => {
        console.info('[check-in spot] the browser gave no location, code', e.code);
        if (keyNow.current !== startedFor) return;
        setFinding(false);
        setError(locationErrorWords(e.code));
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  };

  const openPaste = () => {
    setError(null);
    setPasteError(null);
    setText('');
    setPasting(true);
  };

  const readPaste = () => {
    const r = readPastedSpot(text);
    if (!r.ok) {
      setPasteError(W[r.problem]);
      return;
    }
    setPasteError(null);
    setAsk({ lat: r.lat, lng: r.lng, how: 'paste', accuracyM: null });
  };

  /** "No, go back" and the ×: back to the paste box with the typed text, or to the card. */
  const closeAsk = () => {
    setAsk(null);
    setError(null);
  };

  const closeOff = () => {
    setAskOff(false);
    setError(null);
  };

  const retry = async () => {
    setBusy(true);
    await load(); // logs its own failure, and the card then still says so
    if (keyNow.current === key) setBusy(false);
  };

  /** The change is on the server: the card shows the server's answer, and every sheet closes. */
  const showDone = (r: CheckinSpotAnswer) => {
    setAnswer(r);
    setAsk(null);
    setPasting(false);
    setAgain(false);
    setAskOff(false);
  };

  /** What the server has now, after a change with no clear answer; null when that cannot be read either. */
  const readAgain = async (): Promise<CheckinSpotAnswer | null> => {
    try {
      const r = await getCheckinSpot(key);
      return r === 'missing' ? null : r;
    } catch (e) {
      console.warn('[check-in spot] reading the spot again', e);
      return null;
    }
  };

  /** One change on the server. The answer can get lost after the save, so a failure that is no clear "no" reads once more. */
  const change = async (what: string, asked: SpotChange, run: () => Promise<CheckinSpotAnswer>) => {
    setError(null);
    setBusy(true);
    try {
      const r = await run();
      if (keyNow.current === key) showDone(r);
    } catch (e) {
      console.warn(`[ForgeErr] check-in spot: ${what}`, e);
      if (keyNow.current !== key) return;
      const refusal = spotRefusal(errorText(e));
      if (refusal === 'BRANCHES') {
        // A second branch was opened meanwhile: the card says so.
        setAnswer((cur) => ({ spot: cur?.spot ?? null, branches: true }));
        setAsk(null);
        setPasting(false);
        setAskOff(false);
      } else if (refusal) {
        setError(refusal === 'NOT_EXACT' ? W.notExact : refusal === 'BAD_SPOT' ? W.outside : SUSPENDED_WORDS);
      } else {
        const now = await readAgain();
        if (keyNow.current !== key) return;
        if (now && (now.branches || spotChangeDone(now, asked))) {
          showDone(now);
        } else {
          if (now) setAnswer(now);
          setError(W.failed);
        }
      }
    } finally {
      if (keyNow.current === key) setBusy(false);
    }
  };

  const spot = answer?.spot ?? null;
  const waysShown = !spot || (spot.on && again);
  const sheetOpen = pasting || ask !== null || askOff;

  return (
    <div data-testid="checkin-spot-card">
      <Card style={{ marginBottom: space.lg }}>
        {!page && <SectionTitle>{t(W.title)}</SectionTitle>}
        {!answer ? (
          <>
            <p style={quiet}>{t(W.notLoaded)}</p>
            <div style={{ marginTop: space.lg }}>
              <Button variant="ghost" needsInternet disabled={busy} onClick={retry} data-testid="checkin-spot-retry">
                {t(W.tryAgain)}
              </Button>
            </div>
          </>
        ) : answer.branches ? (
          <p style={quiet}>{t(W.branches)}</p>
        ) : (
          <>
            {spot ? (
              <p style={quiet}>
                {spot.on ? t(W.set, { gym, day: spot.savedAt === null ? '—' : formatDay(dateISOFromEpoch(spot.savedAt)), n: nearN }) : t(W.off)}
              </p>
            ) : (
              <>
                {!page && <p style={quiet}>{t(W.why)}</p>}
                <p style={{ ...quiet, marginTop: page ? 0 : space.sm }}>{t(W.noButton)}</p>
              </>
            )}
            {!spot && <p style={small}>{t(W.needsApp)}</p>}
            {spot && <MapLink lat={spot.lat} lng={spot.lng} />}
            {error && !sheetOpen && (
              <div style={{ marginTop: space.lg }}>
                <ErrorBanner>{t(error)}</ErrorBanner>
              </div>
            )}
            {spot && (
              <div style={{ marginTop: spot.on ? space.sm : space.lg }}>
                {spot.on ? (
                  <Row gap={space.sm}>
                    <Button
                      variant="ghost"
                      needsInternet
                      disabled={busy || finding}
                      onClick={() => {
                        setError(null);
                        setAgain(!again);
                      }}
                      data-testid="checkin-spot-again"
                    >
                      {t(W.again)}
                    </Button>
                    <Button
                      variant="quiet"
                      needsInternet
                      disabled={busy || finding}
                      onClick={() => {
                        setError(null);
                        setAskOff(true);
                      }}
                      data-testid="checkin-spot-off"
                    >
                      {t(W.turnOff)}
                    </Button>
                  </Row>
                ) : (
                  <Button needsInternet disabled={busy} onClick={() => change('turning on', { on: true }, () => setCheckinSpotOn(key, true))} data-testid="checkin-spot-on">
                    {t(W.turnOn)}
                  </Button>
                )}
              </div>
            )}
            {waysShown && (
              <div style={{ marginTop: space.lg }}>
                <p style={{ ...quiet, marginBottom: space.sm }}>{t(W.underHere)}</p>
                <Row gap={space.sm}>
                  <Button needsInternet disabled={finding || busy} onClick={findHere} data-testid="checkin-spot-here">
                    {finding ? t(W.finding) : t(W.here)}
                  </Button>
                  <Button variant="ghost" needsInternet disabled={finding || busy} onClick={openPaste} data-testid="checkin-spot-paste">
                    {t(W.paste)}
                  </Button>
                </Row>
                {note && <p style={small}>{note}</p>}
              </div>
            )}
            {spot && <p style={small}>{t(W.needsApp)}</p>}
            <HowItWorks />
          </>
        )}
      </Card>

      {pasting && !ask && (
        <Sheet
          title={t(W.paste)}
          onClose={() => setPasting(false)}
          footer={
            <Button onClick={readPaste} data-testid="checkin-spot-next">
              {t(W.next)}
            </Button>
          }
        >
          <TextField
            label={t(W.pasteLabel)}
            value={text}
            onChange={(v) => {
              setText(v);
              setPasteError(null);
            }}
            hint={t(W.pasteHint)}
            error={pasteError ? t(pasteError) : null}
          />
        </Sheet>
      )}

      {ask && (
        <Sheet
          title={t(W.ask, { gym })}
          onClose={closeAsk}
          footer={
            <>
              <Button variant="ghost" disabled={busy} onClick={closeAsk} data-testid="checkin-spot-back">
                {t(W.back)}
              </Button>
              <Button needsInternet disabled={busy} onClick={() => change('saving', ask, () => saveCheckinSpot(key, ask))} data-testid="checkin-spot-yes">
                {t(W.yes)}
              </Button>
            </>
          }
        >
          {error && <ErrorBanner>{t(error)}</ErrorBanner>}
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 15, lineHeight: 1.5, color: color.inkSecondary }}>{t(W.askDo)}</p>
          <MapLink lat={ask.lat} lng={ask.lng} />
        </Sheet>
      )}

      {askOff && (
        <Sheet
          title={t(W.offAsk)}
          onClose={closeOff}
          footer={
            <>
              <Button variant="ghost" disabled={busy} onClick={closeOff} data-testid="checkin-spot-keep">
                {t(W.keepOn)}
              </Button>
              <Button tone="danger" needsInternet disabled={busy} onClick={() => change('turning off', { on: false }, () => setCheckinSpotOn(key, false))} data-testid="checkin-spot-off-yes">
                {t(W.turnOff)}
              </Button>
            </>
          }
        >
          {error && <ErrorBanner>{t(error)}</ErrorBanner>}
          <p style={{ margin: 0, fontFamily: font.body, fontSize: 15, lineHeight: 1.5, color: color.inkSecondary }}>{t(W.offAskBody)}</p>
        </Sheet>
      )}
    </div>
  );
}
