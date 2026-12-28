/**
 * F237 (owner, 25 Nov 2026, R-627): Settings → "Backup and restore" → "Continue with your phone number". The member
 * types their number, WhatsApp opens with a ready message to MettleUp (the same live 'member' check as the welcome;
 * they send it, we send nothing), and the proven number signs in to their MettleUp account: from then on the
 * workouts are saved by themselves. The first name is the profile's (the recycled-number rule: see migration 0099).
 * Used by AccountCard (not signed in, or "sign in again"). Shared code: Android and iPhone alike.
 */
import { mobileInput } from '@forgeai/theme';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Text, TextInput, View } from 'react-native';

import { PHONE_ACCOUNT_WORDS } from '@/cloud/phoneAccount';
import { useOneAtATime } from '@/onboarding/oneAtATime';
import { VerifyTapButton } from '@/onboarding/components/VerifyTapButton';
import { useWaCheck, WaCheckWaiting } from '@/onboarding/components/WaCheckWaiting';
import { success, warn } from '@/lib/haptics';
import { SIGN_IN, SIGN_IN_PHONE_ERROR } from '@/onboarding/phoneSignIn';
import { serverSaid, startSaid } from '@/onboarding/waCheckTrack';
import { checkProblemWords, firstNameOf, mobile10, opensByItself, stateWords, whatsAppLink, type CheckStart } from '@/shop/findGym';
import { checkStatus, startCheck } from '@/shop/findGymApi';
import { useBackOnline } from '@/shop/useBackOnline';
import { useAccount } from '@/store/accountStore';
import { color, radius, space, type } from '@/theme/tokens';
import { WithPadDone } from '@/components/NumberPadDone';
import { phoneBoxProps } from '@/components/phoneBox';

const POLL_MS = 3000;

async function profileFirstName(): Promise<string> {
  try {
    const { getProfile } = await import('@/db/repos/userRepo');
    return firstNameOf((await getProfile()).name);
  } catch (e) {
    console.warn('[phone backup] could not read the profile name', e);
    return '';
  }
}

