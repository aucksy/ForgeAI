/**
 * R-917 (owner-approved prototype, Sat 5 Dec 2026): "Verify your gym membership", shared by the welcome (after
 * "Join gym") and the set-up app (/verify-gym, after a join on the gym's link, or the Gym tab's verify card).
 * ONE number box (owner, 19:10 IST: no second name box), "Verify with WhatsApp", "Verify later", and under the button
 * the approved privacy line. Its results: "Checking your number…", "Not on <gym>'s list yet" (Try another number /
 * Continue to the app), or found (the host opens the gym). Every step lives in useGymFirst (onboarding/gymFirstApi.ts),
 * so a gym-colour redraw or the WhatsApp return never loses it. Shared code: Android and iPhone alike.
 */
import { mobileInput } from '@forgeai/theme';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, TextInput, View } from 'react-native';

import { HelpVideoButton, HelpVideoRow } from '@/components/HelpVideoRow';
import { Card, GhostButton, PrimaryButton, type GhostButtonProps } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { NumberTaken } from '@/onboarding/components/NumberTaken';
import { VerifyTapButton } from '@/onboarding/components/VerifyTapButton';
import { useWaCheck, WaCheckWaiting } from '@/onboarding/components/WaCheckWaiting';
import { GYM_FIRST_WORDS, signInAfterVerify } from '@/onboarding/gymFirst';
import { numberTakenButtons } from '@/onboarding/numberTaken';
import { askAnotherNumber, askDesk, becomeMember, contactDesk, joinAgain, joinAsksWhatsApp, keptProof, numberAsked, openWhatsApp, readComeBack, restartVerify, setVerifyNumber, startVerify, tryAnotherNumber, useGymFirst } from '@/onboarding/gymFirstApi';
import { JOIN_QUIET_WORDS, keptNumberTyped } from '@/onboarding/joinQuiet';
import { joinVideoOnVerify } from '@/lib/helpVideos';
import { useAccount } from '@/store/accountStore';
import { color, radius, space, type } from '@/theme/tokens';

import { COME_BACK_WORDS, isComeBack, notOnListShow, type NotOnListShow } from './comeBack';
import { FIND_GYM, mobile10 } from './findGym';
import { useBackOnline } from './useBackOnline';
import { deskKind, FRONT_DESK_WORDS, notOnListBody, notOnListButtons } from './frontDesk';
import { shownNumber, verifyNumber, verifyPrivacyLine, verifySaysWhatsApp, verifyShows } from './verifyMembership';
import { WholeWordsText } from '@/components/WholeWordsText';
import { WithPadDone } from '@/components/NumberPadDone';
import { phoneBoxProps } from '@/components/phoneBox';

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

/**
 * `title`: R-1023 (G2 B10/B11): a held Quiet-list join shows its waiting cards under "Join <gym>", not the verify title.
 * `joinCode`: join-one-journey B2: the gym of the app's held join (InviteScreen, "Switch to <gym>"): a number that she
 * verified a moment ago needs no WhatsApp. Never from /verify-gym: she comes there to verify another number.
 * `onJoinAgain`: join-one-journey F475: "Join again" on the "no longer joined" card, for a page that must open the join
 * page itself (/verify-gym). Without it the page under the card becomes the join form (the welcome, InviteScreen).
 */
