/**
 * The two doors into an online gym: SIGN IN (mobile + your own PIN, or a one-time code the owner
 * made) and START MY GYM (gym name, your name, your mobile, your PIN). One screen each, every field
 * on it at once — fewer steps for owners and desk staff who are not at home with apps.
 */

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { mobileInput } from '@forgeai/theme';

import { t } from '../lang/lang';
import { rememberNewGym } from '../logic/newGymReady';
import { isStartLink } from '../logic/trial';
import { Button, CheckField, ErrorBanner, TextField, color, font, space, useIsCompact } from '../ui/kit';
import { homeAfterSignIn } from '../ui/openRequest';
import { forgetTyped } from '../ui/unsavedWork';
import { replace } from '../ui/router';
import { platformOf, runningAsApp } from '../install';
import * as authApi from './api';
import { GymPicker } from './GymPicker';
import { PickGymError, type GymChoice } from './gymPick';
import { useAuth } from './AuthProvider';
import { BotTrap, ForgotPinForm, ForgotPinOther, usePhoneCodeMode } from './ForgotPin';
import { phoneCodeWords, sendPhoneCode, verifyPhoneCode } from './phoneCode';
import { PinFields } from './PinForms';
import { LATE_MS, NumberChecked, SameNumberNote, WhatsAppButton, WhatsAppWaiting, beginInbound, inboundWords, type Begun } from './WhatsAppVerify';
import { rememberAskPin, shouldOfferNewPin, shouldOfferPin } from './pinPrompt';
import {
  authErrorCode,
  authErrorWords,
  CHECK_RAN_OUT,
  cleanCode,
  createGymErrorWords,
  createGymUnsure,
  formatMobile,
  newPinError,
  NO_PIN_HINT,
  normalizeMobile,
  SignInError,
} from './signin';
import { TermsWords, TERMS_VERSION } from './TermsGate';

const badPhone = () => t('Type a 10-digit mobile number, like 98290 12345.');

/** R-1188: "Your new PIN starts on ...". The first line is the news, the second says what to do now. */
function WaitNotice({ words }: { words: string }) {
  const [news = '', next = ''] = words.split('\n');
  const p = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: '21px', color: color.ink } as const;
  return (
    <div role="alert" style={{ padding: `${space.md}px ${space.lg}px`, borderRadius: 10, border: `1px solid ${color.warning}`, background: color.surfaceSunken, marginBottom: space.lg }}>
      <p style={{ ...p, fontWeight: 700 }}>{news}</p>{' '}
      <p style={{ ...p, marginTop: space.sm }}>{next}</p>
    </div>
  );
}

/**
 * `heading`: the card's "Sign in" title and line. Drawn here so it hides while "Forgot your PIN?" is open
 * (fresh-eyes review, 8 Nov 2026: a "Sign in with your PIN" line above the forgot steps confused the reader).
 */
