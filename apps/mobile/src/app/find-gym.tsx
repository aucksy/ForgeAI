/**
 * "Find my gym" (R-458 + F56 R-461, owner 12 Nov 2026): the member proves their number with WhatsApp (they send
 * one message from their own phone; we send nothing), and the app shows the MettleUp gym that has them on its
 * list. R-1060 (approved onboarding prototype): a found gym opens its join screen straight away (several gyms:
 * "Pick your gym"). After the join the same proof links the gym's list (findGymApi.claimIfJoined).
 * Not found (join-one-journey B1, F482): "Which gym do you train at?" -> "Scan the QR code at your gym", "Type a gym
 * code", "Try another number", "Recommend MettleUp to my gym" (the member's own share menu) or "Not now" (the Gym tab
 * door). The number that she just verified joins the gym of that QR or code with no second WhatsApp. The found card,
 * "Tell my gym" and the gym name and city boxes are gone (D24).
 * Opened from the Gym tab's no-gym screen and from MettleUp Plus -> "Find my gym". QA builds with the 'memberPlan'
 * stand-in can answer without WhatsApp (mettleup://qa-plan?find=found|none, said on screen).
 * Shared code: Android and iPhone alike (WhatsApp opens the same way on both).
 * R-891 (4 Dec 2026): also opened from Connect your gym's "Connect with my phone number" (from=connect). That member's
 * gym already uses MettleUp, so no match shows "Not on your gym's list yet" (as from the verify pop-up), and a match's
 * Join tells the Join screen to clear Connect your gym and this page once the join went through.
 */
