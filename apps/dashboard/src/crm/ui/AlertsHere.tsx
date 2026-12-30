/**
 * Today and the alerts of this phone or computer (moved out of NeedsYou.tsx with F658, R-1415): the loud line when nobody
 * at the gym gets alerts (R-1200), and the quiet last row of "Needs you" when only this device is silent (R-1097 1b E23).
 * One state for both, so what the desk just turned on is said once.
 */
import { useState, useSyncExternalStore } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { t } from '../lang/lang';
import { usePushLost } from '../logic/pushKeepAlive';
import { NEEDS_WORDS as W } from '../logic/needsYou';
import { PUSH_WORDS } from '../logic/webPush';
import { browserPushSupport, turnOnPush } from '../shop/webPushApi';
import { useCrm } from '../store';
import { alertSound } from './alertSound';
import { Button, color, font, radius, space } from './kit';
import { canNotify, chime, useNeedsYou } from './NeedsYou';

type AlertState = 'none' | 'default' | 'granted' | 'denied';

function alertState(): AlertState {
  return canNotify() ? (Notification.permission as AlertState) : 'none';
}

export interface AlertsHere {
  /** No phone or computer of the gym gets alerts. */
  nobody: boolean;
  elsewhere: boolean;
  gymName: string;
  alerts: AlertState;
  lost: ReturnType<typeof usePushLost>;
  lostOn: boolean;
  busy: boolean;
  note: string | null;
  soundBlocked: boolean;
  turnOn: () => Promise<void>;
  turnOnAgain: () => Promise<void>;
}

export function useAlertsHere(): AlertsHere {
  const { devices, elsewhere, readSettings } = useNeedsYou();
  const gymName = useCrm().snapshot.gym.name;
  const { session } = useAuth();
  const key = session?.online ? (session.ownerKey ?? null) : null;
  const [alerts, setAlerts] = useState<AlertState>(alertState);
  // R-1097 1b (E23): a device where this sign-in turned alerts on, now blocked or failing to save (logic/pushKeepAlive).
  const lost = usePushLost(key, session?.gymId ?? null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Turned on again from here: say so once ("Alerts are on for this device.") instead of the row just vanishing.
  const [lostOn, setLostOn] = useState(false);
  // R-1207: a new request came, but the browser played no sound: nobody has tapped on this page yet.
  const soundBlocked = useSyncExternalStore(alertSound.subscribe, alertSound.blocked, () => false);

  const turnOn = async () => {
    try {
      const answer = await Notification.requestPermission();
      setAlerts(answer as AlertState);
      if (answer === 'granted') {
        chime();
        // R-506 (0076): the same yes also brings alerts with the admin app closed (quietly nothing before 0076).
        if (key) void turnOnPush(key).then((r) => readSettings(r === 'on')).catch((e: unknown) => console.warn('[needs] alerts with the app closed not turned on', e));
      }
    } catch (e) {
      console.warn('[needs] alerts permission not asked', e);
      setAlerts(alertState());
    }
  };

  // E23: "Turn on alerts on this device" again, the same call as the alerts card (it sets the marker anew on success).
  const turnOnAgain = async () => {
    if (!key) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await turnOnPush(key);
      setAlerts(alertState());
      setLostOn(r === 'on');
      if (r === 'on') void readSettings(true);
      else setNote(r === 'blocked' ? PUSH_WORDS.blocked : PUSH_WORDS.failed);
    } catch (e) {
      console.warn('[needs] alerts on this device not turned on again', e);
      setNote(PUSH_WORDS.failed);
    } finally {
      setBusy(false);
    }
  };

  return { nobody: devices === 0, elsewhere, gymName, alerts, lost, lostOn, busy, note, soundBlocked, turnOn, turnOnAgain };
}

const small = { margin: 0, fontFamily: font.body, fontSize: 13, lineHeight: 1.5, color: color.inkSecondary } as const;

/** R-1200: "No phone or computer of your gym gets alerts now.", with what this device can do about it. */
export function NobodyToldStrip({ here }: { here: AlertsHere }) {
  if (!here.nobody) return null;
  const support = browserPushSupport();
  const cannot = here.elsewhere
    ? t(PUSH_WORDS.elsewhere)
    : support === 'iphone-install'
      ? t(PUSH_WORDS.iphone)
      : support === 'no'
        ? t(PUSH_WORDS.noSupport)
        : here.alerts === 'denied'
          ? t(PUSH_WORDS.blocked)
          : null;
  return (
    <div
      data-testid="needs-nobody-told"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: `${space.sm}px ${space.lg}px`,
        marginBottom: space.lg,
        padding: `${space.md}px ${space.lg}px`,
        borderRadius: radius.md,
        border: `1px solid ${color.accent}`,
        background: color.accentSoft,
      }}
    >
      <div style={{ flex: '1 1 240px', minWidth: 0, display: 'grid', gap: space.xs }}>
        <p style={{ ...small, fontSize: 14, color: color.ink }}>{here.elsewhere ? t(PUSH_WORDS.nobodyToldAt, { gym: here.gymName }) : t(PUSH_WORDS.nobodyTold)}</p>
        {cannot !== null || here.note ? <p style={small}>{cannot ?? t(here.note ?? '')}</p> : null}
      </div>
      {cannot === null ? (
        <Button variant="ghost" data-testid="nobody-turn-on" disabled={here.busy} needsInternet onClick={() => here.turnOnAgain()}>
          {t(PUSH_WORDS.turnOn)}
        </Button>
      ) : null}
    </div>
  );
}

/** The last row of "Needs you", only when this device is silent or was just turned on. */
export function AlertsRow({ here }: { here: AlertsHere }) {
  const again = here.lost === 'off';
  const words = here.nobody
    ? null
    : here.lost === 'blocked'
      ? t(PUSH_WORDS.blocked)
      : again
        ? t(PUSH_WORDS.off)
        : here.lostOn
          ? t(PUSH_WORDS.on)
          : here.alerts === 'default'
            ? t('Alerts are off on this device.')
            : here.alerts === 'denied'
              ? t(W.alertsBlocked)
              : null;
  if (words === null && !here.soundBlocked) return null;
  return (
    <div data-testid="needs-alerts-row" style={{ borderTop: `1px solid ${color.border}`, paddingTop: space.sm, display: 'grid', gap: space.xs }}>
      {here.soundBlocked ? (
        <p role="status" data-testid="needs-sound-blocked" style={small}>
          {t('Tap anywhere on this page to turn the alert sound on.')}
        </p>
      ) : null}
      {words !== null ? (
        <div data-push-lost={here.nobody || !here.lost ? undefined : here.lost} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: `0 ${space.md}px` }}>
          {/* On a very narrow phone the button goes under the words. */}
          <div style={{ flex: '1 1 110px', minWidth: 0 }}>
            <p style={small}>{words}</p>
            {again && here.note ? <p style={small}>{t(here.note)}</p> : null}
          </div>
          {again ? (
            <Button variant="ghost" data-testid="needs-push-turn-on" disabled={here.busy} needsInternet onClick={() => here.turnOnAgain()}>
              {t(PUSH_WORDS.turnOn)}
            </Button>
          ) : !here.lost && !here.lostOn && here.alerts === 'default' ? (
            <Button variant="quiet" data-testid="needs-alerts-turn-on" onClick={() => here.turnOn()}>
              {t(W.alertsButton)}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
