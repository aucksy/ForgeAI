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
import { ActivityIndicator, Text, TextInput, View } from 'react-native';

import { PHONE_ACCOUNT_WORDS } from '@/cloud/phoneAccount';
import { Card, GhostButton, PrimaryButton, type GhostButtonProps } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { useWaCheckPhase, WaCheckWaiting } from '@/onboarding/components/WaCheckWaiting';
import { GYM_FIRST_WORDS, signInAfterVerify } from '@/onboarding/gymFirst';
import { openWhatsApp, restartVerify, setVerifyNumber, startVerify, tryAnotherNumber, useGymFirst } from '@/onboarding/gymFirstApi';
import { useAccount } from '@/store/accountStore';
import { color, radius, space, type } from '@/theme/tokens';

import { FIND_GYM } from './findGym';
import { shownNumber, verifyPrivacyLine, verifyView } from './verifyMembership';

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

export function VerifyMembership({ gymName, onLater }: { gymName: string; onLater: () => void }) {
  const step = useGymFirst((s) => s.step);
  const start = useGymFirst((s) => s.start);
  const number = useGymFirst((s) => s.number);
  const tried = useGymFirst((s) => s.triedNumber);
  const attempt = useGymFirst((s) => s.attempt);
  const error = useGymFirst((s) => s.error);
  const noAnswer = useGymFirst((s) => s.noAnswer);
  const qa = useGymFirst((s) => s.qa);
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
        <Text accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h1, color: color.ink, letterSpacing: -0.5 }}>
          {GYM_FIRST_WORDS.verifyTitle}
        </Text>
        <Text style={{ ...body, fontSize: type.size.body, lineHeight: 22 }}>{GYM_FIRST_WORDS.verifyBody(gymName)}</Text>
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
          error={error}
          noAnswer={noAnswer}
          openLabel={FIND_GYM.openWhatsApp}
          startAgainLabel={FIND_GYM.startAgain}
          onOpen={() => openWhatsApp(start)}
          onStartAgain={restartVerify}
          busyLine={step === 'saving' ? PHONE_ACCOUNT_WORDS.saving : step === 'checking' ? GYM_FIRST_WORDS.checking : null}
          testID="verify-membership-waiting"
        />
      ) : null}

      {verifyView(step) === 'notOnList' ? (
        <Card style={{ gap: space.sm }}>
          <Text accessibilityRole="header" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
            {GYM_FIRST_WORDS.notOnListTitle(gymName)}
          </Text>
          <Text style={body}>{GYM_FIRST_WORDS.notOnListBody(gymName, shownNumber(tried))}</Text>
          <PrimaryButton label={GYM_FIRST_WORDS.tryAnother} onPress={tryAnotherNumber} testID="verify-membership-try-another" />
          <NamedGhost label={GYM_FIRST_WORDS.continueApp} onPress={onLater} testID="verify-membership-continue" />
          <Text style={small}>{GYM_FIRST_WORDS.stillIn(gymName)}</Text>
        </Card>
      ) : null}

      {step === 'found' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessibilityLiveRegion="polite">
          <ActivityIndicator color={color.accent} />
          <Text style={{ ...body, color: color.ink }}>{GYM_FIRST_WORDS.opening(gymName)}</Text>
        </View>
      ) : null}
    </View>
  );
}
