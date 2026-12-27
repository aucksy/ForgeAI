/**
 * R-117 (24 Oct 2026, migration 0034): each person's own lasting 6-digit PIN.
 *
 *  - PinFields: "PIN" and "PIN again", used at Create my gym and in the sheet below.
 *  - SetPinSheet: set or change your own PIN (Settings -> Staff & sign-in, "You").
 *  - PinPrompt: once, after someone signs in with a one-time code and has no PIN yet (skippable).
 *
 * The server keeps only a slow hash of the PIN and never sends it back. Changing an existing PIN
 * needs the current one, except for 15 minutes after this device signed in with a one-time code
 * (the "forgot my PIN" way): see the migration's header for why.
 */

import { useEffect, useState } from 'react';

import { t } from '../lang/lang';
import { Button, ErrorBanner, Sheet, TextField, Toast, color, font } from '../ui/kit';
import * as authApi from './api';
import { useAuth } from './AuthProvider';
import { askPinKind, forgetAskPin } from './pinPrompt';
import { PIN_HINT, authErrorCode, authErrorWords, cleanCode, newPinError } from './signin';

export function PinFields({
  pin,
  again,
  onPin,
  onAgain,
  label,
}: {
  pin: string;
  again: string;
  onPin: (v: string) => void;
  onAgain: (v: string) => void;
  label?: string;
}) {
  return (
    <>
      <TextField
        label={label ?? t('Choose a 6-digit PIN')}
        type="password"
        inputMode="numeric"
        value={pin}
        onChange={(v) => onPin(cleanCode(v))}
        placeholder="••••••"
        hint={t(PIN_HINT)}
      />
      <TextField
        label={t('Type the PIN again')}
        type="password"
        inputMode="numeric"
        value={again}
        onChange={(v) => onAgain(cleanCode(v))}
        placeholder="••••••"
      />
    </>
  );
}

const bodyText = { margin: 0, fontFamily: font.body, fontSize: 14, lineHeight: 1.5, color: color.inkSecondary } as const;

export function SetPinSheet({
  sessionKey,
  phone,
  needsCurrent,
  title,
  intro,
  forgot,
  cancelLabel = 'Cancel',
  onClose,
  onSaved,
  onLost,
}: {
  sessionKey: string;
  /** This person's mobile: a PIN may not be its last 6 digits. */
  phone: string;
  needsCurrent: boolean;
  title: string;
  intro?: string;
  /** What to do when the current PIN is forgotten (shown under the current-PIN box). */
  forgot?: string;
  cancelLabel?: string;
  onClose: () => void;
  onSaved: () => void;
  /** The key stopped working (BAD_KEY). */
  onLost?: () => void;
}) {
  const [current, setCurrent] = useState('');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // C-55: the server can ask for the current PIN when this page did not (the PIN was set on another device): the box comes then.
  const [asked, setAsked] = useState(false);
  const withCurrent = needsCurrent || asked;

  const save = async () => {
    if (withCurrent && current.length !== 6) return setError('Type your current PIN first.');
    const bad = newPinError(pin, again, phone);
    if (bad) return setError(bad);
    setBusy(true);
    setError(null);
    try {
      await authApi.setMyPin(sessionKey, pin, withCurrent ? current : undefined);
      onSaved();
    } catch (e) {
      console.warn('[ForgeErr] staff_set_pin', e);
      if (authErrorCode(e) === 'BAD_KEY') onLost?.();
      if (authErrorCode(e) === 'NEED_CURRENT') setAsked(true);
      setError(authErrorWords(e));
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button disabled={busy} onClick={() => void save()}>
            {busy ? 'Saving…' : 'Save my PIN'}
          </Button>
        </>
      }
    >
      {error && <ErrorBanner>{error}</ErrorBanner>}
      {intro && <p style={bodyText}>{intro}</p>}
      {withCurrent && (
        <TextField
          label="Your current PIN"
          type="password"
          inputMode="numeric"
          value={current}
          onChange={(v) => setCurrent(cleanCode(v))}
          placeholder="••••••"
          hint={forgot}
        />
      )}
      <PinFields
        pin={pin}
        again={again}
        onPin={setPin}
        onAgain={setAgain}
        label={withCurrent ? 'Your new PIN (6 digits)' : 'Choose a 6-digit PIN'}
      />
    </Sheet>
  );
}

/** Under "Your current PIN": the way out for a person who forgot it (Staff & sign-in, and after a code sign-in). */
export function forgotPinHelp(isOwner: boolean): string {
  return isOwner
    ? 'Forgot it? Make yourself a sign-in code in the list below, sign out, and sign in with that code. Then, for 15 minutes, you can set a new PIN without the old one. Stuck? Email MettleUp at contact@mettleup.fit.'
    : 'Forgot it? Ask your gym owner for a sign-in code, sign out, and sign in with that code. Then, for 15 minutes, you can set a new PIN without the old one.';
}

/** The same help on the question after a code sign-in: no list is below it. */
export const FORGOT_AFTER_CODE =
  'Forgot it? Sign out, then tap “Forgot your PIN?” on the sign-in page.';

/**
 * R-448: the words of "Choose a new PIN?", offered once after a code sign-in by someone who already has a PIN
 * (most likely they forgot it). PURE.
 */
export const NEW_PIN_PROMPT = {
  title: 'Choose a new PIN?',
  intro: 'You signed in with a one-time code. If you forgot your PIN, choose a new one now.',
  keep: 'Keep my old PIN',
  saved: 'New PIN saved. Next time, sign in with your mobile number and this PIN.',
} as const;

/**
 * Once, after a sign-in with a one-time code (SignInForm remembers to ask): "Set your own PIN" for someone with no
 * PIN; R-448: "Choose a new PIN?" for someone who has one. Both buttons end it; Staff & sign-in still offers
 * "Set my PIN" / "Change my PIN" later.
 */
export function PinPrompt() {
  const { session, lost } = useAuth();
  const person = session?.online ? (session.person ?? null) : null;
  const [kind] = useState(() => askPinKind(person?.staffId));
  const [open, setOpen] = useState(() => kind !== null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const t = window.setTimeout(() => setSaved(false), 3000);
    return () => window.clearTimeout(t);
  }, [saved]);

  if (saved) return <Toast message={kind === 'new' ? NEW_PIN_PROMPT.saved : 'PIN saved. Next time, sign in with your mobile number and this PIN.'} />;
  if (!open || !session || !person) return null;
  const done = () => {
    forgetAskPin();
    setOpen(false);
  };
  return (
    // R-1189: a request opened from an alert waits for this question, and does not count it as the desk's own form.
    <div data-pin-prompt style={{ display: 'contents' }}>
      <SetPinSheet
        sessionKey={session.ownerKey}
        phone={person.phone}
        needsCurrent={false}
        forgot={FORGOT_AFTER_CODE}
        title={kind === 'new' ? NEW_PIN_PROMPT.title : 'Set your own PIN'}
        intro={
          kind === 'new'
            ? NEW_PIN_PROMPT.intro
            : 'Save your own PIN. Next time, sign in with your mobile number and this PIN. You won’t need a code from the owner.'
        }
        cancelLabel={kind === 'new' ? NEW_PIN_PROMPT.keep : 'Not now'}
        onClose={done}
        onSaved={() => {
          done();
          setSaved(true);
        }}
        onLost={lost}
      />
    </div>
  );
}
