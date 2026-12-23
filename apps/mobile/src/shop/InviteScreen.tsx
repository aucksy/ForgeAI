/**
 * Invite link (14 Oct 2026): the screen a gym's link opens — https://forgeai.aakashpahuja.in/j/RAMS01
 * from WhatsApp or the front-desk QR (Android opens the app straight here), or forgeai://j/RAMS01
 * from the link's web page. It shows the gym first (gym_preview: its name and logo), then ONE button:
 *  - not in a gym  → "Join this gym" (the name is filled in from the profile);
 *  - in that gym   → "You're already in <gym>", "Check in now" (R-781: one gate QR joins and checks in) and
 *                    "Open your gym";
 *  - in another    → "Switch to this gym": the new gym is joined first, the old one let go after. Open
 *                    orders at the old gym are asked about and cancelled before (UAT U-G1, leaveFlow.ts).
 * Audit C9-34: the gym's name is the heading (GymFace); the buttons never repeat it, so a long name
 * ("RAM'S FITNESS CLUB IMPACT") never wraps a button at the owner's text size.
 * A code no gym has, or a link that is not a gym's, says so and points at Settings → Your gym's code box
 * (R-77: no gym, no Shop tab).
 * Joining is never automatic: a link anyone can forward must not move a member by itself.
 * R-917 (owner-approved prototype, 5 Dec 2026; screens joinW / joinSwitch): the R-908 join look, shared with the
 * welcome's join screen (onboarding/components/GymFirstJoin: JoinHead, JoinChoices): "Join <gym>", "Gym code",
 * the name, "Optional features" (3 switches that start ON, owner 18:35 IST), the 18+ box, "Join gym". A member of
 * another gym sees "You're in <old gym> now...", "Switch to <new gym>" and "Stay at <old gym>" (Stay = back to the
 * old gym's Gym tab, nothing changes). After a join: "Verify your gym membership" (/verify-gym), not the old pop-up.
 */
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { getProfile } from '@/db/repos/userRepo';
import { color, space, type } from '@/theme/tokens';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { afterJoinPath, codeFromInvite, inviteStanding, previewErrorText, type GymPreview } from './gym';
import { GymNotFoundCard } from './GymNotFoundCard';
import { joinFromInvite } from './gymActions';
import { JoinAgreement } from './JoinAgreement';
import { JOIN_NAME, showJoiningAs } from './joinName';
import { applyJoinSharing, UNDER18_JOIN_WORDS, type SharingChoice } from './joinSharing';
import { agreementWords } from './joinTerms';
import { choiceToSave } from './termsReask';
import { saveTermsAgreed } from './useTermsAgreement';
import { askSwitchFirst } from './leaveFlow';
import { apiPreview } from './gymApi';
import { claimIfJoined, foundForJoin, proofWaiting } from './findGymApi';
import { JoinQuiet } from '@/onboarding/components/JoinQuiet';
import { clearJoined, dropHeldJoin, holdSwitch, resumeHeldApp, showBackupNoteOnce, useGymFirst } from '@/onboarding/gymFirstApi';
import { heldRoute, quietStartName, verifiedFace } from '@/onboarding/joinQuiet';
import { switchNameWords } from '@/onboarding/switchJoin';
import { inviteJoinView, inviteProgress, JOIN_VERIFIED_WORDS, laterPlan } from '@/onboarding/joinVerified';
import { showLaterNote } from '@/onboarding/laterNote';
import { clearPendingGym, doorStartName, readPendingGym, savePendingGym, type PendingGym } from '@/onboarding/pendingGym';
import { useGymShop } from './gymStore';
import { showVerifiedNote, verifyPathAfterJoin } from './verifiedNote';
import { notePageTook, takePendingInvite } from './pendingInvite';
import { sendPendingTick } from './termsTickRun';
import { leave, shopInputStyle } from './ShopParts';
import { useGymHydrated } from './shopSource';
import { armCheckInNow, CHECK_IN_NOW, checkInNowPath } from './checkInNow';
import { BubbleRoom } from '@/components/BubbleRoom';
import { joinClearsConnect } from '@/onboarding/connectGym';
import { joinFeatures, joinFeaturesStart, JoinChoices, JoinHead } from '@/onboarding/components/GymFirstJoin';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { dropHiddenMachines } from '@/onboarding/phoneSignInApi';
import { NamedGhost, VerifyMembership } from '@/shop/VerifyMembership';
import { requestGymSection } from './gymSectionRequest';

