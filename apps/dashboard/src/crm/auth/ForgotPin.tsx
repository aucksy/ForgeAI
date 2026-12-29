/**
 * F187 (R-383): "Forgot your PIN?" by WhatsApp. Two steps on one card:
 *  1. Your mobile number -> "Send code on WhatsApp". The answer is the same for every number ("If this
 *     number has an account, a code is on its way"), so nobody learns who has an account.
 *  2. The 6-digit code + a new PIN (twice) -> "Set new PIN and sign in": the Worker checks the code and gives
 *     a proof, the gym server checks the proof and sets the PIN (0061), then the normal sign-in runs.
 * Shown only while the WhatsApp way is switched on (usePhoneCodeAvailable); otherwise Sign in keeps its
 * old "ask your gym owner" words.
 *
 * 8 Nov 2026: while "Verify with WhatsApp" is on (mode 'inbound', WhatsAppVerify.tsx) the card is: the number ->
 * the green button -> the person sends us one WhatsApp message -> "Number checked" -> a new PIN. The code form
 * stays for the old way, hidden while inbound is on.
 *
 * R-1188 (0193): on a phone or computer that is new for the login the new PIN waits: both forms then show
 * NewPinWaiting.tsx in place of signing in.
 */

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { mobileInput } from '@forgeai/theme';

import { t } from '../lang/lang';
import { Button, ErrorBanner, TextField, color, font, space, useIsCompact } from '../ui/kit';
import { homeAfterSignIn } from '../ui/openRequest';
import * as authApi from './api';
import { useAuth } from './AuthProvider';
import { CallMe } from './CallMe';
import { PinFields } from './PinForms';
import { GymPicker } from './GymPicker';
import { PickGymError, type GymChoice } from './gymPick';
import { NewPinWaiting, type Waiting } from './NewPinWaiting';
import { PhoneCodeFailure, askNewPin, phoneCodeMode, phoneCodeWords, sendPhoneCode, verifyPhoneCode, type PhoneCodeMode } from './phoneCode';
import { authErrorCode, authErrorWords, CHECK_RAN_OUT, cleanCode, formatMobile, newPinError, normalizeMobile, OTHER_WAYS, SignInError, SUPPORT_EMAIL } from './signin';
import { LATE_PIN_MS, NumberChecked, SameNumberNote, WhatsAppButton, WhatsAppSteps, WhatsAppWaiting, beginInbound, inboundWords, type Begun } from './WhatsAppVerify';

/** Which WhatsApp way is on: 'off' until the Worker says otherwise (asked once per screen). */
export function usePhoneCodeMode(): PhoneCodeMode {
  const [mode, setMode] = useState<PhoneCodeMode>('off');
  useEffect(() => {
    let live = true;
    void phoneCodeMode()
      .then((v) => {
        if (live) setMode(v);
      })
      .catch((e: unknown) => console.warn('[phone-code] status read failed', e));
    return () => {
      live = false;
    };
  }, []);
  return mode;
}

/** Is the WhatsApp code switched on? false until the Worker says yes (asked once per screen). */
export function usePhoneCodeAvailable(): boolean {
  return usePhoneCodeMode() !== 'off';
}


/** A box people never see; a bot that fills every box fills it too (the Worker then drops the ask). */
export function BotTrap({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      name="website"
      tabIndex={-1}
      autoComplete="off"
      aria-hidden="true"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ position: 'absolute', left: -10000, top: 'auto', width: 1, height: 1, opacity: 0 }}
    />
  );
}

const note = { margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 13, color: color.inkSecondary } as const;

/**
 * R-448 (10 Nov 2026): the ways back in besides WhatsApp: a code made on another signed-in device, another owner,
 * or MettleUp after a call (signin.ts OTHER_WAYS). Shown under "Can’t use WhatsApp?", and as the whole card when
 * the WhatsApp way is off.
 */