export function SignInForm({ submitLabel, startPhone = '', heading }: { submitLabel?: string; startPhone?: string; heading?: ReactNode }) {
  const { adopt } = useAuth();
  const [phone, setPhone] = useState(startPhone);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** R-1188: the new PIN starts later. News, not a mistake: no red box. */
  const [waits, setWaits] = useState(false);
  // F187: "Forgot your PIN?" by WhatsApp, only while the WhatsApp code is switched on.
  // 8 Nov 2026: 'inbound' = "Verify with WhatsApp" (the person sends us a message); 'send' = the old code.
  const mode = usePhoneCodeMode();
  const whatsApp = mode !== 'off';
  const [forgot, setForgot] = useState(false);
  // R-653 (0121): the number and PIN are on two or more gym businesses: "Which gym?" first.
  const [choices, setChoices] = useState<GymChoice[] | null>(null);

  const open = async (gymId?: string) => {
    const ten = normalizeMobile(phone);
    if (!ten) return setError(badPhone());
    if (code.length !== 6) return setError(t('Type your 6-digit PIN, or the code your gym owner gave you.'));
    setBusy(true);
    setError(null);
    try {
      const signed = await authApi.signIn(ten, code, gymId);
      // R-117: came in with a one-time code and has no PIN yet: offer one, once, on the next screen.
      if (shouldOfferPin(signed)) rememberAskPin(signed.person.staffId);
      // R-448: came in with a one-time code but HAS a PIN (forgot it?): offer a new one at once, while no old PIN
      // is needed (15 minutes after a code sign-in, 0034).
      else if (shouldOfferNewPin(signed)) rememberAskPin(signed.person.staffId, undefined, 'new');
      homeAfterSignIn();
      adopt(signed, { online: true });
    } catch (err) {
      if (err instanceof PickGymError) {
        setChoices(err.gyms);
      } else {
        setWaits(err instanceof SignInError && err.code === 'PIN_WAITS' && err.at !== null);
        setError(authErrorWords(err));
      }
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void open();
  };

  if (choices) {
    return (
      <>
        <GymPicker gyms={choices} busy={busy} onPick={(id) => void open(id)} onBack={() => { setChoices(null); setCode(''); }} />
        {error && (waits ? <WaitNotice words={error} /> : <ErrorBanner>{error}</ErrorBanner>)}
      </>
    );
  }

  if (forgot && whatsApp) {
    return <ForgotPinForm startPhone={phone} mode={mode} onBack={() => setForgot(false)} />;
  }
  // R-448: with the WhatsApp way off, "Forgot your PIN?" still opens the other ways back in.
  if (forgot) return <ForgotPinOther startPhone={phone} onBack={() => setForgot(false)} />;

  // R-446 (owner, 10 Nov 2026: "after I relaunched the admin app from the installed app, the user was logged
  // out"): iPhone keeps a home-screen web app's storage apart from Safari's, so the first open always needs
  // one more sign-in. Say so, so it does not read as a bug.
  const iphoneApp =
    typeof navigator !== 'undefined' && platformOf(navigator.userAgent, navigator.maxTouchPoints) === 'iphone' && runningAsApp();

  return (
    <>
    {heading}
    {iphoneApp && (
      <div
        role="note"
        style={{
          margin: `${space.sm}px 0 ${space.md}px`,
          padding: space.md,
          background: color.accentSoft,
          borderRadius: 10,
          fontFamily: font.body,
          fontSize: 15,
          color: color.ink,
        }}
      >
        <p style={{ margin: 0 }}>
          {t('Welcome to the admin app. Please sign in once more here. iPhone keeps this app apart from Safari. After this, you stay signed in.')}
        </p>
        {/* R-446 fresh-eyes: an owner who forgot the PIN was told to ask "the gym owner", but Safari on this same
            phone is still signed in and can make a one-time code. */}
        <p style={{ margin: `${space.sm}px 0 0` }}>
          {t('Owner and forgot your PIN? Open MettleUp in Safari, where you are still signed in. Go to More → Staff & sign-in, tap “Make sign-in code” and type that code here.')}
        </p>
      </div>
    )}
    <form onSubmit={(e) => void submit(e)} noValidate>
      <TextField label={t('Your mobile number')} prefix="+91" inputMode="tel" autoComplete="tel-national" value={phone} onChange={(v) => setPhone(mobileInput(phone, v))} placeholder="98290 12345" />
      <TextField
        label={t('PIN (6 digits)')}
        type="password"
        inputMode="numeric"
        value={code}
        onChange={(v) => setCode(cleanCode(v))}
        placeholder="000000"
        // R-450: staff cannot open the page that makes codes (only an owner can, PeopleScreen), and they are
        // signed out here anyway: say what they can do.
        hint={t(NO_PIN_HINT)}
      />
      {error && (
        <div style={{ marginTop: space.md }}>
          {waits ? <WaitNotice words={error} /> : <ErrorBanner>{error}</ErrorBanner>}
        </div>
      )}
      <div style={{ marginTop: space.lg }}>
        <Button type="submit" full disabled={busy}>
          {busy ? t('Signing in…') : (submitLabel ?? t('Sign in'))}
        </Button>
      </div>
      {/* R-448: always a button (was one small grey line while the WhatsApp way is off). */}
      <div style={{ marginTop: space.sm }}>
        <Button variant="quiet" full wrap onClick={() => setForgot(true)}>
          {mode === 'send' ? t('Forgot your PIN? Get a code on WhatsApp') : t('Forgot your PIN?')}
        </Button>
      </div>
    </form>
    </>
  );
}

/** `onSignInInstead`: opens Sign in with this mobile typed in (after a "Create my gym" with no answer). */
export function StartGymForm({ onSignInInstead }: { onSignInInstead?: (phone: string) => void } = {}) {
  const { adopt } = useAuth();
  const [gymName, setGymName] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  // R-117: the owner's own PIN, chosen here, so there is always a way back in.
  const [pin, setPin] = useState('');
  const [pinAgain, setPinAgain] = useState('');
  // #38: the owner agrees to the terms online, here, before the gym is made.
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // UAT 1 Nov 2026: no answer from the server: the gym may exist, so offer Sign in before a second try.
  const [unsure, setUnsure] = useState(false);
  // F187: while the WhatsApp code is on, a code to the mobile proves the number before the gym is made.
  const mode = usePhoneCodeMode();
  const whatsApp = mode !== 'off';
  // 8 Nov 2026: "Verify with WhatsApp": the person sends us one message (WhatsAppVerify.tsx).
  const inbound = mode === 'inbound';
  const phoneScreen = useIsCompact();
  const [begun, setBegun] = useState<Begun | null>(null);
  const [trap, setTrap] = useState('');
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [checkCode, setCheckCode] = useState('');
  const [proof, setProof] = useState<{ phone: string; proof: string } | null>(null);

  const askCode = async (ten: string) => {
    setBusy(true);
    setError(null);
    try {
      if (trap.trim()) {
        // The Worker drops a bot's ask; say nothing different here either.
        console.warn('[phone-code] hidden box filled; no code asked');
      } else {
        await sendPhoneCode(ten, 'signup');
      }
      setCodeSentTo(ten);
      setCheckCode('');
    } catch (err) {
      setError(phoneCodeWords(err));
    } finally {
      setBusy(false);
    }
  };

  // R-1329: the newest start, as in ForgotPin.tsx.
  const turn = useRef(0);

  const beginCheck = async (ten: string) => {
    const my = ++turn.current;
    setBusy(true);
    setError(null);
    try {
      const next = await beginInbound(ten, 'signup', phoneScreen, trap, () => my === turn.current);
      if (my !== turn.current) return;
      setBegun(next);
    } catch (err) {
      if (my !== turn.current) return;
      // The old card stays: its message may still count.
      setError(inboundWords(err));
    } finally {
      if (my === turn.current) setBusy(false);
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setUnsure(false);
    const ten = normalizeMobile(phone);
    if (gymName.trim().length < 2) return setError(t('Type your gym’s name.'));
    if (!name.trim()) return setError(t('Type your name.'));
    if (!ten) return setError(badPhone());
    const pinBad = newPinError(pin, pinAgain, ten);
    if (pinBad) return setError(t(pinBad));
    if (!agreed) {
      const verifyFirst = inbound && proof?.phone !== ten;
      return setError(verifyFirst ? t('Tick the box to agree to the terms. Then tap “Verify with WhatsApp”.') : t('Tick the box to agree to the terms. Then tap “Create my gym” again.'));
    }
    let phoneProof: string | undefined;
    if (inbound) {
      if (proof && proof.phone === ten) phoneProof = proof.proof;
      // First tap (or a changed number): the person sends us the message; the gym is made after.
      else if (begun?.ten !== ten) return beginCheck(ten);
      else return;
    } else if (whatsApp) {
      if (proof && proof.phone === ten) {
        phoneProof = proof.proof;
      } else {
        // First tap: the code goes out. The number was changed after that: a new code for the new number.
        if (codeSentTo !== ten) return askCode(ten);
        if (checkCode.length !== 6) return setError(t('Type the 6-digit code from WhatsApp.'));
        setBusy(true);
        setError(null);
        try {
          phoneProof = await verifyPhoneCode(ten, 'signup', checkCode);
          setProof({ phone: ten, proof: phoneProof });
        } catch (err) {
          setError(phoneCodeWords(err));
          setBusy(false);
          return;
        }
      }
    }
    setBusy(true);
    setError(null);
    try {
      const signed = await authApi.createOnlineGym(gymName, name, ten, TERMS_VERSION, pin, phoneProof);
      // A server without 0034 made the gym but kept no PIN (the panel goes live after 0034, so this
      // is only a safety net): Staff & sign-in offers "Set my PIN" once the server has PINs.
      if (signed.hasPin !== true) console.warn('[ForgeErr] gym_create_online: the PIN was not kept (server before 0034)');
      // Came by the sign-up link (/start): the address becomes the app's own, so a refresh or a
      // bookmark later opens the gym, not the sign-up page.
      if (isStartLink(window.location.pathname)) window.history.replaceState(null, '', '/');
      // Owner, 1 Nov 2026: the gym code and join link are shown once on the next screen (ui/NewGymReady).
      rememberNewGym({ gymId: signed.gymId, name: signed.name, joinCode: signed.joinCode });
      forgetTyped(); // the new gym's form is done with (ui/unsavedWork.ts)
      replace('/');
      adopt(signed, { online: true });
    } catch (err) {
      // F187: the server did not take the number check (used or expired proof): start the code again.
      const phoneCheck = authErrorCode(err) === 'PHONE_CHECK';
      if (phoneCheck) {
        setProof(null);
        setCodeSentTo(null);
        setBegun(null);
      }
      setError(phoneCheck && inbound ? t(CHECK_RAN_OUT) : createGymErrorWords(err));
      setUnsure(createGymUnsure(err));
      setBusy(false);
    }
  };

  const tenNow = normalizeMobile(phone);
  const checkedHere = inbound && proof !== null && proof.phone === tenNow;
  const waitingForMessage = inbound && begun !== null && begun.ten === tenNow && !checkedHere;
  const waitingForCode = !inbound && whatsApp && codeSentTo !== null && codeSentTo === normalizeMobile(phone) && proof?.phone !== codeSentTo;

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <TextField label={t('Gym name')} value={gymName} onChange={setGymName} placeholder="Iron Temple Fitness" />
      <TextField label={t('Your name')} value={name} onChange={setName} placeholder="Ramesh Sharma" />
      <TextField
        label={t('Your mobile number')}
        prefix="+91"
        inputMode="tel"
        autoComplete="tel-national"
        value={phone}
        onChange={(v) => setPhone(mobileInput(phone, v))}
        placeholder="98290 12345"
        hint={
          inbound
            ? t('You sign in with this number. You verify it by sending us one WhatsApp message. It is free.')
            : whatsApp
              ? t('You sign in with this number. We verify it with a code on WhatsApp.')
              : t('You sign in with this number on any phone or computer.')
        }
      />
      {whatsApp && <BotTrap value={trap} onChange={setTrap} />}
      <PinFields pin={pin} again={pinAgain} onPin={setPin} onAgain={setPinAgain} />
      <CheckField checked={agreed} onChange={setAgreed}>
        {/* R-450: in Hinglish too (the owner said yes to the words on 11 Nov 2026). */}
        <TermsWords translated />
      </CheckField>
      {checkedHere && proof && <NumberChecked ten={proof.phone} />}
      {waitingForMessage && begun && (
        <WhatsAppWaiting
          key={begun.start.id}
          begun={begun}
          phone={phoneScreen}
          busy={busy}
          lateMs={LATE_MS}
          onVerified={(p) => {
            turn.current++;
            setBusy(false);
            setProof({ phone: begun.ten, proof: p });
            setBegun(null);
            setError(null);
          }}
          onRestart={() => void beginCheck(begun.ten)}
          onChangeNumber={() => {
            turn.current++;
            setBusy(false);
            setBegun(null);
            setError(null);
          }}
        />
      )}
      {waitingForCode && codeSentTo && (
        <div style={{ marginTop: space.md }}>
          <p role="status" style={{ margin: 0, fontFamily: font.body, fontSize: 13, color: color.inkSecondary }}>
            {t('We sent a 6-digit code to {phone} on WhatsApp. It works for 10 minutes.', { phone: `+91 ${formatMobile(codeSentTo)}` })}
          </p>
          <TextField label={t('Code from WhatsApp')} inputMode="numeric" value={checkCode} onChange={(v) => setCheckCode(cleanCode(v))} placeholder="000000" />
          <Button variant="quiet" full disabled={busy} onClick={() => void askCode(codeSentTo)}>
            {t('Send a new code')}
          </Button>
        </div>
      )}
      {error && (
        <div style={{ marginTop: space.md }}>
          <ErrorBanner>{error}</ErrorBanner>
        </div>
      )}
      {unsure && onSignInInstead && (
        <div style={{ marginTop: space.sm }}>
          <Button variant="ghost" full onClick={() => onSignInInstead(normalizeMobile(phone) ?? phone)}>
            {t('Sign in instead')}
          </Button>
        </div>
      )}
      {inbound && !checkedHere ? (
        !waitingForMessage && (
          <div style={{ marginTop: space.lg }}>
            <WhatsAppButton type="submit" disabled={busy}>
              {busy ? t('Please wait…') : t('Verify with WhatsApp')}
            </WhatsAppButton>
            <SameNumberNote />
          </div>
        )
      ) : (
        <div style={{ marginTop: space.lg }}>
          {/* UAT 1 Nov 2026: the main button of this form (it was an outline, under a bright "Start demo"). */}
          <Button type="submit" full disabled={busy}>
            {busy
              ? t('Setting up…')
              : !inbound && whatsApp && !waitingForCode && proof?.phone !== normalizeMobile(phone)
                ? t('Get code on WhatsApp')
                : t('Create my gym')}
          </Button>
        </div>
      )}
      <p style={{ margin: `${space.sm}px 0 0`, fontFamily: font.body, fontSize: 12, color: color.inkMuted }}>
        {t('Your members and payments are kept online. They stay safe if a phone or computer breaks.')}
      </p>
    </form>
  );
}