type Look = { state: 'loading' } | { state: 'found'; gym: GymPreview } | { state: 'none' } | { state: 'failed'; words: string };

export function InviteScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    code?: string | string[];
    then?: string | string[];
    from?: string | string[];
    after?: string | string[];
  }>();
  const code = codeFromInvite(params.code);
  // R-782 review: opened from Find my gym (often at home), not the gate QR: no "Check in now" there.
  const fromFind = (Array.isArray(params.from) ? params.from[0] : params.from) === 'find';
  // onboarding-signup-fixes D10: opened from the Gym tab's remembered-gym card ("Verify with WhatsApp").
  const fromDoor = (Array.isArray(params.from) ? params.from[0] : params.from) === 'door';
  const hydrated = useGymHydrated();
  const link = useGymShop((s) => s.link);
  const [look, setLook] = useState<Look>(code ? { state: 'loading' } : { state: 'none' });
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  // R-917 (owner, 18:35 IST "On by default"): the shown switches start ON; a hidden one is never saved on.
  const [sharing, setSharing] = useState<SharingChoice>(() => joinFeaturesStart(Platform.OS));
  const nameTouched = useRef(false);
  // R-782 item 4: the name box shows only after "Change" (or when the app does not know the name).
  const [editingName, setEditingName] = useState(false);

  // This screen is open: a code kept from the welcome flow (app/_layout.tsx) has done its job.
  useEffect(() => {
    notePageTook('j', takePendingInvite());
  }, []);

  // D10: from the door, the remembered gym's kept name fills the join screen when the account has none.
  const [pendingHere, setPendingHere] = useState<PendingGym | null>(null);
  useEffect(() => {
    if (!fromDoor) return;
    let live = true;
    void readPendingGym(useGymShop.getState().link != null).then((p) => {
      if (live) setPendingHere(p);
    });
    return () => {
      live = false;
    };
  }, [fromDoor]);
  /** D10: the name boxes as typed on the Quiet join screen, kept with the gym on Back (never the number). */
  const quietNames = useRef<{ first: string; last: string } | null>(null);


  const ask = useCallback(async () => {
    if (!code) return;
    setLook({ state: 'loading' });
    const r = await apiPreview(code);
    if (!r.ok) setLook({ state: 'failed', words: previewErrorText(r.error) });
    else setLook(r.data ? { state: 'found', gym: r.data } : { state: 'none' });
  }, [code]);

  useEffect(() => {
    void ask();
  }, [ask]);

  // The name the gym's desk sees: the member's own, from the gym they are in or the profile.
  useEffect(() => {
    let live = true;
    const fromLink = useGymShop.getState().link?.name;
    if (fromLink) {
      setName(fromLink);
      return;
    }
    getProfile()
      .then((p) => {
        if (live && !nameTouched.current && p.name) setName(p.name);
      })
      .catch((e: unknown) => console.warn('[invite] could not read the profile name', e));
    return () => {
      live = false;
    };
  }, []);

  const toShop = () => router.replace('/shop');
  // Release A (A2): the code box is the Gym tab's "Join your gym" screen.
  const toCodeBox = () => router.replace('/shop');

  /**
   * R-1023: `quiet` = the verified Quiet list's "Join <gym>": its own name and choice, its 18+ box already checked
   * (useTermsAgreement), and its words shown by it (returned, not set here).
   */
  const onJoin = async (quiet?: { name: string; sharing: SharingChoice }): Promise<string | null> => {
    if (busy || !code) return null;
    const show = (w: string): string | null => {
      if (quiet) return w;
      setError(w);
      return null;
    };
    // Launch D5/D6: 18+ and the terms, ticked before anything is sent.
    // R-1059 (D2): a switch (scenario E) shows no 18+ box and asks for none; she ticked it at sign-in or her first join.
    const notAgreed = quiet || standing === 'other' ? null : agreementWords(agreed);
    if (notAgreed) return show(notAgreed);
    setBusy(true);
    setError(null);
    // G5 code review (29 Nov 2026): a member whose saved age is under 18 does not join (nothing is sent).
    const { profileUnder18 } = await import('@/cloud/copySync');
    if (await profileUnder18()) {
      setBusy(false);
      return show(UNDER18_JOIN_WORDS);
    }
    // R-1059 (J4, D1, D6, scenario E): a switch asks about open orders FIRST, then holds the switch and opens the
    // verify screen. Nothing is joined, cancelled or changed before her WhatsApp proof (gymFirstApi.joinHeldNow).
    if (standing === 'other') {
      // Review fix (15 Dec 2026): the name first, with the normal join's own words; an empty name never holds a switch.
      const noName = switchNameWords(quiet?.name ?? name);
      if (noName) {
        setBusy(false);
        return show(noName);
      }
      const newGym = look.state === 'found' ? look.gym.gymName : code;
      const a = await askSwitchFirst(code, newGym);
      setBusy(false);
      if (a === 'stayed') return null;
      if (a !== 'go') return show(a);
      const parts = (quiet?.name ?? name).trim().split(/\s+/);
      holdSwitch({ code, gymName: newGym, first: parts[0] ?? '', last: parts.slice(1).join(' '), choice: quiet?.sharing ?? sharing });
      return null;
    }
    // R-630 3e + G5 code review: the member's choice is set BEFORE the join, because the join itself starts the
    // pop-up code and the other sends; afterwards was too late for a "no".
    const saved = choiceToSave(quiet?.sharing ?? sharing, joinFeatures(Platform.OS));
    applyJoinSharing(saved, usePhonePrefs.getState());
    // D7: the same tick as "Continue with Google": remembered, so a later sign-in does not ask again.
    if (!quiet) void saveTermsAgreed(true);
    // R-782: read before the join, which hands a waiting Find my gym proof in (that member needs no pop-up).
    // Review of 1b: only a proof for THIS gym counts (a proof for gym A never skips the verify of gym B).
    const hadProof = proofWaiting() && (foundForJoin()?.joinCode ?? '').toUpperCase() === String(code ?? '').toUpperCase();
    const joinName = quiet?.name ?? name;
    const words = await joinFromInvite(code, joinName);
    setBusy(false);
    if (words === 'stayed') return null;
    if (words) return show(words);
    // R-630 3d: the tick goes to the new gym's member record now (resent at the next open if this fails).
    void sendPendingTick();
    // R-917: busy machines is the new gym's own switch: saved off when that gym has it off.
    void dropHiddenMachines();
    // F450 / R-1103 #4: no notification question straight after a join (it came right after the WhatsApp verify);
    // it waits for a sent request or the first finished workout (shop/gymMessagesAsk.ts).
    // R-891: started on Connect your gym (phone number -> Find my gym -> here): those pages go, so Back from the
    // Workout tab never shows them again. Only now, after the join: Back from this screen before it still returns.
    if (joinClearsConnect(params.after) && router.canDismiss()) {
      router.dismissAll();
      // replace, not navigate: if Connect your gym was the first page (the app opened on it), it goes too.
      router.replace('/workout');
      // R-1099 F445 (design W1, W4, critic B1): the verified card comes from findGymApi.claimIfJoined, only once the
      // Find my gym proof really linked her to THIS gym (review of 1b: a waiting proof may be for another gym).
      return null;
    }
    // R-917: not linked yet (no Find my gym proof handed in): "Verify your gym membership" next, once, never the old
    // pop-up. It goes on to where a join went before (the check-in poster's check-in, or the Workout tab).
    // R-1099 F445 (design W3): opened from the Gym tab's remembered-gym card (`from=door`), a verify that completes
    // goes back to the Gym tab (`from=gym`).
    if (!hadProof) {
      const then = Array.isArray(params.then) ? params.then[0] : params.then;
      router.replace(verifyPathAfterJoin({ checkIn: then === 'checkin', fromDoor }) as never);
      return null;
    }
    // C6-16: opened from the check-in poster → straight back to the check-in, not the Shop.
    const to = afterJoinPath(code, params.then);
    router.replace(to);
    // R-1099 F445 (design W4, critic B1): the verified card comes from findGymApi.claimIfJoined once the proof linked
    // her to THIS gym (review of 1b), never from here.
    return null;
  };

  const standing = code && hydrated ? inviteStanding(link, code) : null;
  // R-1023 (note 3d, G2 A4, A8): from Find my gym, a fresh proof for THIS gym, the phone in no gym: the verified Quiet
  // list. R-1059 (J2): on both phones; and every other first join here (a QR after the welcome, a typed code, the
  // door's remembered gym) is the Quiet list too: no tick, the join waits for the WhatsApp proof, host 'app'.
  const found = foundForJoin();
  const vFace = verifiedFace({ proofWaiting: proofWaiting(), foundCode: found?.joinCode ?? null, code: code ?? '', foundMobile: found?.mobile ?? null, inGym: link != null });
  const quietVerified = fromFind && standing === 'fresh' && vFace.verified;
  const quietFresh = standing === 'fresh' && inviteJoinView('fresh').view === 'quiet';
  // The held join of this screen: the waiting / checking / not-on-list cards, then the Gym tab once found.
  const held = useGymFirst((s) => s.held);
  const step = useGymFirst((s) => s.step);
  const host = useGymFirst((s) => s.host);
  const heldHere = host === 'app' && held != null && code != null && held.code.toUpperCase() === code.toUpperCase();
  // R-1059 (J4, D6): a held switch shows the separate verify screen from its form step on.
  const switching = heldHere && standing === 'other';
  // J8 app bug: a join that already went through keeps the verify form after "Change" (inviteProgress).
  const progress = inviteProgress({ heldHere, step, switching, joined: held?.joined === true });

  // join-one-journey A4 (S16): the phone closed the app while WhatsApp was open: the join she started for THIS gym comes
  // back once, with its waiting card, and goes on by itself. Not over a fresh Find my gym proof.
  const resumed = useRef(false);
  useEffect(() => {
    if (standing !== 'fresh' || !code || quietVerified || resumed.current) return;
    resumed.current = true;
    let live = true;
    void resumeHeldApp(code, () => live);
    return () => {
      live = false;
    };
  }, [standing, code, quietVerified]);

  /**
   * "Skip for now" after the proof joined: the Workout tab (R-1103 #9, owner 19 Dec 2026: skip lets her train, so no
   * Gym tab with a verify ask), or the check-in it came for. Opened from the Gym tab's card (`fromDoor`): back there.
   */
  const toGym = (): void => {
    clearJoined();
    showBackupNoteOnce();
    void clearPendingGym();
    if (fromDoor) {
      requestGymSection('gym');
      return router.replace('/shop');
    }
    router.replace((code ? afterJoinPath(code, params.then) : '/workout') as never);
  };

  /**
   * R-1099 F445 (design W4): the held join was verified. Opened from the Gym tab's remembered-gym card (`fromDoor`):
   * back to the Gym tab, as before. Else the check-in it came for, or the Workout tab with "Your {gym} membership is
   * verified." (critic B4: the held join's gym name first).
   */
  const toVerified = (): void => {
    if (fromDoor) return toGym();
    const gymName = useGymFirst.getState().held?.gymName ?? useGymShop.getState().link?.gymName ?? '';
    clearJoined();
    void clearPendingGym();
    showBackupNoteOnce();
    const to = code ? afterJoinPath(code, params.then) : '/shop';
    router.replace(to as never);
    if (to === '/workout') showVerifiedNote(gymName);
  };

  /** "Verify later" (D1): never a join. The held join goes, the gym is remembered for the Gym tab door. */
  // A button's press passes its event: `later` takes none, so only JoinQuiet's own names reach laterWith.
  const later = (): void => laterWith(null);
  const laterWith = (names: { first: string; last: string } | null): void => {
    const h = useGymFirst.getState().held;
    if (h?.joined) return toGym();
    const gymName = look.state === 'found' ? look.gym.gymName : (h?.gymName ?? code ?? '');
    // D10: the typed name (or the held join's) rides with the remembered gym; the number never does.
    const kept = names ?? quietNames.current ?? (h ? { first: h.first, last: h.last } : null);
    const plan = laterPlan({ held: h, code: code ?? '', gymName, first: kept?.first, last: kept?.last });
    if (plan.dropHeld) dropHeldJoin();
    void savePendingGym({ joinCode: plan.pending.code, gymName: plan.pending.gymName, first: plan.pending.first, last: plan.pending.last });
    showLaterNote(plan.toast);
    // R-1103 #9: "Verify later" lands on the Workout tab (the Gym tab door remembers the gym); from the door: back there.
    router.replace((fromDoor ? '/shop' : '/workout') as never);
  };

  /** R-1059 (D8, scenario E): Back or "Verify later" on a held switch: she stays at her old gym; nothing changes. */
  const stayOld = (): void => {
    if (useGymFirst.getState().held?.joined) return toGym();
    const oldGym = useGymShop.getState().link?.gymName ?? '';
    dropHeldJoin();
    showLaterNote(JOIN_VERIFIED_WORDS.stayToast(oldGym));
    router.replace('/shop');
  };
  /** Android Back (D8): a switch keeps her old gym; a fresh join is "Verify later"; while checking, Back waits. */
  const onBackPress = (): void => {
    if (!progress) return leave(router, '/shop');
    if (step === 'saving' || step === 'checking' || step === 'found') return;
    if (switching) return stayOld();
    later();
  };
  // Review fix B1 (15 Dec 2026), as Find my gym (R-1060, D8): while the number is being checked, Back waits. Both
  // phones: Android's back button is held, and iPhone's edge swipe-back is off for the same moment (on again after it).
  const navigation = useNavigation();
  const backWaits = progress && (step === 'saving' || step === 'checking' || step === 'found');
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !backWaits });
    if (!backWaits) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, [backWaits, navigation]);
  // iPhone swipe-back (D8): leaving mid-join never leaves a join half-held (nothing joined, nothing changes).
  useEffect(
    () => () => {
      const s = useGymFirst.getState();
      if (s.host === 'app' && s.held && !s.held.joined && s.step !== 'saving' && s.step !== 'checking' && s.step !== 'found') dropHeldJoin();
    },
    [],
  );

  useEffect(() => {
    if (heldHere && step === 'found') toVerified();
    // toVerified only reads the route and the code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldHere, step]);

  /** The app's join: an under-18 profile never joins (nothing is sent), as before the WhatsApp step. */
  const under18Stop = async (): Promise<string | null> => {
    const { profileUnder18 } = await import('@/cloud/copySync');
    return (await profileUnder18()) ? UNDER18_JOIN_WORDS : null;
  };

  // R-721 item 19: "Verify my number" (Find my gym) found the gym this phone is already in, joined with a code: the
  // number proof it kept is handed in here, as after a join, so the membership links and MettleUp Plus opens.
  // Does nothing without a fresh proof for this gym; never throws.
  useEffect(() => {
    if (standing === 'same') void claimIfJoined(link);
  }, [standing, link]);

  return (
    <Screen title={(quietVerified || quietFresh) && look.state === 'found' ? undefined : 'Join your gym'} onBack={onBackPress}>
      {look.state === 'loading' || !hydrated ? (
        <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xxl }}>
          <ActivityIndicator color={color.accent} />
          <Text style={quiet()}>Finding your gym…</Text>
        </View>
      ) : look.state === 'failed' ? (
        <Card style={{ gap: space.md }}>
          <InlineError message={look.words} />
          <PrimaryButton label="Try again" onPress={() => void ask()} testID="invite-screen-try-again" />
        </Card>
      ) : look.state === 'none' ? (
        <GymNotFoundCard code={code} onClose={toCodeBox} />
      ) : progress && look.state === 'found' ? (
        <VerifyMembership gymName={look.gym.gymName} onLater={switching ? stayOld : later} />
      ) : quietVerified && code ? (
        <JoinQuiet
          code={code}
          start={quietStartName({ google: null, draft: name })}
          fromGoogle={false}
          onOtherWays={toCodeBox}
          verified={{ shown: vFace.shown, onJoin: (n, c) => onJoin({ name: n, sharing: c }) }}
        />
      ) : quietFresh && code ? (
        <JoinQuiet
          code={code}
          start={doorStartName({ account: quietStartName({ google: null, draft: name }), pending: pendingHere, code, fromDoor })}
          fromGoogle={false}
          onOtherWays={toCodeBox}
          host="app"
          route={heldRoute(Array.isArray(params.then) ? params.then[0] : params.then, Array.isArray(params.from) ? params.from[0] : params.from)}
          beforeJoin={under18Stop}
          onLater={(_gym, names) => laterWith(names ?? null)}
          onNames={(n) => {
            quietNames.current = n;
          }}
        />
      ) : (
        <Card style={{ gap: space.lg }}>
          {standing === 'same' ? (
            <>
              <GymFace gym={look.gym} />
              <Text style={body()}>You're already in {look.gym.gymName}.</Text>
              {/* R-781 (owner, 1 Dec 2026: "keep it one QR"): the join QR on the gate also checks in, with this tap. */}
              {code && !fromFind ? (
                <PrimaryButton
                  label={CHECK_IN_NOW}
                  onPress={() => {
                    armCheckInNow(code);
                    router.replace(checkInNowPath(code));
                  }}
                  testID="invite-screen-button"
                />
              ) : null}
              <GhostButton label="Open your gym" onPress={toShop} />
            </>
          ) : (
            <>
              <JoinHead gym={look.gym} title={GYM_FIRST_WORDS.joinTitle(look.gym.gymName)} />
              {showJoiningAs({ name, editing: editingName }) ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} testID="joining-as">
                  <Text style={[body(), { flex: 1, color: color.ink }]} numberOfLines={2}>
                    {JOIN_NAME.joiningAs(name.trim())}
                  </Text>
                  <Pressable
                    onPress={() => setEditingName(true)}
                    accessibilityRole="button"
                    accessibilityLabel={`${JOIN_NAME.change} name`}
                    accessibilityHint={JOIN_NAME.changeHint}
                    hitSlop={12}
                    style={{ minHeight: 48, justifyContent: 'center' }}
                    testID="invite-screen-name"
                  >
                    <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>
                      {JOIN_NAME.change}
                    </Text>
                  </Pressable>
                </View>
              ) : (
              <View>
                <Text style={label()}>{GYM_FIRST_WORDS.nameLabel}</Text>
                <TextInput
                  value={name}
                  onChangeText={(t) => {
                    nameTouched.current = true;
                    setName(t.slice(0, 70));
                    setError(null);
                  }}
                  autoFocus={editingName}
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  returnKeyType="go"
                  onSubmitEditing={() => void onJoin()}
                  placeholder="So the desk knows who you are"
                  placeholderTextColor={color.inkFaint}
                  accessibilityLabel={GYM_FIRST_WORDS.nameLabel}
                  style={shopInputStyle()}
                />
              </View>
              )}
              {standing === 'other' && link ? <Text style={body()}>{GYM_FIRST_WORDS.switchNote(link.gymName)}</Text> : null}
              <JoinChoices
                choice={sharing}
                onChoice={setSharing}
                agreed={agreed}
                onAgreed={(v) => {
                  setAgreed(v);
                  setError(null);
                }}
                tickLine={standing === 'other' ? GYM_FIRST_WORDS.switchTickLine : undefined}
              />
              <InlineError message={error ?? null} />
              <PrimaryButton
                testID="join-this-gym"
                label={standing === 'other' ? GYM_FIRST_WORDS.switchTo(look.gym.gymName) : GYM_FIRST_WORDS.joinButton}
                onPress={() => void onJoin()}
                loading={busy}
              />
              {/* R-917 (E, F324): a switch never moves the member by itself; Stay changes nothing. */}
              {standing === 'other' && link ? <NamedGhost label={GYM_FIRST_WORDS.stayAt(link.gymName)} onPress={toShop} testID="join-stay" /> : null}
            </>
          )}
        </Card>
      )}
      <BubbleRoom />
    </Screen>
  );
}

/** The gym as the link names it (the "already in" view): the R-908 head with the gym's name. */
function GymFace({ gym }: { gym: GymPreview }) {
  return <JoinHead gym={gym} title={gym.gymName} />;
}

/** Read when drawn: gym branding repaints the tokens. */
const body = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }) as const;
const quiet = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }) as const;
const label = () => ({ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.xs }) as const;
