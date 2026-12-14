/**
 * R-917 (owner-approved prototype, Sat 5 Dec 2026): "Verify your gym membership", shared by the welcome (after
 * "Join gym") and the set-up app (/verify-gym, after a join on the gym's link, or the Gym tab's verify card).
 * ONE number box (owner, 19:10 IST: no second name box), "Verify with WhatsApp", "Verify later", and under the button
 * the approved privacy line. Its results: "Checking your number…", "Not on <gym>'s list yet" (Try another number /
 * Continue to the app), or found (the host opens the gym). Every step lives in useGymFirst (onboarding/gymFirstApi.ts),
 * so a gym-colour redraw or the WhatsApp return never loses it. Shared code: Android and iPhone alike.
 */
import { mobileInput } from '@forgeai/theme';
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, TextInput, View } from 'react-native';

import { PHONE_ACCOUNT_WORDS } from '@/cloud/phoneAccount';
import { Card, GhostButton, PrimaryButton, type GhostButtonProps } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { NumberTaken } from '@/onboarding/components/NumberTaken';
import { useWaCheckPhase, WaCheckWaiting } from '@/onboarding/components/WaCheckWaiting';
import { GYM_FIRST_WORDS, signInAfterVerify } from '@/onboarding/gymFirst';
import { numberTakenButtons } from '@/onboarding/numberTaken';
import { becomeMember, contactDesk, openWhatsApp, readComeBack, restartVerify, setVerifyNumber, startVerify, tryAnotherNumber, useGymFirst, type ComeBackNote } from '@/onboarding/gymFirstApi';
import { useAccount } from '@/store/accountStore';
import { color, radius, space, type } from '@/theme/tokens';

import { becomeButton, COME_BACK_WORDS, isComeBack } from './comeBack';
import { FIND_GYM } from './findGym';
import { FRONT_DESK_WORDS, notOnListBody, notOnListButtons } from './frontDesk';
import { shownNumber, verifyPrivacyLine, verifyView } from './verifyMembership';
import { WholeWordsText } from '@/components/WholeWordsText';

/** Read when drawn: gym branding repaints the tokens. */
const inputStyle = () =>
  ({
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
  }) as const;

/** GhostButton (a frozen file) takes no test name, so the name sits on a wrapper the phone tests find (as plus.tsx). */
export function NamedGhost({ testID, ...rest }: GhostButtonProps & { testID: string }) {
  return (
    <View testID={testID}>
      <GhostButton {...rest} />
    </View>
  );
}