export function OtherWaysIn({ startPhone = '' }: { startPhone?: string }) {
  const line = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.ink } as const;
  const [before, after] = t(OTHER_WAYS.email).split(SUPPORT_EMAIL);
  return (
    <section aria-label={t(OTHER_WAYS.title)} style={{ display: 'grid', gap: space.sm, marginTop: space.md, padding: space.md, borderRadius: 10, background: color.surfaceSunken }}>
      <h4 style={{ margin: 0, fontFamily: font.display, fontSize: 15, fontWeight: 700, color: color.ink }}>{t(OTHER_WAYS.title)}</h4>
      <p style={line}>{t(OTHER_WAYS.device)}</p>
      <p style={line}>{t(OTHER_WAYS.owner)}</p>
      <p style={line}>{t(OTHER_WAYS.call)}</p>
      <CallMe startPhone={startPhone} />
      <p style={line}>
        {before}
        {after !== undefined ? (
          <>
            <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: color.accentBright, fontWeight: 600 }}>
              {SUPPORT_EMAIL}
            </a>
            {after}
          </>
        ) : null}
      </p>
      <p style={{ ...line, fontSize: 13, color: color.inkSecondary }}>{t(OTHER_WAYS.after)}</p>
    </section>
  );
}

/** "Can’t use WhatsApp? Other ways back in": opens the box above inside a WhatsApp card. */
function OtherWaysToggle({ disabled, startPhone }: { disabled?: boolean; startPhone: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: space.sm }}>
      <Button variant="quiet" full wrap disabled={disabled} expanded={open} data-testid="other-ways-in" onClick={() => setOpen((v) => !v)}>
        {t('Can’t use WhatsApp? Other ways back in')}
      </Button>
      {open && <OtherWaysIn startPhone={startPhone} />}
    </div>
  );
}

/** "Forgot your PIN?" while the WhatsApp way is off: the other ways, and back to Sign in. */
export function ForgotPinOther({ startPhone, onBack }: { startPhone: string; onBack: () => void }) {
  return (
    <section aria-label={t('Forgot your PIN?')}>
      <h3 style={{ margin: `${space.md}px 0 0`, fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink }}>{t('Forgot your PIN?')}</h3>
      <OtherWaysIn startPhone={startPhone} />
      <div style={{ marginTop: space.lg }}>
        <Button variant="ghost" full onClick={onBack}>
          {t('Back to sign in')}
        </Button>
      </div>
    </section>
  );
}

export function ForgotPinForm({ startPhone = '', onBack, mode = 'send' }: { startPhone?: string; onBack: () => void; mode?: PhoneCodeMode }) {
  if (mode === 'inbound') return <ForgotPinInbound startPhone={startPhone} onBack={onBack} />;
  return <ForgotPinByCode startPhone={startPhone} onBack={onBack} />;
}

/**
 * C-55: the WhatsApp check works once. `sure`: the server said that the PIN is saved, so the next tap only signs in, at the
 * same gym. Not sure: the answer of the save got lost, so the next tap first tries to sign in with this PIN.
 */
interface SavedPin {
  pin: string;
  gymId: string | undefined;
  sure: boolean;
}

/** The save's answer got lost: is the new PIN in place? The sign-in when it is, or null: then the save runs again. */
async function signInWhenSaved(saved: SavedPin | null, ten: string, pin: string) {
  if (!saved || saved.sure || saved.pin !== pin) return null;
  try {
    return await authApi.signIn(ten, pin, saved.gymId);
  } catch (e) {
    // No internet, "Which gym?", a PIN that starts later or a login that rests: the caller says it. Else: save it now.
    if (e instanceof PickGymError || ['OFFLINE', 'IDLE_LOGIN', 'PIN_WAITS'].includes(authErrorCode(e))) throw e;
    return null;
  }
}