export function VerifyMembership({
  gymName,
  onLater,
  title,
  joinCode,
  onJoinAgain,
}: {
  gymName: string;
  onLater: () => void;
  title?: string;
  joinCode?: string;
  onJoinAgain?: () => Promise<void>;
}) {
  const step = useGymFirst((s) => s.step);
  const start = useGymFirst((s) => s.start);
  const error = useGymFirst((s) => s.error);
  const openedAt = useGymFirst((s) => s.openedAt);
  useBackOnline(error, () => useGymFirst.setState({ error: null }));
  const { phase, here } = useWaCheck(step === 'waiting' ? start : null, error, openedAt);
  // verify-tap-answers (D2): the form stays until the app has left for WhatsApp. Only for what is drawn.
  const shownStep = here ? 'form' : step;
  // join-one-journey B2: what this step draws; a join with a kept number has no WhatsApp message (`start` is null).
  const shows = verifyShows(shownStep, start != null);
  const number = useGymFirst((s) => s.number);
  const noWhatsApp = keptNumberTyped(number, joinCode ? (keptProof(joinCode)?.mobile ?? null) : null);
  const tried = useGymFirst((s) => s.triedNumber);
  const attempt = useGymFirst((s) => s.attempt);
  const noAnswer = useGymFirst((s) => s.noAnswer);
  const qa = useGymFirst((s) => s.qa);
  const notOnList = useGymFirst((s) => s.notOnList);
  const becoming = useGymFirst((s) => s.becoming);
  const becomeError = useGymFirst((s) => s.becomeError);
  // R-1055: she left for the join page or the desk; every come-back (background -> active) reads once.
  const comeBack = useGymFirst((s) => s.comeBack);
  const proofAt = useGymFirst((s) => s.proofAt);
  const left = useGymFirst((s) => s.left);
  const requestSent = useGymFirst((s) => s.requestSent);
  const joiningAgain = useGymFirst((s) => s.joiningAgain);
  // 1b (design E8, E9): the desk request's busy flags and words.
  const asking = useGymFirst((s) => s.asking);
  const reading = useGymFirst((s) => s.reading);
  const askError = useGymFirst((s) => s.askError);
  const askBlocked = useGymFirst((s) => s.askBlocked);
  const notYet = useGymFirst((s) => s.notYet);
  useEffect(() => {
    if (!left) return;
    let prev: string = AppState.currentState;
    const sub = AppState.addEventListener('change', (next) => {
      if (isComeBack(prev, next)) void readComeBack('appFront');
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
  /** A tap at work; a ref, so a second tap in the same frame does nothing. */
  const working = useRef(false);
  /** verify-tap-answers (D1): this tap opens WhatsApp. */
  const [opens, setOpens] = useState(false);
  /** The page waits: nothing starts a second time, and the number stays the one that she verifies. */
  const wait = busy || here;

  // F590: "Use another number" brings this box back empty, with the cursor in it.
  const askNumber = useGymFirst((s) => s.askNumber);
  const numberBox = useRef<TextInput>(null);
  useEffect(() => {
    if (!askNumber || shows !== 'form' || !numberBox.current) return;
    numberAsked();
    numberBox.current.focus();
  }, [askNumber, shows]);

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
  // A title such as "Join <gym>" names the gym already: the name does not stand there two times.
  const subLine = verifySaysWhatsApp(shownStep, start != null, noWhatsApp) ? GYM_FIRST_WORDS.verifyBody(gymName) : title ? null : gymName;
  const body = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;
  const label = { fontFamily: type.bodySemi, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;

  // R-1059 (J1, J11, D18): the proven number signs in another account: nothing joined; another number or Verify later.
  // She is signed in here, so moving to that account is a Settings step (the move line), never a join.
  if (step === 'taken') {
    return <NumberTaken shown={`+91 ${shownNumber(tried)}`} buttons={numberTakenButtons(1)} onAnother={tryAnotherNumber} onLater={onLater} />;
  }

  const go = async (): Promise<void> => {
    if (working.current || wait) return;
    working.current = true;
    setOpens(verifyNumber(number).ok && joinAsksWhatsApp(null, number));
    setBusy(true);
    try {
      await startVerify();
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.lg }} testID="verify-membership">
      <View style={{ gap: space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
          <WholeWordsText accessibilityRole="header" style={{ flex: 1, fontFamily: type.display, fontSize: type.size.h1, color: color.ink, letterSpacing: -0.5 }}>
            {title ?? GYM_FIRST_WORDS.verifyTitle}
          </WholeWordsText>
          {joinVideoOnVerify(shows, null) ? <HelpVideoButton kind="join" spot="verify" busy={wait} /> : null}
        </View>
        {/* R-950: on the not-on-list card the sub line is the gym's name (approved prototype); also on a join that
            needs no WhatsApp message. */}
        {subLine ? <Text style={{ ...body, fontSize: type.size.body, lineHeight: 22 }}>{subLine}</Text> : null}
      </View>
      {qa ? <Text style={{ ...body, fontFamily: type.bodySemi, color: color.accent }}>{FIND_GYM.testBuild}</Text> : null}

      {shows === 'form' ? (
        <>
        <Card style={{ gap: space.sm }}>
          {attempt > 1 ? <Text style={{ ...body, color: color.ink }}>{GYM_FIRST_WORDS.verifyOther(gymName)}</Text> : null}
          <Text style={label}>{GYM_FIRST_WORDS.numberLabel}</Text>
          <WithPadDone screen="verify-membership">
            {(barId) => (
              <TextInput
                ref={numberBox}
                value={number}
                editable={!wait}
                onChangeText={(t) => {
                  if (wait) return;
                  setVerifyNumber(mobileInput(number, t));
                }}
                {...phoneBoxProps()}
                inputAccessoryViewID={barId}
                placeholder="e.g. 98765 43210"
                placeholderTextColor={color.inkFaint}
                accessibilityLabel={GYM_FIRST_WORDS.numberLabel}
                returnKeyType="go"
                onSubmitEditing={() => void go()}
                testID="verify-membership-number"
                style={inputStyle()}
              />
            )}
          </WithPadDone>
          {noWhatsApp ? (
            <Text style={small} testID="verify-membership-proof-kept">
              {JOIN_QUIET_WORDS.proofKept}
            </Text>
          ) : null}
          <VerifyTapButton
            label={noWhatsApp ? JOIN_QUIET_WORDS.title(gymName) : GYM_FIRST_WORDS.verifyButton}
            busy={wait}
            opensWhatsApp={opens || here}
            error={error}
            onPress={() => void go()}
            testID="verify-membership-go"
          />
          {noWhatsApp ? null : <Text style={small}>{FIND_GYM.how}</Text>}
          <Text style={small} testID="verify-membership-privacy">
            {verifyPrivacyLine(signsInToo)}
          </Text>
          <NamedGhost label={GYM_FIRST_WORDS.verifyLater} onPress={onLater} testID="verify-membership-later" />
        </Card>
        {/* R-1334: how to join, in Hindi, under the form. */}
        {joinVideoOnVerify(shows, null) ? <HelpVideoRow kind="join" spot="verify" busy={wait} /> : null}
        </>
      ) : null}

      {shows === 'whatsapp' && start ? (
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
          typedNumber={mobile10(number)}
          onUseAnother={askAnotherNumber}
          busyLine={step === 'saving' || step === 'checking' ? GYM_FIRST_WORDS.checking : null}
          testID="verify-membership-waiting"
        />
      ) : null}

      {/* join-one-journey B2: the join uses the number that she verified a moment ago: WhatsApp never opened. */}
      {shows === 'checking' ? (
        <View testID="verify-membership-checking">
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessibilityLiveRegion="polite">
              <ActivityIndicator color={color.accent} />
              <Text style={{ ...body, flex: 1, color: color.ink }}>{GYM_FIRST_WORDS.checking}</Text>
            </View>
          </Card>
        </View>
      ) : null}

      {shows === 'notOnList' ? (
        <NotOnListCard
          tried={tried}
          under18={under18}
          busy={becoming}
          error={becomeError}
          buttons={notOnListButtons(notOnList, under18)}
          onLater={onLater}
          gymName={gymName}
          asking={asking}
          reading={reading}
          joiningAgain={joiningAgain}
          onJoinAgain={() => void (onJoinAgain ? onJoinAgain() : joinAgain())}
          show={notOnListShow({
            gymName,
            buttons: notOnListButtons(notOnList, under18),
            deskKnown: notOnList?.ok ? deskKind(notOnList.desk) : null,
            comeBack,
            // F475: under 18 no request goes from the app, so their card keeps its own words.
            asked: requestSent && !under18,
            notYet,
            askError,
            askBlocked,
            proofAtMs: proofAt,
            nowMs: Date.now(),
          })}
        />
      ) : null}

      {shows === 'opening' ? (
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
 * 1b (design E8-E11): adults get "Ask the desk to add me" instead of the desk button; under 18 keeps the desk button.
 * What shows comes from comeBack.notOnListShow (PURE, tested); this only draws it.
 */
function NotOnListCard({
  tried,
  under18,
  busy,
  error,
  buttons,
  onLater,
  gymName,
  asking,
  reading,
  joiningAgain,
  onJoinAgain,
  show,
}: {
  tried: string;
  under18: boolean;
  busy: boolean;
  error: string | null;
  buttons: ReturnType<typeof notOnListButtons>;
  onLater: () => void;
  gymName: string;
  asking: boolean;
  reading: boolean;
  joiningAgain: boolean;
  onJoinAgain: () => void;
  show: NotOnListShow;
}) {
  const body = { fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary } as const;
  const small = { fontFamily: type.body, fontSize: type.size.caption, lineHeight: 17, color: color.inkMuted } as const;
  const head = { fontFamily: type.heading, fontSize: type.size.h3, lineHeight: 25, color: color.ink } as const;
  const deskLabel = show.desk?.kind === 'call' ? FRONT_DESK_WORDS.call : FRONT_DESK_WORDS.contact;
  const deskButton = show.desk ? (
    show.desk.main ? (
      <PrimaryButton label={deskLabel} onPress={contactDesk} testID="verify-membership-desk" />
    ) : (
      <NamedGhost label={deskLabel} onPress={contactDesk} testID="verify-membership-desk" />
    )
  ) : null;
  const becomeButtons = (
    <>
      {show.become === 'become' ? (
        <PrimaryButton label={FRONT_DESK_WORDS.become} loading={busy} onPress={() => void becomeMember()} testID="verify-membership-become" />
      ) : null}
      {show.become === 'verifyAgain' ? <PrimaryButton label={COME_BACK_WORDS.verifyAgain} onPress={tryAnotherNumber} testID="verify-membership-verify-again" /> : null}
    </>
  );
  // 1b (E8, E9): her desk request was sent (or still waits). The title, the two lines (or the not-yet line), "Refresh"
  // (reads fresh; "Refreshing…" while it runs; R-1103 #5: never "Try again" on a sent request), "Skip for now". Never "Become a member" or a second ask.
  if (show.view === 'asked') {
    return (
      <View style={{ gap: space.md }}>
        <Card style={{ gap: space.md }}>
          <Text accessibilityRole="header" style={head} testID="verify-membership-asked">
            {COME_BACK_WORDS.sentTitle(gymName)}
          </Text>
          {show.lines.map((l) => (
            <Text key={l} style={body} testID="verify-membership-come-back">
              {l}
            </Text>
          ))}
          <PrimaryButton
            label={reading ? COME_BACK_WORDS.refreshing : COME_BACK_WORDS.refresh}
            disabled={reading}
            onPress={() => void readComeBack()}
            testID="verify-membership-try-again"
          />
        </Card>
        <NamedGhost label={FRONT_DESK_WORDS.skip} onPress={onLater} testID="verify-membership-skip" />
      </View>
    );
  }
  // join-one-journey F475: the gym removed this join: "Join again" starts a new one of the same gym; "Skip for now" goes on.
  if (show.view === 'gone') {
    return (
      <View style={{ gap: space.md }}>
        <Card style={{ gap: space.md }}>
          <Text accessibilityRole="header" style={head} testID="verify-membership-gone">
            {COME_BACK_WORDS.goneTitle(gymName)}
          </Text>
          {show.lines.map((l) => (
            <Text key={l} style={body}>
              {l}
            </Text>
          ))}
          <PrimaryButton label={COME_BACK_WORDS.joinAgain} loading={joiningAgain} onPress={onJoinAgain} testID="verify-membership-join-again" />
        </Card>
        <NamedGhost label={FRONT_DESK_WORDS.skip} disabled={joiningAgain} onPress={onLater} testID="verify-membership-skip" />
      </View>
    );
  }
  // 1b (E11): the desk could not find her membership: "Become a member" when open, the desk's button when known.
  if (show.view === 'declined') {
    return (
      <View style={{ gap: space.md }}>
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
            <Text accessibilityRole="header" style={[head, { flex: 1 }]} testID="verify-membership-declined">
              {FRONT_DESK_WORDS.askDeclinedTitle(gymName)}
            </Text>
            {joinVideoOnVerify('notOnList', show.view) ? <HelpVideoButton kind="join" spot="verify" words="notOnList" busy={busy || asking || reading} /> : null}
          </View>
          {show.lines.map((l) => (
            <Text key={l} style={body}>
              {l}
            </Text>
          ))}
          {becomeButtons}
          <InlineError message={error} />
          {deskButton}
        </Card>
        <NamedGhost label={FRONT_DESK_WORDS.skip} onPress={onLater} testID="verify-membership-skip" />
        {joinVideoOnVerify('notOnList', show.view) ? <HelpVideoRow kind="join" spot="verify" words="notOnList" busy={busy || asking || reading} /> : null}
      </View>
    );
  }
  // R-1055 row 1: her form arrived. "Request sent" with Continue (the same way on as "Skip for now"); no "Become a
  // member" any more, so she never pays twice.
  if (show.view === 'sent') {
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
  // 1b (E8): "Ask the desk to add me" (main, or a ghost under "Become a member") with the small line under it.
  const askLabel = asking ? FRONT_DESK_WORDS.sending : FRONT_DESK_WORDS.askDesk;
  return (
    <View style={{ gap: space.md }}>
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, lineHeight: 25, color: color.ink }}>
            {FRONT_DESK_WORDS.title}
          </Text>
          {joinVideoOnVerify('notOnList', show.view) ? <HelpVideoButton kind="join" spot="verify" words="notOnList" busy={busy || asking || reading} /> : null}
        </View>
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
        {/* The body names buttons ("Become a member", the desk). With only "Try again" on the card, the note says it all. */}
        {show.tryAgain ? null : <Text style={body}>{notOnListBody(buttons, under18)}</Text>}
        {show.note ? (
          <Text style={{ ...body, color: color.ink }} testID="verify-membership-come-back">
            {show.note}
          </Text>
        ) : null}
        {show.tryAgain ? (
          <PrimaryButton
            label={reading || asking ? COME_BACK_WORDS.tryingAgain : COME_BACK_WORDS.tryAgain}
            disabled={reading || asking}
            onPress={() => void readComeBack()}
            testID="verify-membership-try-again"
          />
        ) : null}
        {becomeButtons}
        <InlineError message={error} />
        {show.ask === 'main' ? <PrimaryButton label={askLabel} disabled={asking} onPress={() => void askDesk()} testID="verify-membership-ask-desk" /> : null}
        {show.ask === 'ghost' ? <NamedGhost label={askLabel} onPress={() => void askDesk()} testID="verify-membership-ask-desk" /> : null}
        {show.ask ? (
          <Text style={small} testID="verify-membership-ask-what">
            {FRONT_DESK_WORDS.askWhat(gymName)}
          </Text>
        ) : null}
        {deskButton}
        {show.askAtDesk ? <Text style={{ ...body, color: color.ink }}>{FRONT_DESK_WORDS.askAtDesk}</Text> : null}
      </Card>
      <NamedGhost label={FRONT_DESK_WORDS.skip} onPress={onLater} testID="verify-membership-skip" />
      {joinVideoOnVerify('notOnList', show.view) ? <HelpVideoRow kind="join" spot="verify" words="notOnList" busy={busy || asking || reading} /> : null}
    </View>
  );
}