/** `title`: R-1023 (G2 B10/B11): a held Quiet-list join shows its waiting cards under "Join <gym>", not the verify title. */
export function VerifyMembership({ gymName, onLater, title }: { gymName: string; onLater: () => void; title?: string }) {
  const step = useGymFirst((s) => s.step);
  const start = useGymFirst((s) => s.start);
  const number = useGymFirst((s) => s.number);
  const tried = useGymFirst((s) => s.triedNumber);
  const attempt = useGymFirst((s) => s.attempt);
  const error = useGymFirst((s) => s.error);
  const noAnswer = useGymFirst((s) => s.noAnswer);
  const qa = useGymFirst((s) => s.qa);
  const notOnList = useGymFirst((s) => s.notOnList);
  const becoming = useGymFirst((s) => s.becoming);
  const becomeError = useGymFirst((s) => s.becomeError);
  // R-1055: she left for the join page or the desk; every come-back (background -> active) reads once.
  const comeBack = useGymFirst((s) => s.comeBack);
  const proofAt = useGymFirst((s) => s.proofAt);
  const left = useGymFirst((s) => s.left);
  useEffect(() => {
    if (!left) return;
    let prev: string = AppState.currentState;
    const sub = AppState.addEventListener('change', (next) => {
      if (isComeBack(prev, next)) void readComeBack();
      prev = next;
    });
    return () => sub.remove();
  }, [left]);
  // R-972: shown only on the send look; after the member comes back, R-658's "Checking your number…" step still runs.
  const saveFailed = useGymFirst((s) => s.saveFailed);
  const configured = useAccount((s) => s.configured);
  const signedIn = useAccount((s) => s.account != null);
  const [under18, setUnder18] = useState(false);
  const [busy, setBusy] = useState(false);
  const phase = useWaCheckPhase(step === 'waiting', error !== null);

  useEffect(() => {
    let live = true;
    void import('@/cloud/copySync')
      .then((m) => m.profileUnder18())
      .then((u) => {
        if (live) setUnder18(u);
      })
      .catch((e: unknown) => console.warn('[verify] could not read the age', e));
    return () => {
      live = false;
    };
  }, []);

  const signsInToo = configured && signInAfterVerify({ signedIn, under18 });
  const body = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;
  const label = { fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;

  // R-1059 (J1, J11, D18): the proven number signs in another account: nothing joined; another number or Verify later.
  // She is signed in here, so moving to that account is a Settings step (the move line), never a join.
  if (step === 'taken') {
    return <NumberTaken shown={`+91 ${shownNumber(tried)}`} buttons={numberTakenButtons(1)} onAnother={tryAnotherNumber} onLater={onLater} />;
  }

  const go = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      await startVerify();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.lg }} testID="verify-membership">
      <View style={{ gap: space.xs }}>
        <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h1, color: color.ink, letterSpacing: -0.5 }}>
          {title ?? GYM_FIRST_WORDS.verifyTitle}
        </WholeWordsText>
        {/* R-950: on the not-on-list card the sub line is the gym's name (approved prototype). */}
        <Text style={{ ...body, fontSize: type.size.body, lineHeight: 22 }}>
          {verifyView(step) === 'notOnList' ? gymName : GYM_FIRST_WORDS.verifyBody(gymName)}
        </Text>
      </View>
      {qa ? <Text style={{ ...body, fontFamily: type.bodySemi, color: color.accent }}>{FIND_GYM.testBuild}</Text> : null}

      {step === 'form' ? (
        <Card style={{ gap: space.sm }}>
          {attempt > 1 ? <Text style={{ ...body, color: color.ink }}>{GYM_FIRST_WORDS.verifyOther(gymName)}</Text> : null}
          <Text style={label}>{GYM_FIRST_WORDS.numberLabel}</Text>
          <TextInput
            value={number}
            onChangeText={(t) => setVerifyNumber(mobileInput(number, t))}
            keyboardType="phone-pad"
            autoComplete="tel-national"
            textContentType="telephoneNumber"
            placeholder="e.g. 98765 43210"
            placeholderTextColor={color.inkFaint}
            accessibilityLabel={GYM_FIRST_WORDS.numberLabel}
            returnKeyType="go"
            onSubmitEditing={() => void go()}
            testID="verify-membership-number"
            style={inputStyle()}
          />
          <InlineError message={error} />
          <PrimaryButton label={GYM_FIRST_WORDS.verifyButton} loading={busy} onPress={() => void go()} testID="verify-membership-go" />
          <Text style={small}>{FIND_GYM.how}</Text>
          <Text style={small} testID="verify-membership-privacy">
            {verifyPrivacyLine(signsInToo)}
          </Text>
          <NamedGhost label={GYM_FIRST_WORDS.verifyLater} onPress={onLater} testID="verify-membership-later" />
        </Card>
      ) : null}

      {(step === 'waiting' || step === 'saving' || step === 'checking') && start ? (
        <WaCheckWaiting
          phase={step === 'waiting' ? phase : 'checking'}
          start={start}
          title={FIND_GYM.waitingTitle}
          body={GYM_FIRST_WORDS.verifyWaitingBody}
          error={error ?? (saveFailed && phase === 'send' ? GYM_FIRST_WORDS.saveFailed : null)}
          noAnswer={noAnswer}
          openLabel={FIND_GYM.openWhatsApp}
          startAgainLabel={FIND_GYM.startAgain}
          onOpen={() => openWhatsApp(start)}
          onStartAgain={restartVerify}
          busyLine={step === 'saving' ? PHONE_ACCOUNT_WORDS.saving : step === 'checking' ? GYM_FIRST_WORDS.checking : null}
          testID="verify-membership-waiting"
        />
      ) : null}

      {verifyView(step) === 'notOnList' ? <NotOnListCard tried={tried} under18={under18} busy={becoming} error={becomeError} buttons={notOnListButtons(notOnList, under18)} onLater={onLater} comeBack={comeBack} proofAt={proofAt} gymName={gymName} /> : null}

      {step === 'found' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessibilityLiveRegion="polite">
          <ActivityIndicator color={color.accent} />
          <Text style={{ ...body, color: color.ink }}>{GYM_FIRST_WORDS.opening(gymName)}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * R-950 (approved prototype, 9 Dec 2026): "Your number is not on the list", the number with "Change", then "Become a
 * member" (adults, a gym that takes members online) and "Contact the front desk" (WhatsApp) or "Call the front desk"
 * (a number not on WhatsApp); no contact button when the gym saved no number. "Skip for now" goes on to the app.
 */
function NotOnListCard({
  tried,
  under18,
  busy,
  error,
  buttons,
  onLater,
  comeBack,
  proofAt,
  gymName,
}: {
  tried: string;
  under18: boolean;
  busy: boolean;
  error: string | null;
  buttons: ReturnType<typeof notOnListButtons>;
  onLater: () => void;
  comeBack: ComeBackNote | null;
  proofAt: number | null;
  gymName: string;
}) {
  const body = { fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary } as const;
  const deskLabel = buttons.desk === 'call' ? FRONT_DESK_WORDS.call : FRONT_DESK_WORDS.contact;
  // Under 18 (or no "Become a member"), the desk is the one next step, so it is the main button.
  const deskMain = !buttons.become;
  // R-1055 row 1: her form arrived. "Request sent" with Continue (the same way on as "Skip for now"); no "Become a
  // member" any more, so she never pays twice.
  if (comeBack === 'sent') {
    return (
      <View style={{ gap: space.md }}>
        <Card style={{ gap: space.md }}>
          <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, lineHeight: 25, color: color.ink }} testID="verify-membership-sent">
            {COME_BACK_WORDS.sentTitle(gymName)}
          </Text>
          {COME_BACK_WORDS.sentLines.map((l) => (
            <Text key={l} style={body}>
              {l}
            </Text>
          ))}
          <PrimaryButton label={COME_BACK_WORDS.continue} onPress={onLater} testID="verify-membership-continue" />
        </Card>
      </View>
    );
  }
  // R-1055 rows 1 and 3: "Become a member", or "Verify your number again" once the proof is older than 15 minutes.
  const become = becomeButton({ buttons, proofAtMs: proofAt, nowMs: Date.now(), sent: false });
  const note =
    comeBack === 'gaveUp' ? COME_BACK_WORDS.gaveUp : comeBack === 'deskWait' ? COME_BACK_WORDS.deskLine : comeBack === 'offline' ? COME_BACK_WORDS.offline : null;
  const tryAgain = comeBack === 'deskWait' || comeBack === 'offline';
  return (
    <View style={{ gap: space.md }}>
      <Card style={{ gap: space.md }}>
        <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, lineHeight: 25, color: color.ink }}>
          {FRONT_DESK_WORDS.title}
        </Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: color.surfaceSunken,
            borderRadius: radius.md,
            paddingHorizontal: space.md,
            minHeight: 48,
          }}
        >
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }} testID="verify-membership-tried">
            {shownNumber(tried)}
          </Text>
          <Pressable
            onPress={tryAnotherNumber}
            accessibilityRole="button"
            accessibilityLabel={FRONT_DESK_WORDS.change}
            hitSlop={8}
            style={{ minHeight: 48, justifyContent: 'center', paddingLeft: space.md }}
            testID="verify-membership-change"
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent }}>{FRONT_DESK_WORDS.change}</Text>
          </Pressable>
        </View>
        <Text style={body}>{notOnListBody(buttons, under18)}</Text>
        {note ? (
          <Text style={{ ...body, color: color.ink }} testID="verify-membership-come-back">
            {note}
          </Text>
        ) : null}
        {tryAgain ? <PrimaryButton label={COME_BACK_WORDS.tryAgain} onPress={() => void readComeBack()} testID="verify-membership-try-again" /> : null}
        {become === 'become' && !tryAgain ? (
          <PrimaryButton label={FRONT_DESK_WORDS.become} loading={busy} onPress={() => void becomeMember()} testID="verify-membership-become" />
        ) : null}
        {become === 'verifyAgain' || comeBack === 'verifyAgain' ? (
          <PrimaryButton label={COME_BACK_WORDS.verifyAgain} onPress={tryAnotherNumber} testID="verify-membership-verify-again" />
        ) : null}
        <InlineError message={error} />
        {buttons.desk && deskMain ? <PrimaryButton label={deskLabel} onPress={contactDesk} testID="verify-membership-desk" /> : null}
        {buttons.desk && !deskMain ? <NamedGhost label={deskLabel} onPress={contactDesk} testID="verify-membership-desk" /> : null}
        {!buttons.desk ? <Text style={{ ...body, color: color.ink }}>{FRONT_DESK_WORDS.askAtDesk}</Text> : null}
      </Card>
      <NamedGhost label={FRONT_DESK_WORDS.skip} onPress={onLater} testID="verify-membership-skip" />
    </View>
  );
}