/** A clear "no" to the save: this PIN is not in place. Any other failure leaves the doubt (signInWhenSaved). */
const forgetWhenRefused = (saved: { current: SavedPin | null }) => (e: unknown): never => {
  const refused = e instanceof SignInError || e instanceof PickGymError || (e instanceof PhoneCodeFailure && ['WRONG_CODE', 'NOT_AVAILABLE'].includes(e.code));
  if (refused) saved.current = null;
  throw e;
};

/** "Verify with WhatsApp": the person sends us one message; then a new PIN. */
function ForgotPinInbound({ startPhone, onBack }: { startPhone: string; onBack: () => void }) {
  const { adopt } = useAuth();
  const phoneScreen = useIsCompact();
  const [phone, setPhone] = useState(startPhone);
  const [trap, setTrap] = useState('');
  const [begun, setBegun] = useState<Begun | null>(null);
  const [checked, setChecked] = useState<{ ten: string; proof: string } | null>(null);
  /** The PIN that this check saved already, and for which gym (C-55). */
  const savedPin = useRef<SavedPin | null>(null);
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  // R-653 (0121): the number is on two or more gym businesses: "Which gym?" gets the new PIN.
  const [choices, setChoices] = useState<GymChoice[] | null>(null);
  // The new PIN is saved, and it opens two or more gyms: "Which gym?" for signing in (code review 29 Nov: the
  // reset's own list must never show after the PIN is already set).
  const [signInChoices, setSignInChoices] = useState<GymChoice[] | null>(null);
  // 0123: the login was not used for 90 days, so WhatsApp alone does not reset it.
  const [idle, setIdle] = useState(false);
  // R-1188: this phone or computer is new for the login: the new PIN waits (NewPinWaiting.tsx).
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [error, setError] = useState<string | null>(null);

  // R-1329: the newest start. An older one, or one that a good answer or "Use a different number" overtook, changes nothing.
  const turn = useRef(0);

  const verify = async () => {
    const ten = normalizeMobile(phone);
    if (!ten) return setError(t('Type a 10-digit mobile number, like 98290 12345.'));
    const my = ++turn.current;
    setBusy(true);
    setError(null);
    try {
      const next = await beginInbound(ten, 'pin', phoneScreen, trap, () => my === turn.current);
      if (my !== turn.current) return;
      setBegun(next);
    } catch (e) {
      if (my !== turn.current) return;
      // The old card stays: its message may still count.
      setError(inboundWords(e));
    } finally {
      if (my === turn.current) setBusy(false);
    }
  };

  const save = async (gymId?: string) => {
    if (!checked) return;
    const pinBad = newPinError(pin, again, checked.ten);
    if (pinBad) return setError(t(pinBad));
    setBusy(true);
    setError(null);
    // C-55: the check works once. When this PIN is saved and only the sign-in failed, the next tap only signs in.
    const before = savedPin.current;
    let pinSet = before?.pin === pin;
    let at = pinSet ? before?.gymId : gymId;
    try {
      const already = await signInWhenSaved(before, checked.ten, pin);
      if (already) {
        setBusy(false);
        homeAfterSignIn();
        return adopt(already, { online: true });
      }
      pinSet = pinSet && before?.sure === true;
      if (!pinSet) {
        at = gymId ?? at;
        savedPin.current = { pin, gymId: at, sure: false };
        const asked = await askNewPin(checked.proof, pin, at).catch(forgetWhenRefused(savedPin));
        if (!asked.now) {
          // The page of the waiting PIN comes in place of this form.
          setBusy(false);
          return setWaiting({ ten: checked.ten, pin, gymId: at, ask: asked });
        }
        pinSet = true;
        savedPin.current = { pin, gymId: at, sure: true };
        setChoices(null);
      }
      const signed = await authApi.signIn(checked.ten, pin, at);
      homeAfterSignIn();
      adopt(signed, { online: true });
    } catch (e) {
      if (e instanceof PickGymError && pinSet) {
        setChoices(null);
        setSignInChoices(e.gyms);
      } else if (e instanceof PickGymError) {
        // The WhatsApp check is not used up: the picked gym gets the PIN with the same check.
        setChoices(e.gyms);
      } else if (e instanceof PhoneCodeFailure && e.code === 'WRONG_CODE') {
        // The gym server did not take the proof (used, or too old): check the number again.
        setChoices(null);
        setChecked(null);
        savedPin.current = null;
        setBegun(null);
        setError(t(CHECK_RAN_OUT));
      } else if (e instanceof SignInError && e.code === 'IDLE_LOGIN') {
        setChoices(null);
        setIdle(true);
        setError(authErrorWords(e));
      } else {
        setError(e instanceof PhoneCodeFailure ? phoneCodeWords(e) : authErrorWords(e));
      }
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (checked) void save();
    else if (!begun) void verify();
  };

  const signInAt = async (gymId: string) => {
    if (!checked) return;
    setBusy(true);
    setError(null);
    try {
      const signed = await authApi.signIn(checked.ten, pin, gymId);
      homeAfterSignIn();
      adopt(signed, { online: true });
    } catch (e) {
      setError(authErrorWords(e));
      setBusy(false);
    }
  };

  if (waiting) return <NewPinWaiting waiting={waiting} onBack={onBack} />;

  if (signInChoices) {
    return (
      <>
        <GymPicker gyms={signInChoices} busy={busy} saved onPick={(id) => void signInAt(id)} onBack={onBack} />
        {error && <ErrorBanner>{error}</ErrorBanner>}
      </>
    );
  }

  if (idle && error) return <IdleLogin error={error} onBack={onBack} />;

  if (choices) {
    return (
      <>
        <GymPicker gyms={choices} busy={busy} forPin onPick={(id) => void save(id)} onBack={() => setChoices(null)} />
        {error && <ErrorBanner>{error}</ErrorBanner>}
      </>
    );
  }

  return (
    <form onSubmit={submit} noValidate aria-label={t('Forgot your PIN?')}>
      <h3 style={{ margin: `${space.md}px 0 0`, fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink }}>{t('Forgot your PIN?')}</h3>
      {checked ? (
        <>
          <NumberChecked ten={checked.ten} />
          <PinFields pin={pin} again={again} onPin={setPin} onAgain={setAgain} label={t('Choose a new 6-digit PIN')} />
        </>
      ) : begun ? (
        <WhatsAppWaiting
          key={begun.start.id}
          begun={begun}
          phone={phoneScreen}
          busy={busy}
          lateMs={LATE_PIN_MS}
          onVerified={(proof) => {
            turn.current++;
            setBusy(false);
            setChecked({ ten: begun.ten, proof });
            setBegun(null);
            setError(null);
          }}
          onRestart={() => void verify()}
          onChangeNumber={() => {
            turn.current++;
            setBusy(false);
            setBegun(null);
            setError(null);
          }}
        />
      ) : (
        <>
          <p style={note}>{t('First we verify that this mobile number is yours. You send us one WhatsApp message. It is free.')}</p>
          <TextField label={t('Your mobile number')} prefix="+91" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(v) => setPhone(mobileInput(phone, v))} placeholder="98290 12345" />
          <BotTrap value={trap} onChange={setTrap} />
        </>
      )}
      {error && (
        <div style={{ marginTop: space.md }}>
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}
      {!begun && (
        <div style={{ marginTop: space.lg }}>
          {checked ? (
            <Button type="submit" full wrap disabled={busy}>
              {busy ? t('Please wait…') : t('Save new PIN')}
            </Button>
          ) : (
            <>
              <WhatsAppButton type="submit" disabled={busy}>
                {busy ? t('Please wait…') : t('Verify with WhatsApp')}
              </WhatsAppButton>
              <WhatsAppSteps />
              <SameNumberNote />
            </>
          )}
        </div>
      )}
      {!begun && (
        <div style={{ marginTop: space.sm }}>
          <Button variant="ghost" full disabled={busy} onClick={onBack}>
            {t('Back to sign in')}
          </Button>
        </div>
      )}
      {!checked && <OtherWaysToggle disabled={busy} startPhone={phone} />}
    </form>
  );
}

/** 0123 (Q1 = A): the login was not used for 90 days. Only the reason and the way back: no PIN boxes to retry. */
function IdleLogin({ error, onBack }: { error: string; onBack: () => void }) {
  return (
    <div role="group" aria-label={t('Forgot your PIN?')}>
      <h3 style={{ margin: `${space.md}px 0 0`, fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink }}>{t('Forgot your PIN?')}</h3>
      <div style={{ marginTop: space.md }}>
        <ErrorBanner>{error}</ErrorBanner>
      </div>
      <div style={{ marginTop: space.lg }}>
        <Button variant="ghost" full onClick={onBack}>
          {t('Back to sign in')}
        </Button>
      </div>
    </div>
  );
}

/** The old way: we send a 6-digit code on WhatsApp (F187). Kept for when Meta lets our messages through. */
function ForgotPinByCode({ startPhone, onBack }: { startPhone: string; onBack: () => void }) {
  const { adopt } = useAuth();
  const [phone, setPhone] = useState(startPhone);
  const [trap, setTrap] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [proof, setProof] = useState<string | null>(null);
  /** The PIN that this check saved already, and for which gym (C-55). */
  const savedPin = useRef<SavedPin | null>(null);
  const [busy, setBusy] = useState(false);
  // R-653 (0121): the number is on two or more gym businesses: "Which gym?" gets the new PIN.
  const [choices, setChoices] = useState<GymChoice[] | null>(null);
  // The new PIN is saved, and it opens two or more gyms: "Which gym?" for signing in (code review 29 Nov: the
  // reset's own list must never show after the PIN is already set).
  const [signInChoices, setSignInChoices] = useState<GymChoice[] | null>(null);
  const [idle, setIdle] = useState(false);
  // R-1188: this phone or computer is new for the login: the new PIN waits (NewPinWaiting.tsx).
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = async () => {
    const ten = normalizeMobile(phone);
    if (!ten) return setError(t('Type a 10-digit mobile number, like 98290 12345.'));
    setBusy(true);
    setError(null);
    try {
      await sendPhoneCode(ten, 'pin');
      setSentTo(ten);
      setCode('');
      setProof(null);
      savedPin.current = null;
    } catch (e) {
      setError(phoneCodeWords(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async (gymId?: string) => {
    if (!sentTo) return;
    if (!proof && code.length !== 6) return setError(t('Type the 6-digit code from WhatsApp.'));
    const pinBad = newPinError(pin, again, sentTo);
    if (pinBad) return setError(t(pinBad));
    setBusy(true);
    setError(null);
    // C-55: the check works once. When this PIN is saved and only the sign-in failed, the next tap only signs in.
    const before = savedPin.current;
    let pinSet = before?.pin === pin;
    let at = pinSet ? before?.gymId : gymId;
    try {
      const already = await signInWhenSaved(before, sentTo, pin);
      if (already) {
        setBusy(false);
        homeAfterSignIn();
        return adopt(already, { online: true });
      }
      pinSet = pinSet && before?.sure === true;
      if (!pinSet) {
        at = gymId ?? at;
        // A refused PIN (too easy) keeps the proof, so the code is not asked for again.
        const p = proof ?? (await verifyPhoneCode(sentTo, 'pin', code));
        setProof(p);
        savedPin.current = { pin, gymId: at, sure: false };
        const asked = await askNewPin(p, pin, at).catch(forgetWhenRefused(savedPin));
        if (!asked.now) {
          // The page of the waiting PIN comes in place of this form.
          setBusy(false);
          return setWaiting({ ten: sentTo, pin, gymId: at, ask: asked });
        }
        pinSet = true;
        savedPin.current = { pin, gymId: at, sure: true };
        setChoices(null);
      }
      const signed = await authApi.signIn(sentTo, pin, at);
      homeAfterSignIn();
      adopt(signed, { online: true });
    } catch (e) {
      if (e instanceof PickGymError && pinSet) {
        setChoices(null);
        setSignInChoices(e.gyms);
      } else if (e instanceof PickGymError) {
        setChoices(e.gyms);
      } else if (e instanceof PhoneCodeFailure) {
        if (e.code === 'WRONG_CODE') {
          setChoices(null);
          savedPin.current = null;
          if (proof) setProof(null);
        }
        setError(phoneCodeWords(e));
      } else if (e instanceof SignInError && e.code === 'IDLE_LOGIN') {
        setChoices(null);
        setIdle(true);
        setError(authErrorWords(e));
      } else {
        setError(authErrorWords(e));
      }
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void (sentTo ? finish() : ask());
  };

  const signInAt = async (gymId: string) => {
    if (!sentTo) return;
    setBusy(true);
    setError(null);
    try {
      const signed = await authApi.signIn(sentTo, pin, gymId);
      homeAfterSignIn();
      adopt(signed, { online: true });
    } catch (e) {
      setError(authErrorWords(e));
      setBusy(false);
    }
  };

  if (waiting) return <NewPinWaiting waiting={waiting} onBack={onBack} />;

  if (signInChoices) {
    return (
      <>
        <GymPicker gyms={signInChoices} busy={busy} saved onPick={(id) => void signInAt(id)} onBack={onBack} />
        {error && <ErrorBanner>{error}</ErrorBanner>}
      </>
    );
  }

  if (idle && error) return <IdleLogin error={error} onBack={onBack} />;

  if (choices) {
    return (
      <>
        <GymPicker gyms={choices} busy={busy} forPin onPick={(id) => void finish(id)} onBack={() => setChoices(null)} />
        {error && <ErrorBanner>{error}</ErrorBanner>}
      </>
    );
  }

  return (
    <form onSubmit={submit} noValidate aria-label={t('Forgot your PIN?')}>
      <h3 style={{ margin: `${space.md}px 0 0`, fontFamily: font.display, fontSize: 16, fontWeight: 600, color: color.ink }}>{t('Forgot your PIN?')}</h3>
      {!sentTo ? (
        <>
          <p style={note}>{t('We send a 6-digit code to your mobile number on WhatsApp. Then you choose a new PIN.')}</p>
          <TextField label={t('Your mobile number')} prefix="+91" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(v) => setPhone(mobileInput(phone, v))} placeholder="98290 12345" />
          <BotTrap value={trap} onChange={setTrap} />
        </>
      ) : (
        <>
          <p role="status" style={note}>
            {t('If {phone} has an account, a code is on its way on WhatsApp. It works for 10 minutes.', { phone: `+91 ${formatMobile(sentTo)}` })}
          </p>
          {!proof && (
            <TextField
              label={t('Code from WhatsApp')}
              inputMode="numeric"
              value={code}
              onChange={(v) => setCode(cleanCode(v))}
              placeholder="000000"
            />
          )}
          <PinFields pin={pin} again={again} onPin={setPin} onAgain={setAgain} label={t('Choose a new 6-digit PIN')} />
        </>
      )}
      {error && (
        <div style={{ marginTop: space.md }}>
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}
      <div style={{ marginTop: space.lg }}>
        <Button type="submit" full wrap disabled={busy}>
          {busy ? t('Please wait…') : sentTo ? t('Set new PIN and sign in') : t('Send code on WhatsApp')}
        </Button>
      </div>
      {sentTo && !proof && (
        <div style={{ marginTop: space.sm }}>
          <Button variant="quiet" full wrap disabled={busy} onClick={() => void ask()}>
            {t('Send a new code')}
          </Button>
        </div>
      )}
      <div style={{ marginTop: space.sm }}>
        <Button variant="ghost" full disabled={busy} onClick={onBack}>
          {t('Back to sign in')}
        </Button>
      </div>
      {!proof && <OtherWaysToggle disabled={busy} startPhone={phone} />}
    </form>
  );
}
