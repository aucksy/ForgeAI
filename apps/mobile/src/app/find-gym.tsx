/**
 * "Find my gym" (R-458 + F56 R-461, owner 12 Nov 2026): the member proves their number with WhatsApp (they send
 * one message from their own phone; we send nothing), and the app shows the MettleUp gym that has them on its
 * list with a plan running today: "You are a member of Iron Temple. Iron Temple gives you every MettleUp feature
 * free. Join through your gym" -> "Join Iron Temple" (the usual Join screen, which asks first). After the join the
 * same proof links the gym's list (findGymApi.claimIfJoined), so every paid feature opens at once.
 * Not found: "You can unlock every feature free if your gym uses MettleUp" -> "Tell my gym" (the member's own share
 * menu, a ready message with the link; the gym's name and city, if typed, go to MettleUp as a lead, never the
 * member's number) or "Skip".
 * Opened from the Gym tab's no-gym screen and from MettleUp Plus -> "Find my gym". QA builds with the 'memberPlan'
 * stand-in can answer without WhatsApp (mettleup://qa-plan?find=found|none, said on screen).
 * Shared code: Android and iPhone alike (WhatsApp opens the same way on both).
 * R-891 (4 Dec 2026): also opened from Connect your gym's "Connect with my phone number" (from=connect). That member's
 * gym already uses MettleUp, so no match shows "Not on your gym's list yet" (as from the verify pop-up), and a match's
 * Join tells the Join screen to clear Connect your gym and this page once the join went through.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mobileInput } from '@forgeai/theme';
import { ActivityIndicator, AppState, BackHandler, Linking, Share, Text, TextInput, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { getProfile } from '@/db/repos/userRepo';
import { tinyDateWithYear, todayISO } from '@/lib/date';
import { useWaCheckPhase, WaCheckWaiting } from '@/onboarding/components/WaCheckWaiting';
import { getMemberPhone } from '@/onboarding/db/dataActions';
import { useOneAtATime } from '@/onboarding/oneAtATime';
import {
  checkProblemWords,
  FIND_GYM,
  FIND_NAME_ERROR,
  FIND_PHONE_ERROR,
  findNameBoxShown,
  findProblemWords,
  firstNameOf,
  leadFrom,
  mobile10,
  stateWords,
  tellGymMessage,
  whatsAppLink,
  type CheckStart,
  type FoundGym,
} from '@/shop/findGym';
import { checkStatus, findGyms, qaFindAnswer, rememberFound, sendGymLead, startCheck } from '@/shop/findGymApi';
import { color, radius, space, type } from '@/theme/tokens';
import { BubbleRoom } from '@/components/BubbleRoom';
import { VERIFY_PROMPT } from '@/shop/verifyPrompt';
import { CONNECT_GYM, findNoneCard, joinPathFromFind } from '@/onboarding/connectGym';
import { askForCodeBox } from '@/shop/scanPoster';

type Step = { kind: 'form' } | { kind: 'waiting'; start: CheckStart } | { kind: 'checking' } | { kind: 'found'; gyms: FoundGym[]; proof: string } | { kind: 'none' };

const POLL_MS = 3000;

/** The Gym tab's box look (as ShopParts.shopInputStyle; not imported so this page pulls in no shop words). */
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

/**
 * R-1060 (I17, D16): opens on both phones whatever the plan switch, because it is the Gym tab door's first button
 * (it used to open only while MettleUp Plus was switched on, F217).
 */