export function PhoneBackup({ before }: { before?: () => Promise<boolean> }) {
  /** The account works by itself (another sign-in, or this one after the proof): no WhatsApp opens. */
  const accountBusy = useAccount((s) => s.busy);
  const [phone, setPhone] = useState('');
  const [start, setStart] = useState<CheckStart | null>(null);
  const [error, setError] = useState<string | null>(null);
  useBackOnline(error, () => setError(null)); // B13
  const [starting, setStarting] = useState(false);
  /** verify-tap-answers (D1): this tap opens WhatsApp. */
  const [opens, setOpens] = useState(false);
  const asking = useRef(false);
  const tap = useOneAtATime();
  const typed = useRef('');
  typed.current = phone;

  // R-974: one check per tap (the busy flag is React state; two taps in one frame both passed it).
  const goOnce = async (stillHere: () => boolean): Promise<void> => {
    if (accountBusy) return;
    const mobile = mobile10(phone);
    if (!mobile) return setError(SIGN_IN_PHONE_ERROR);
    setOpens(false);
    setStarting(true);
    setError(null);
    try {
      if (before && !(await before())) return;
      if (!stillHere()) return;
      setOpens(true);
      const r = await startCheck(mobile, 'backup');
      // R-974: the screen closed while the server answered: WhatsApp never opens over the screen the member moved to.
      if (!stillHere()) return;
      if (!r.ok) {
        warn();
        return setError(checkProblemWords(r.problem, false));
      }
      setNoAnswer(false);
      startSaid(r.start.id, r.start);
      setStart(r.start);
      // R-1403: no message can arrive: WhatsApp stays closed, and the card says so.
      if (!opensByItself(r.start)) return setOpenedAt(null);
      openWa(r.start);
    } finally {
      setStarting(false);
    }
  };
  const go = (): Promise<void> => tap.go(goOnce);

  // R-658: back from WhatsApp, "Checking your number…" at once; after 20 s with nothing, "not got it yet".
  const [noAnswer, setNoAnswer] = useState(false);
  // R-1081 F422: when this screen last opened WhatsApp ("Opening WhatsApp…" until the app leaves, at most 4 s).
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const openWa = (s: CheckStart): void => {
    setOpenedAt(Date.now());
    openWhatsApp(s);
  };
  const { phase, here } = useWaCheck(start, error, openedAt);
  // verify-tap-answers (D2): the form stays until the app has left for WhatsApp, and its button waits. The number stays
  // the one that she verifies: it is read again when the proof arrives.
  const busy = starting || accountBusy;
  // F590: "Use another number" brings the box back empty, with the cursor in it.
  const [askNumber, setAskNumber] = useState(0);
  const numberBox = useRef<TextInput>(null);
  useEffect(() => {
    if (askNumber > 0) numberBox.current?.focus();
  }, [askNumber]);
  const wait = busy || here;

  // Waiting for the member's message: ask every few seconds while the app is open, and at once when it comes back.
  useEffect(() => {
    if (!start) return;
    let live = true;
    const look = async (): Promise<void> => {
      if (asking.current || !live) return;
      asking.current = true;
      try {
        const s = await checkStatus(start.id);
        if (!live) return;
        serverSaid(start.id, s);
        // R-658: no answer at all (no internet) is said calmly at the 20 seconds.
        setNoAnswer(!s);
        if (!s) return;
        if (s.state === 'verified' && s.proof) {
          live = false;
          const mobile = mobile10(typed.current) ?? '';
          const r = await useAccount.getState().signIn({ phone: { proof: s.proof, firstName: await profileFirstName(), mobile10: mobile } });
          setStart(null);
          if (r.kind === 'signed-in') success();
          else if (r.kind === 'error') {
            warn();
            setError(r.words);
          }
          return;
        }
        setError(s.state === 'verified' ? stateWords('expired') : stateWords(s.state, s.hint));
      } finally {
        asking.current = false;
      }
    };
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void look();
    }, POLL_MS);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void look();
    });
    return () => {
      live = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [start]);

  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;
  const label = { fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;

  if (start && !here) {
    return (
      <WaCheckWaiting
        phase={phase}
        start={start}
        title={SIGN_IN.waitingTitle}
        body={PHONE_ACCOUNT_WORDS.waitingBody}
        error={error}
        noAnswer={noAnswer}
        busyLine={accountBusy ? PHONE_ACCOUNT_WORDS.saving : null}
        openLabel={SIGN_IN.openWhatsApp}
        startAgainLabel={SIGN_IN.startAgain}
        onOpen={() => openWa(start)}
        onStartAgain={() => {
          setError(null);
          setStart(null);
        }}
        typedNumber={mobile10(phone)}
        accountCheck
        onUseAnother={() => {
          setError(null);
          setStart(null);
          setPhone('');
          setAskNumber((n) => n + 1);
        }}
        frame="plain"
        testID="phone-backup-waiting"
      />
    );
  }

  return (
    <View style={{ gap: space.sm }} testID="phone-backup">
      <Text style={label}>{SIGN_IN.phoneLabel}</Text>
      <WithPadDone screen="phone-backup">
        {(barId) => (
          <TextInput
            ref={numberBox}
            value={phone}
            editable={!wait}
            onChangeText={(t) => {
              if (wait) return;
              setPhone(mobileInput(phone, t));
              setError(null);
            }}
            {...phoneBoxProps()}
            inputAccessoryViewID={barId}
            placeholder={SIGN_IN.phoneHint}
            placeholderTextColor={color.inkFaint}
            accessibilityLabel={SIGN_IN.phoneLabel}
            testID="phone-backup-number"
            style={{
              backgroundColor: color.surfaceSunken,
              borderWidth: 1,
              borderColor: color.border,
              borderRadius: radius.md,
              paddingHorizontal: space.md,
              paddingVertical: space.sm,
              minHeight: 48,
              color: color.ink,
              fontFamily: type.bodyMedium,
              fontSize: type.size.body,
            }}
          />
        )}
      </WithPadDone>
      <VerifyTapButton
        label={PHONE_ACCOUNT_WORDS.phoneButton}
        icon="person"
        busy={wait}
        opensWhatsApp={(starting && opens) || here}
        error={error}
        onPress={() => void go()}
        testID="phone-backup-go"
      />
      <Text style={small}>{PHONE_ACCOUNT_WORDS.how}</Text>
    </View>
  );
}

function openWhatsApp(start: CheckStart): void {
  Linking.openURL(whatsAppLink(start)).catch((e: unknown) => console.warn('[phone backup] WhatsApp did not open', e));
}