import NetInfo from '@react-native-community/netinfo';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { mobileInput } from '@forgeai/theme';
import { ActivityIndicator, AppState, BackHandler, Linking, Share, Text, TextInput, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { getProfile } from '@/db/repos/userRepo';
import { shareOnce } from '@/lib/shareOnce';
import { VerifyTapButton } from '@/onboarding/components/VerifyTapButton';
import { useWaCheck, WaCheckWaiting } from '@/onboarding/components/WaCheckWaiting';
import { getMemberPhone } from '@/onboarding/db/dataActions';
import { backPickList } from '@/onboarding/backPick';
import { useOneAtATime } from '@/onboarding/oneAtATime';
import {
  checkProblemWords,
  FIND_GYM,
  FIND_NAME_ERROR,
  FIND_PHONE_ERROR,
  findNameBoxShown,
  findProblemWords,
  firstNameOf,
  showMobile,
  mobile10,
  stateWords,
  whatsAppLink,
  type CheckStart,
  type FoundGym,
} from '@/shop/findGym';
import { checkEnded } from '@/shop/checkEnded';
import { whyNoAnswer } from '@/shop/useBackOnline';
import { afterFailedSearch, checkStatus, findGyms, keepLooseProof, noteQaProof, proofForSearch, qaFindAnswer, rememberFound, startCheck } from '@/shop/findGymApi';
import { dropFindCheck, readFindCheck, saveFindCheck } from '@/shop/findGymCheck';
import { clearsOfflineLine } from '@/shop/offlineLine';
import { RECOMMEND_BUTTON, recommendMessage } from '@/shop/recommendGym';
import { color, radius, space, type } from '@/theme/tokens';
import { BubbleRoom } from '@/components/BubbleRoom';
import { HelpVideoButton, HelpVideoRow } from '@/components/HelpVideoRow';
import { VERIFY_PROMPT } from '@/shop/verifyPrompt';
import { CONNECT_GYM, findNoneCard, findNoneShows, joinPathFromFind } from '@/onboarding/connectGym';
import { clearFindGymAsk } from '@/onboarding/findGymAsk';
import { adultHere, askWhenDrawn } from '@/onboarding/gymFirstApi';
import { askDeskAfterFind } from '@/shop/askDeskAfterFind';
import { deskAskStep } from '@/shop/deskAskCard';
import { gymLetGo } from '@/shop/gymActions';
import { FRONT_DESK_WORDS } from '@/shop/frontDesk';
import { requestGymSection } from '@/shop/gymSectionRequest';
import { useGymShop } from '@/shop/gymStore';
import { membershipView } from '@/shop/membership';
import { keepMembership } from '@/shop/membershipKept';
import { askForCodeBox } from '@/shop/scanPoster';
import { shownNumber } from '@/shop/verifyMembership';
import { useAccount } from '@/store/accountStore';
import { NumberTaken } from '@/onboarding/components/NumberTaken';
import { TextLink } from '@/onboarding/components/WelcomeParts';
import { numberTakenButtons } from '@/onboarding/numberTaken';
import { numberCheckNow } from '@/onboarding/numberTakenApi';
import { WithPadDone } from '@/components/NumberPadDone';
import { phoneBoxProps } from '@/components/phoneBox';

type Step = { kind: 'form' } | { kind: 'taken' } | { kind: 'waiting'; start: CheckStart } | { kind: 'checking' } | { kind: 'found'; gyms: FoundGym[]; proof: string; mobile: string | null } | { kind: 'none' };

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
  // R-1060 (P, D15), join-one-journey A3: from=iphonecode = the iPhone's own ask after a sign-in with no gym (the App
  // Store passes no gym on): "Find your gym", scan, "Type a gym code" and "Skip". Skip and Back open the Workout tab.
  // Final-merge item 5: pick=back = welcome-back mode found her number at several gyms: "Pick your gym" at once,
  // with the list, proof and number the back mode already has (no second WhatsApp). No list (expired, restart) = the form.
  const { from, pick } = useLocalSearchParams<{ from?: string; pick?: string }>();
  const iphoneCode = from === 'iphonecode';
  // A Gym-tab page: back, or (opened alone or from a link) the Gym tab itself. The iPhone's own ask: the Workout tab.
  const leave = (): void => {
    if (iphoneCode) router.replace('/workout');
    else if (router.canGoBack()) router.back();
    else router.replace('/shop');
  };
  // join-one-journey A3: she finished or left the iPhone's own ask (Skip, Back, swipe back, scan, code): it never opens
  // by itself again. Only a closed app keeps it. WhatsApp in front is not leaving: the page keeps the focus.
  useFocusEffect(
    useCallback(() => {
      if (!iphoneCode) return undefined;
      return () => void clearFindGymAsk();
    }, [iphoneCode]),
  );
  const [step, setStep] = useState<Step>(() => {
    const l = pick === 'back' ? backPickList<FoundGym>() : null;
    return l && l.gyms.length > 1 ? { kind: 'found', gyms: l.gyms, proof: l.proof, mobile: l.mobile } : { kind: 'form' };
  });
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  // R-1060 (D9): the first name the app already knows (the box then stays hidden); G3: the server asked for it.
  const [knownName, setKnownName] = useState('');
  const [nameCheck, setNameCheck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** verify-tap-answers (D1): this tap opens WhatsApp. */
  const [opens, setOpens] = useState(false);
  const [qa, setQa] = useState(false);
  const asking = useRef(false);
  const tap = useOneAtATime();
  // join-one-journey B1, B5: she has a gym and no gym has her number: the ask to that gym's desk, and its words.
  const link = useGymShop((s) => s.link);
  const [adult, setAdult] = useState(false);
  const [askSending, setAskSending] = useState(false);
  const [askNote, setAskNote] = useState<{ line: string; blocked: boolean } | null>(null);
  const askTap = useOneAtATime();
  useEffect(() => {
    let live = true;
    void adultHere().then((yes) => {
      if (live) setAdult(yes);
    });
    return () => {
      live = false;
    };
  }, []);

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

  // J2: the phone closed the app while she was in WhatsApp: the check goes on when the page opens again. Not before the
  // account is known (the record is for one account), and never over something that she typed or tapped meanwhile.
  const touched = useRef(step.kind !== 'form');
  const accountReady = useAccount((s) => s.ready);
  useEffect(() => {
    if (!accountReady) return;
    let live = true;
    void readFindCheck(useAccount.getState().account?.userId ?? null).then((c) => {
      if (!c || !live || touched.current) return;
      setPhone(c.mobile);
      setName(c.first);
      setError(null);
      setStep({ kind: 'waiting', start: c.start });
    });
    return () => {
      live = false;
    };
  }, [accountReady]);

  // Row 4: the internet is back: the line "No internet" goes, and only that line.
  useEffect(() => NetInfo.addEventListener((st) => setError((now) => (clearsOfflineLine(now, st) ? null : now))), []);

  const search = useCallback(async (proof: string, first: string, mobile: string | null): Promise<void> => {
    setStep({ kind: 'checking' });
    // Final-merge item 7 (D18, G6): the proven number signs in ANOTHER MettleUp account: nothing is searched or
    // joined; "This number is on another account" (J's screen) offers another number or Verify later.
    const check = await numberCheckNow(proof);
    if (check === 'taken') {
      afterFailedSearch(proof, mobile, 'taken');
      setError(null);
      setStep({ kind: 'taken' });
      return;
    }
    // Review fix (15 Dec 2026): no answer after one retry: nothing is searched or joined; the screen's own
    // "did not work" line, and Start tries again.
    if (check === 'no-answer') {
      afterFailedSearch(proof, mobile, 'no-answer');
      setError(findProblemWords(await whyNoAnswer()));
      setStep({ kind: 'form' });
      return;
    }
    const a = await findGyms(proof, first);
    if (!a.ok) {
      afterFailedSearch(proof, mobile, a.problem);
      setError(findProblemWords(a.problem));
      setStep({ kind: 'form' });
      return;
    }
    setError(null);
    // join-one-journey B2: no gym found: the proof waits 15 minutes for the gym whose QR or code she uses next.
    if (a.gyms.length === 0) keepLooseProof(proof, mobile);
    // R-1060 (G3): on a list under another first name: ask for it once; her next tap searches again with the same proof (K1).
    if (a.gyms.length === 0 && a.nameCheck) {
      setNameCheck(true);
      setError(FIND_GYM.nameCheck);
      setStep({ kind: 'form' });
      return;
    }
    setStep(a.gyms.length > 0 ? { kind: 'found', gyms: a.gyms, proof, mobile } : { kind: 'none' });
  }, []);

  // R-1060 (D8): while the number is being verified, Back waits (no way out half-way). Both phones: Android's
  // back button is held, and iPhone's edge swipe-back is off for the same moment (on again after it).
  const navigation = useNavigation();
  // J2: she left the page (Skip, Back, swipe back, scan, code): the check does not come back. Not when the phone closes
  // the app, and not when the gym's colours draw the app afresh.
  useEffect(() => navigation.addListener('beforeRemove', () => void dropFindCheck()), [navigation]);
  useEffect(() => {
    const checking = step.kind === 'checking';
    navigation.setOptions({ gestureEnabled: !checking });
    if (!checking) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [step.kind, navigation]);

  // R-974: one check per tap (the busy flag is React state; two taps in one frame both passed it).
  const goOnce = async (stillHere: () => boolean): Promise<void> => {
    touched.current = true;
    const mobile = mobile10(phone);
    if (!mobile) return setError(FIND_PHONE_ERROR);
    const first = firstNameOf(name);
    if (!first) return setError(FIND_NAME_ERROR);
    setOpens(false);
    setBusy(true);
    setError(null);
    try {
      const stand = qaFindAnswer();
      if (stand) {
        setQa(true);
        noteQaProof(mobile);
        setStep(stand.gyms.length > 0 ? { kind: 'found', gyms: stand.gyms, proof: 'qa', mobile } : { kind: 'none' });
        return;
      }
      // K1: she verified this number a moment ago and the search failed: it runs again, with no second WhatsApp.
      const kept = proofForSearch(mobile);
      if (kept) {
        await search(kept, first, mobile);
        return;
      }
      setOpens(true);
      const r = await startCheck(mobile);
      // R-974: the screen closed while the server answered: WhatsApp never opens over the screen the member moved to.
      if (!stillHere()) return;
      if (!r.ok) return setError(checkProblemWords(r.problem));
      // J2: saved before WhatsApp opens: the phone may close the app the moment that WhatsApp is in front.
      await saveFindCheck({ start: r.start, mobile, first, person: useAccount.getState().account?.userId ?? null });
      if (!stillHere()) return void dropFindCheck();
      setStep({ kind: 'waiting', start: r.start });
      openWa(r.start);
    } finally {
      setBusy(false);
    }
  };
  const go = (): Promise<void> => tap.go(goOnce);

  // Waiting for the member's message: ask every few seconds while the app is open, and at once when it comes back.
  const waiting = step.kind === 'waiting' ? step.start : null;
  // R-658: back from WhatsApp, "Checking your number…" at once; after 20 s with nothing, "not got it yet".
  const [noAnswer, setNoAnswer] = useState(false);
  // R-1081 F422: when this screen last opened WhatsApp ("Opening WhatsApp…" until the app leaves, at most 4 s).
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const openWa = (s: CheckStart): void => {
    setOpenedAt(Date.now());
    openWhatsApp(s);
  };
  const { phase, here } = useWaCheck(waiting, error, openedAt);
  // verify-tap-answers (D2): the form stays until the app has left for WhatsApp, and its button waits. The number stays
  // the one that she verifies: it is read again when the proof arrives.
  const formShown = step.kind === 'form' || here;
  // F590: "Use another number" brings the box back empty, with the cursor in it.
  const [askNumber, setAskNumber] = useState(0);
  const numberBox = useRef<TextInput>(null);
  useEffect(() => {
    if (askNumber > 0) numberBox.current?.focus();
  }, [askNumber]);
  const wait = busy || here;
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
          void dropFindCheck();
          await search(s.proof, firstNameOf(name), mobile10(phone));
          return;
        }
        if (s.state === 'verified') {
          // The proof was handed out already (another screen took it): start again.
          setError(stateWords('expired'));
          void dropFindCheck();
          return;
        }
        const words = stateWords(s.state, s.hint);
        setError(words);
        // J2: an ended check does not come back. After a wrong number it goes on: the server still takes the code.
        if (checkEnded(words)) void dropFindCheck();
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
    // `name` is read when the proof arrives; a change while waiting is fine. The number box takes no change (`wait`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, search]);

  // `mobile` = the number that the proof is for (never the box: on "Pick your gym" the profile can fill another one in).
  const join = (proof: string, gym: FoundGym, mobile: string | null): void => {
    if (proof !== 'qa') rememberFound(proof, gym, mobile);
    // R-782 review: `from=find` tells the Join screen this came from Find my gym, not the gate QR, so a member
    // already in this gym (the verify pop-up's usual case) is not offered "Check in now" from home.
    // R-1060 (approved prototype, G and P): the join screen REPLACES this page, so Back there never shows the search.
    router.replace(joinPathFromFind(gym.joinCode, from) as never);
  };

  // R-1060 (D24): one gym found = its join screen straight away (no "You are a member of <gym>" card in between).
  const onlyGym = step.kind === 'found' && step.gyms.length === 1 ? step : null;
  useEffect(() => {
    if (onlyGym) join(onlyGym.proof, onlyGym.gyms[0], onlyGym.mobile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlyGym]);

  // R-1060 (findNone): the member's own share menu, the same message as the Gym tab door's button.
  const recommend = (): void => {
    shareOnce(() => Share.share({ message: recommendMessage() })).catch((e: unknown) => console.warn('[find-gym] share did not open', e));
  };

  // join-one-journey B1: the scanner takes the place of this page, so the old question never stays under the join.
  const scan = (): void => router.replace('/scan');

  const typeCode = (): void => {
    // G1: the code box opens on the Gym tab door (the App Store reviewer types the demo gym's code there).
    askForCodeBox(link != null);
    router.replace('/shop');
  };

  const restart = (): void => {
    void dropFindCheck();
    // An ask that still runs never moves her away from the number box.
    askTap.drop();
    setAskSending(false);
    setAskNote(null);
    setError(null);
    setStep({ kind: 'form' });
  };

  /**
   * join-one-journey B1, B5: "Ask the desk to add me", with the answers and words of the Gym tab card (deskAskStep). A
   * sent, waiting or closed request is kept and opens the Gym tab, whose card shows it; else the words show here.
   */
  const askTheDesk = (): Promise<void> =>
    askTap.go(async (stillHere) => {
      if (!link) return;
      const key = link.memberKey;
      setAskSending(true);
      setAskNote(null);
      try {
        const r = await askDeskAfterFind();
        if (!r) return;
        const s = deskAskStep(r, link.gymName, Date.now());
        // F475: the gym removed this join: the Gym tab then says so and shows how to join.
        if (s.gone) gymLetGo(key);
        if (s.answer) await keepMembership(link.memberId, s.answer, { quiet: true });
        if (!stillHere()) return;
        if (s.line) return setAskNote({ line: s.line, blocked: s.blocked });
        requestGymSection('gym');
        router.replace('/shop');
        if (r.ok && !r.linked) askWhenDrawn();
      } finally {
        if (stillHere()) setAskSending(false);
      }
    });

  // Item 7: "Use another number" on the taken card: an empty number box (the taken number would only be refused again).
  /** F590: "Use another number": the same page, with an empty number box and the cursor in it. */
  const typeAnother = (): void => {
    restart();
    setPhone('');
    setAskNumber((n) => n + 1);
  };

  const anotherNumber = (): void => {
    setPhone('');
    setError(null);
    setStep({ kind: 'form' });
  };

  const none = findNoneShows({ from, inGym: link != null, adult, askBlocked: askNote?.blocked === true });
  const notListed = link ? membershipView({ ok: false, problem: 'NOT_ON_ROSTER', gymName: link.gymName }) : null;

  // K1: the next tap needs no WhatsApp, so the line about the WhatsApp message goes, as on "Verify your gym membership".
  const noWhatsApp = proofForSearch(mobile10(phone)) !== null;

  const body = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;
  const heading = { fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink } as const;
  const label = { fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink } as const;

  const helpButton =
    formShown || step.kind === 'none' ? (
      // In the middle of the title's line, and close enough that "Find my gym" stays on one line at 360 dp.
      <View style={{ alignSelf: 'center', marginLeft: -space.md }}>
        <HelpVideoButton
          kind="join"
          spot="find"
          words={step.kind === 'none' && findNoneCard(from) !== 'list' && none.card === 'inGym' && link && notListed ? 'notOnList' : 'join'}
          busy={wait}
        />
      </View>
    ) : undefined;

  return (
    <Screen title={iphoneCode ? FIND_GYM.titleIphoneCode : FIND_GYM.title} onBack={step.kind === 'checking' ? () => undefined : leave} right={helpButton}>
      <View style={{ gap: space.lg, paddingBottom: space.xxl }} testID="find-gym-screen">
        {qa ? <Text style={{ ...body, fontFamily: type.bodySemi, color: color.accent }}>{FIND_GYM.testBuild}</Text> : null}

        {formShown ? (
          <Card style={{ gap: space.sm }}>
            <Text style={body}>{iphoneCode ? FIND_GYM.introIphoneCode : FIND_GYM.intro}</Text>
            <Text style={label}>{FIND_GYM.phoneLabel}</Text>
            <WithPadDone screen="find-gym" testID="pad-done-done-bar-find-gym">
              {(barId) => (
                <TextInput
                  ref={numberBox}
                  value={phone}
                  editable={!wait}
                  onChangeText={(t) => {
                    if (wait) return;
                    touched.current = true;
                    // R-580: "+91 98765 43210" from the keyboard -> 9876543210 (mobileInput is the limit, no maxLength).
                    setPhone(mobileInput(phone, t));
                    setError(null);
                  }}
                  {...phoneBoxProps()}
                  inputAccessoryViewID={barId}
                  placeholder={FIND_GYM.phonePlaceholder}
                  placeholderTextColor={color.inkFaint}
                  accessibilityLabel={FIND_GYM.phoneLabel}
                  testID="find-gym-phone"
                  style={inputStyle()}
                />
              )}
            </WithPadDone>
            {findNameBoxShown({ knownName, nameCheck }) ? (
              <>
                <Text style={label}>{FIND_GYM.nameLabel}</Text>
                <TextInput
                  value={name}
                  onChangeText={(t) => {
                    touched.current = true;
                    setName(t);
                    setError(null);
                  }}
                  autoCapitalize="words"
                  autoComplete="given-name"
                  textContentType="givenName"
                  maxLength={40}
                  placeholder={FIND_GYM.namePlaceholder}
                  placeholderTextColor={color.inkFaint}
                  accessibilityLabel={FIND_GYM.nameLabel}
                  testID="find-gym-name"
                  style={inputStyle()}
                />
              </>
            ) : null}
            <VerifyTapButton label={FIND_GYM.go} busy={wait} opensWhatsApp={opens || here} error={error} onPress={() => void go()} testID="find-gym-go" />
            {noWhatsApp ? null : <Text style={small}>{FIND_GYM.how}</Text>}
            <Text style={small}>{FIND_GYM.privacy}</Text>
          </Card>
        ) : null}

        {formShown && iphoneCode ? (
          <View style={{ gap: space.sm }}>
            <GhostButton label={FIND_GYM.scanAgain} icon="camera" onPress={scan} testID="find-gym-scan-again" />
            <GhostButton label={CONNECT_GYM.typeCode} onPress={typeCode} testID="find-gym-type-code" />
            <GhostButton label={FIND_GYM.skip} onPress={leave} testID="find-gym-skip" />
          </View>
        ) : null}

        {step.kind === 'waiting' && !here ? (
          <WaCheckWaiting
            phase={phase}
            start={step.start}
            title={FIND_GYM.waitingTitle}
            body={FIND_GYM.waitingBody}
            error={error}
            noAnswer={noAnswer}
            openLabel={FIND_GYM.openWhatsApp}
            startAgainLabel={FIND_GYM.startAgain}
            onOpen={() => openWa(step.start)}
            onStartAgain={restart}
            typedNumber={mobile10(phone)}
            onUseAnother={typeAnother}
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

        {step.kind === 'taken' ? (
          <NumberTaken shown={`+91 ${shownNumber(mobile10(phone) ?? phone)}`} buttons={numberTakenButtons(1)} onAnother={anotherNumber} onLater={leave} />
        ) : null}

        {step.kind === 'found' && step.gyms.length > 1 ? (
          <Card style={{ gap: space.sm }}>
            <Text accessibilityRole="header" style={heading}>
              {FIND_GYM.pickTitle}
            </Text>
            <Text style={body}>{FIND_GYM.pickBody}</Text>
            {step.gyms.map((g) => (
              <PrimaryButton key={g.gymId} label={FIND_GYM.join(g.gymName)} onPress={() => join(step.proof, g, step.mobile)} testID="find-gym-join" />
            ))}
          </Card>
        ) : null}

        {step.kind === 'none' && findNoneCard(from) === 'list' ? (
          <Card style={{ gap: space.sm }}>
            <Text accessibilityRole="header" style={heading}>
              {VERIFY_PROMPT.notOnListTitle}
            </Text>
            <Text style={body}>{VERIFY_PROMPT.notOnList}</Text>
            <PrimaryButton label={VERIFY_PROMPT.tryAgain} onPress={restart} testID="find-gym-restart" />
            <GhostButton label={FIND_GYM.skip} onPress={leave} />
          </Card>
        ) : step.kind === 'none' && none.card === 'inGym' && link && notListed ? (
          <Card style={{ gap: space.sm }}>
            {/* join-one-journey B1, B5: she has a gym: the title and line of the Gym tab card, and its two ways on. */}
            <View style={{ gap: space.sm }} testID="find-gym-none-in-gym">
              <Text accessibilityRole="header" style={heading}>
                {notListed.title}
              </Text>
              {notListed.lines.map((line) => (
                <Text key={line} style={body}>
                  {line}
                </Text>
              ))}
            </View>
            {askNote ? (
              <Text accessibilityLiveRegion="polite" style={{ ...body, color: color.ink }} testID="find-gym-ask-note">
                {askNote.line}
              </Text>
            ) : null}
            <PrimaryButton label={FIND_GYM.tryAnother} onPress={restart} testID="find-gym-in-gym-another" />
            {none.ask ? (
              <View style={{ gap: space.xs }}>
                <GhostButton label={askSending ? FRONT_DESK_WORDS.sending : FRONT_DESK_WORDS.askDesk} disabled={askSending} onPress={() => void askTheDesk()} testID="find-gym-ask-desk" />
                <Text style={{ ...small, textAlign: 'center' }}>{FRONT_DESK_WORDS.askWhat(link.gymName)}</Text>
              </View>
            ) : null}
          </Card>
        ) : step.kind === 'none' ? (
          <Card style={{ gap: space.sm }}>
            <Text accessibilityRole="header" style={heading}>
              {FIND_GYM.noneTitle}
            </Text>
            <Text style={body}>{FIND_GYM.noneBody(showMobile(phone))}</Text>
            {/* join-one-journey B1: the gym's QR or code first: the number she verified joins that gym. */}
            <PrimaryButton label={CONNECT_GYM.scan} icon="camera" onPress={scan} testID="find-gym-none-scan" />
            <GhostButton label={CONNECT_GYM.typeCode} onPress={typeCode} testID="find-gym-none-code" />
            <GhostButton label={FIND_GYM.tryAnother} onPress={restart} testID="find-gym-try-another" />
            <GhostButton label={RECOMMEND_BUTTON} icon="send" oneLine onPress={recommend} testID="find-gym-recommend" />
            {/* Prototype findNone: "Not now" is a text link, as "Type a gym code" on the door. */}
            <View style={{ alignItems: 'center' }}>
              <TextLink label={FIND_GYM.notNow} onPress={() => router.replace(iphoneCode ? '/workout' : '/shop')} testID="find-gym-not-now" />
            </View>
            <Text style={small}>{FIND_GYM.noneSmall}</Text>
          </Card>
        ) : null}

        {/* R-1334: how to join, in Hindi; the card titled "Your number is not on the list" has its own words. */}
        {formShown || step.kind === 'none' ? (
          <HelpVideoRow
            kind="join"
            spot="find"
            words={step.kind === 'none' && findNoneCard(from) !== 'list' && none.card === 'inGym' && link && notListed ? 'notOnList' : 'join'}
            busy={wait}
          />
        ) : null}
      </View>
      <BubbleRoom />
    </Screen>
  );
}

function openWhatsApp(start: CheckStart): void {
  Linking.openURL(whatsAppLink(start)).catch((e: unknown) => console.warn('[find-gym] WhatsApp did not open', e));
}