export default function FindGymScreen() {
  const router = useRouter();
  // R-782: opened from the verify pop-up after a join (the member already joined; the gym must have the number).
  // R-891: or from Connect your gym's phone button (from=connect).
  // R-1060 (P, D15): from=iphonecode = an iPhone whose gym code the App Store lost after a QR scan (straight after
  // sign-in): "Find your gym", "Scan the gym’s QR again", "Type a gym code" and "Skip" (to the Gym tab door).
  const { from } = useLocalSearchParams<{ from?: string }>();
  const iphoneCode = from === 'iphonecode';
  // A Gym-tab page: back, or (opened alone, from a link, or after sign-in) the Gym tab itself.
  const leave = (): void => {
    if (!iphoneCode && router.canGoBack()) router.back();
    else router.replace('/shop');
  };
  const [step, setStep] = useState<Step>({ kind: 'form' });
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  // R-1060 (D9): the first name the app already knows (the box then stays hidden); G3: the server asked for it.
  const [knownName, setKnownName] = useState('');
  const [nameCheck, setNameCheck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [qa, setQa] = useState(false);
  const [gymName, setGymName] = useState('');
  const [city, setCity] = useState('');
  const asking = useRef(false);
  const tap = useOneAtATime();

  // The number and first name the member already gave the app (both can be changed here).
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        // Each read on its own: a missing number must not lose the name (and the other way round). Logged, then empty.
        const [p, prof] = await Promise.all([
          getMemberPhone().catch((e: unknown) => {
            console.warn('[find-gym] could not read the saved number; the box starts empty', e);
            return null;
          }),
          getProfile().catch((e: unknown) => {
            console.warn('[find-gym] could not read the profile name; the box starts empty', e);
            return null;
          }),
        ]);
        if (!live) return;
        if (p) setPhone((now) => now || p);
        const first = firstNameOf(prof?.name);
        if (first) {
          setName((now) => now || first);
          setKnownName(first);
        }
      } catch (e) {
        console.warn('[find-gym] could not read the profile', e);
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  const search = useCallback(async (proof: string, first: string): Promise<void> => {
    setStep({ kind: 'checking' });
    const a = await findGyms(proof, first);
    if (!a.ok) {
      setError(findProblemWords(a.problem));
      setStep({ kind: 'form' });
      return;
    }
    setError(null);
    // R-1060 (G3): on a list under another first name: ask for it once, then she verifies again.
    if (a.gyms.length === 0 && a.nameCheck) {
      setNameCheck(true);
      setError(FIND_GYM.nameCheck);
      setStep({ kind: 'form' });
      return;
    }
    setStep(a.gyms.length > 0 ? { kind: 'found', gyms: a.gyms, proof } : { kind: 'none' });
  }, []);

  // R-1060 (D8): while the number is being verified, Back waits (no way out half-way).
  useEffect(() => {
    if (step.kind !== 'checking') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [step.kind]);

  // R-974: one check per tap (the busy flag is React state; two taps in one frame both passed it).
  const goOnce = async (stillHere: () => boolean): Promise<void> => {
    const mobile = mobile10(phone);
    if (!mobile) return setError(FIND_PHONE_ERROR);
    const first = firstNameOf(name);
    if (!first) return setError(FIND_NAME_ERROR);
    setBusy(true);
    setError(null);
    try {
      const stand = qaFindAnswer();
      if (stand) {
        setQa(true);
        setStep(stand.gyms.length > 0 ? { kind: 'found', gyms: stand.gyms, proof: 'qa' } : { kind: 'none' });
        return;
      }
      const r = await startCheck(mobile);
      // R-974: the screen closed while the server answered: WhatsApp never opens over the screen the member moved to.
      if (!stillHere()) return;
      if (!r.ok) return setError(checkProblemWords(r.problem));
      setStep({ kind: 'waiting', start: r.start });
      openWhatsApp(r.start);
    } finally {
      setBusy(false);
    }
  };
  const go = (): Promise<void> => tap.go(goOnce);

  // Waiting for the member's message: ask every few seconds while the app is open, and at once when it comes back.
  const waiting = step.kind === 'waiting' ? step.start : null;
  // R-658: back from WhatsApp, "Checking your number…" at once; after 20 s with nothing, "not got it yet".
  const [noAnswer, setNoAnswer] = useState(false);
  const phase = useWaCheckPhase(waiting !== null, error !== null);
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    const look = async (): Promise<void> => {
      if (asking.current || !live) return;
      asking.current = true;
      try {
        const s = await checkStatus(waiting.id);
        if (!live) return;
        // R-658: no answer at all (no internet) is said calmly at the 20 seconds.
        setNoAnswer(!s);
        if (!s) return;
        if (s.state === 'verified' && s.proof) {
          live = false;
          await search(s.proof, firstNameOf(name));
          return;
        }
        if (s.state === 'verified') {
          // The proof was handed out already (another screen took it): start again.
          setError(stateWords('expired'));
          return;
        }
        setError(stateWords(s.state, s.hint));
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
    // `name` is read when the proof arrives; a change while waiting is fine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, search]);

  const join = (proof: string, gym: FoundGym): void => {
    if (proof !== 'qa') rememberFound(proof, gym, mobile10(phone));
    // R-782 review: `from=find` tells the Join screen this came from Find my gym, not the gate QR, so a member
    // already in this gym (the verify pop-up's usual case) is not offered "Check in now" from home.
    // R-891: from Connect your gym, the Join screen also clears that screen and this page after the join.
    router.push(joinPathFromFind(gym.joinCode, from) as never);
  };

  const tell = (): void => {
    const lead = leadFrom(gymName, city);
    if (lead && !qa) void sendGymLead(lead);
    Share.share({ message: tellGymMessage(gymName) }).catch((e: unknown) => console.warn('[find-gym] share did not open', e));
  };

  const typeCode = (): void => {
    // G1: the code box opens on the Gym tab door (the App Store reviewer types the demo gym's code there).
    askForCodeBox();
    router.replace('/shop');
  };

  const restart = (): void => {
    setError(null);
    setStep({ kind: 'form' });
  };

  const body = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;
  const heading = { fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink } as const;
  const label = { fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink } as const;

  return (
    <Screen title={iphoneCode ? FIND_GYM.titleIphoneCode : FIND_GYM.title} onBack={step.kind === 'checking' ? () => undefined : leave}>
      <View style={{ gap: space.lg, paddingBottom: space.xxl }} testID="find-gym-screen">
        {qa ? <Text style={{ ...body, fontFamily: type.bodySemi, color: color.accent }}>{FIND_GYM.testBuild}</Text> : null}

        {step.kind === 'form' ? (
          <Card style={{ gap: space.sm }}>
            <Text style={body}>{iphoneCode ? FIND_GYM.introIphoneCode : FIND_GYM.intro}</Text>
            <Text style={label}>{FIND_GYM.phoneLabel}</Text>
            <TextInput
              value={phone}
              onChangeText={(t) => {
                // R-580: "+91 98765 43210" from the keyboard -> 9876543210 (mobileInput is the limit, no maxLength).
                setPhone(mobileInput(phone, t));
                setError(null);
              }}
              keyboardType="phone-pad"
              autoComplete="tel-national"
              textContentType="telephoneNumber"
              placeholder={FIND_GYM.phonePlaceholder}
              placeholderTextColor={color.inkFaint}
              accessibilityLabel={FIND_GYM.phoneLabel}
              testID="find-gym-phone"
              style={inputStyle()}
            />
            {findNameBoxShown({ knownName, nameCheck }) ? (
              <>
                <Text style={label}>{FIND_GYM.nameLabel}</Text>
                <TextInput
                  value={name}
                  onChangeText={(t) => {
                    setName(t);
                    setError(null);
                  }}
                  autoCapitalize="words"
                  autoComplete="name-given"
                  maxLength={40}
                  placeholder={FIND_GYM.namePlaceholder}
                  placeholderTextColor={color.inkFaint}
                  accessibilityLabel={FIND_GYM.nameLabel}
                  testID="find-gym-name"
                  style={inputStyle()}
                />
              </>
            ) : null}
            <InlineError message={error} />
            <PrimaryButton label={FIND_GYM.go} loading={busy} onPress={() => void go()} testID="find-gym-go" />
            <Text style={small}>{FIND_GYM.how}</Text>
            <Text style={small}>{FIND_GYM.privacy}</Text>
          </Card>
        ) : null}

        {step.kind === 'form' && iphoneCode ? (
          <View style={{ gap: space.sm }}>
            <GhostButton label={FIND_GYM.scanAgain} icon="camera" onPress={() => router.push('/scan')} testID="find-gym-scan-again" />
            <GhostButton label={CONNECT_GYM.typeCode} onPress={typeCode} testID="find-gym-type-code" />
            <GhostButton label={FIND_GYM.skip} onPress={leave} testID="find-gym-skip" />
          </View>
        ) : null}

        {step.kind === 'waiting' ? (
          <WaCheckWaiting
            phase={phase}
            start={step.start}
            title={FIND_GYM.waitingTitle}
            body={FIND_GYM.waitingBody}
            error={error}
            noAnswer={noAnswer}
            openLabel={FIND_GYM.openWhatsApp}
            startAgainLabel={FIND_GYM.startAgain}
            onOpen={() => openWhatsApp(step.start)}
            onStartAgain={restart}
            testID="find-gym-waiting"
          />
        ) : null}

        {step.kind === 'checking' ? (
          <View style={{ gap: space.sm, alignItems: 'center', paddingVertical: space.xl }} testID="find-gym-checking">
            <ActivityIndicator color={color.accent} />
            <Text style={heading}>{FIND_GYM.checking}</Text>
            <Text style={body}>{FIND_GYM.checkingSub}</Text>
          </View>
        ) : null}

        {step.kind === 'found'
          ? step.gyms.map((g) => (
              <Card key={g.gymId} style={{ gap: space.sm }}>
                <Text accessibilityRole="header" style={heading}>
                  {FIND_GYM.foundTitle(g.gymName)}
                </Text>
                <Text style={body}>{FIND_GYM.foundBody(g.gymName)}</Text>
                <Text style={small}>{g.pass ? FIND_GYM.foundPass : g.endsOn ? FIND_GYM.foundEnds(tinyDateWithYear(g.endsOn, todayISO())) : ''}</Text>
                <PrimaryButton label={FIND_GYM.join(g.gymName)} onPress={() => join(step.proof, g)} testID="find-gym-join" />
              </Card>
            ))
          : null}

        {step.kind === 'none' && findNoneCard(from) === 'list' ? (
          <Card style={{ gap: space.sm }}>
            <Text accessibilityRole="header" style={heading}>
              {VERIFY_PROMPT.notOnListTitle}
            </Text>
            <Text style={body}>{VERIFY_PROMPT.notOnList}</Text>
            <PrimaryButton label={VERIFY_PROMPT.tryAgain} onPress={restart} testID="find-gym-restart" />
            <GhostButton label={FIND_GYM.skip} onPress={leave} />
          </Card>
        ) : step.kind === 'none' ? (
          <Card style={{ gap: space.sm }}>
            <Text accessibilityRole="header" style={heading}>
              {FIND_GYM.notFoundTitle}
            </Text>
            <Text style={body}>{FIND_GYM.notFoundBody}</Text>
            <Text style={small}>{FIND_GYM.notFoundWhy}</Text>
            <TextInput
              value={gymName}
              onChangeText={setGymName}
              autoCapitalize="words"
              maxLength={80}
              placeholder={FIND_GYM.gymNameLabel}
              placeholderTextColor={color.inkFaint}
              accessibilityLabel={FIND_GYM.gymNameLabel}
              style={inputStyle()}
            />
            <TextInput
              value={city}
              onChangeText={setCity}
              autoCapitalize="words"
              maxLength={40}
              placeholder={FIND_GYM.cityLabel}
              placeholderTextColor={color.inkFaint}
              accessibilityLabel={FIND_GYM.cityLabel}
              style={inputStyle()}
            />
            <Text style={small}>{FIND_GYM.leadNote}</Text>
            <PrimaryButton label={FIND_GYM.tell} onPress={tell} testID="find-gym-tell" />
            <GhostButton label={FIND_GYM.skip} onPress={leave} />
          </Card>
        ) : null}
      </View>
      <BubbleRoom />
    </Screen>
  );
}

function openWhatsApp(start: CheckStart): void {
  Linking.openURL(whatsAppLink(start)).catch((e: unknown) => console.warn('[find-gym] WhatsApp did not open', e));
}
