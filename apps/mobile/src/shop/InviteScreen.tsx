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
 * old gym's Gym tab, nothing changes).
 * join-one-journey B3: this screen never joins by itself. A first join, a gym that Find my gym found and a switch all go
 * through onboarding/gymFirstApi.ts: the number is verified first, then the join, then the link to the gym's list.
 */
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { HelpVideoButton } from '@/components/HelpVideoRow';
import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { getProfile } from '@/db/repos/userRepo';
import { useGymTheme } from '@/theme/gymTheme';
import { color, space, type } from '@/theme/tokens';

import { afterJoinPath, codeFromInvite, inviteStanding, previewErrorText, type GymPreview } from './gym';
import { GymNotFoundCard } from './GymNotFoundCard';
import { JoinAgreement } from './JoinAgreement';
import { JOIN_NAME, showJoiningAs } from './joinName';
import type { SharingChoice } from './joinSharing';
import { agreementWords } from './joinTerms';
import { askSwitchFirst } from './leaveFlow';
import { lookForDeadAccount } from '@/cloud/deadAccountLook';
import { gymLetGo } from './gymActions';
import { apiDeskRead, apiPreview } from './gymApi';
import { claimIfJoined, foundForJoin, proofWaiting } from './findGymApi';
import { JoinQuiet } from '@/onboarding/components/JoinQuiet';
import { useVerifyHere } from '@/onboarding/components/WaCheckWaiting';
import {
  clearJoined,
  dropHeldJoin,
  holdSwitch,
  joinedPageClosed,
  keepTryingShown,
  letGoIfGone,
  keptProof,
  keptProofEnds,
  noteInGym,
  readSavedHeld,
  resumeHeldApp,
  setVerifyNumber,
  showBackupNoteOnce,
  startJoinVerify,
  useGymFirst,
} from '@/onboarding/gymFirstApi';
import { heldRoute, JOIN_QUIET_WORDS, quietStartName, verifiedFace } from '@/onboarding/joinQuiet';
import { switchNameWords } from '@/onboarding/switchJoin';
import { inviteJoinView, inviteProgress, JOIN_VERIFIED_WORDS, laterPlan, listCardLeft } from '@/onboarding/joinVerified';
import { showLaterNote } from '@/onboarding/laterNote';
import { tapQuestions, type TapQuestion } from '@/onboarding/tapQuestions';
import { clearPendingGym, doorStartName, readPendingGym, savePendingGym, type PendingGym } from '@/onboarding/pendingGym';
import { useGymShop } from './gymStore';
import { openInvite, OPEN_READ_MS, verifiedMeanwhile } from './inviteLanding';
import { under18Stop } from './under18Stop';
import { useBackOnline } from './useBackOnline';
import { readKeptMembership } from './membershipKept';
import { showVerifiedNote, useVerifiedNote, verifiedShown } from './verifiedNote';
import { shownNumber } from './verifyMembership';
import { finishInvite, notePageTook, takePendingInvite } from './pendingInvite';
import { leave, shopInputStyle } from './ShopParts';
import { useGymHydrated } from './shopSource';
import { armCheckInNow, CHECK_IN_NOW, checkInNowPath } from './checkInNow';
import { BubbleRoom } from '@/components/BubbleRoom';
import { joinClearsConnect } from '@/onboarding/connectGym';
import { joinFeaturesStart, JoinChoices, JoinHead } from '@/onboarding/components/GymFirstJoin';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { NamedGhost, VerifyMembership } from '@/shop/VerifyMembership';
import { requestGymSection } from './gymSectionRequest';

type Look = { state: 'loading' } | { state: 'found'; gym: GymPreview } | { state: 'none' } | { state: 'failed'; words: string };

/** One word of the page's link (`then`, `from`). */
const routeWord = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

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
  const [quietWaits, setQuietWaits] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  // R-917 (owner, 18:35 IST "On by default"): the shown switches start ON; a hidden one is never saved on.
  const [sharing, setSharing] = useState<SharingChoice>(() => joinFeaturesStart(Platform.OS));
  const nameTouched = useRef(false);
  // R-782 item 4: the name box shows only after "Change" (or when the app does not know the name).
  const [editingName, setEditingName] = useState(false);
  // Back just after "Join" or "Switch": a tap that still waits stops, so nothing is joined or held with this page closed.
  const closed = useRef(false);
  useLayoutEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  // This screen is open: a code kept from the welcome flow (app/_layout.tsx) has done its job.
  // F477 (cause b): after a restart the same code can be in the phone's storage only: it goes too, so the old link does
  // not open this page again over the Workout tab.
  useEffect(() => {
    notePageTook('j', takePendingInvite());
    if (code) void finishInvite(code).then((dropped) => notePageTook('j', dropped));
  }, [code]);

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
  // B13: the gym could not be asked with no internet: it is asked again by itself when the internet is back.
  useBackOnline(look.state === 'failed' ? look.words : null, () => void ask());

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
   * "Switch to <gym>". A first join is always the Quiet list (inviteJoinView), so nothing is joined from here
   * (join-one-journey B3).
   */
  const onJoin = async (): Promise<void> => {
    if (busy || !code) return;
    // Launch D5/D6: 18+ and the terms, ticked before anything is sent.
    // R-1059 (D2): a switch (scenario E) shows no 18+ box and asks for none; she ticked it at sign-in or her first join.
    const notAgreed = standing === 'other' ? null : agreementWords(agreed);
    if (notAgreed) return setError(notAgreed);
    setBusy(true);
    setError(null);
    // G5 code review (29 Nov 2026): a member whose saved age is under 18 does not join (nothing is sent).
    const asks: TapQuestion[] = [under18Stop];
    const newGym = look.state === 'found' ? look.gym.gymName : code;
    let stayed = false;
    // R-1059 (J4, D1, D6, scenario E): a switch asks about open orders FIRST, then holds the switch and opens the
    // verify screen. Nothing is joined, cancelled or changed before her WhatsApp proof (gymFirstApi.joinHeldNow).
    if (standing === 'other') {
      // Review fix (15 Dec 2026): the name first, with the normal join's own words; an empty name never holds a switch.
      asks.push(() => switchNameWords(name), async () => {
        const a = await askSwitchFirst(code, newGym);
        stayed = a === 'stayed';
        return a === 'go' || stayed ? null : a;
      });
    }
    let asked: Awaited<ReturnType<typeof tapQuestions>>;
    try {
      asked = await tapQuestions(() => closed.current, asks);
    } finally {
      setBusy(false);
    }
    if (asked.kind === 'closed') return;
    if (asked.kind === 'words') return setError(asked.words);
    if (stayed || standing !== 'other') return;
    const parts = name.trim().split(/\s+/);
    holdSwitch({ code, gymName: newGym, first: parts[0] ?? '', last: parts.slice(1).join(' '), choice: sharing });
  };

  const standing = code && hydrated ? inviteStanding(link, code) : null;
  // R-1023 (note 3d, G2 A4, A8): from Find my gym, a fresh proof for THIS gym, the phone in no gym: the verified Quiet
  // list. R-1059 (J2): on both phones; and every other first join here (a QR after the welcome, a typed code, the
  // door's remembered gym) is the Quiet list too: no tick, the join waits for the WhatsApp proof, host 'app'.
  const found = foundForJoin();
  const vFace = verifiedFace({ proofWaiting: proofWaiting(), foundCode: found?.joinCode ?? null, code: code ?? '', foundMobile: found?.mobile ?? null, inGym: link != null });
  // join-one-journey B3: the join takes that proof; a refused or offline join keeps the verified look, so one more tap
  // tries again (keptProof.found = the gym that Find my gym showed for it).
  const kept = code ? keptProof(code) : null;
  const provenMobile = vFace.verified ? vFace.phone : kept?.found ? kept.mobile : '';
  const quietVerified = fromFind && standing === 'fresh' && provenMobile !== '';
  // The proof ends 15 minutes after the phone got it: the page is drawn again then, and the join asks for WhatsApp.
  const [, drawAgain] = useState(0);
  const proofEnds = code ? keptProofEnds(code) : null;
  useEffect(() => {
    if (proofEnds == null) return;
    const t = setTimeout(() => drawAgain((n) => n + 1), Math.max(0, proofEnds - Date.now()) + 100);
    return () => clearTimeout(t);
  }, [proofEnds]);
  const quietFresh = standing === 'fresh' && inviteJoinView('fresh').view === 'quiet';
  // The held join of this screen: the waiting / checking / not-on-list cards, then the Gym tab once found.
  const held = useGymFirst((s) => s.held);
  const step = useGymFirst((s) => s.step);
  const host = useGymFirst((s) => s.host);
  // verify-tap-answers (D2): WhatsApp is opening and the app is still here: the page stays, its button waits.
  const here = useVerifyHere();
  const heldHere = host === 'app' && held != null && code != null && held.code.toUpperCase() === code.toUpperCase();
  // R-1059 (J4, D6): a held switch shows the separate verify screen from its form step on.
  const switching = heldHere && standing === 'other';
  // J8 app bug: a join that already went through keeps the verify form after "Change" (inviteProgress).
  const progress = inviteProgress({ heldHere, step, switching, joined: held?.joined === true });
  // verify-tap-answers (D2): what is drawn: the join page until the app has left. Back and the effects read `progress`.
  const shownProgress = inviteProgress({ heldHere, step: here ? 'form' : step, switching, joined: held?.joined === true });
  // One wait, one title (design check, 24 Dec 2026): "Join <gym>", as on the join page before it and on the welcome page.
  const heldTitle = shownProgress && !switching && look.state === 'found' ? JOIN_QUIET_WORDS.title(look.gym.gymName) : undefined;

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

  // F477: the page is on its way out: the verified card that it asks for itself never moves it a second time.
  const leaving = useRef(false);

  /**
   * "Skip for now" after the proof joined: the Workout tab (R-1103 #9, owner 19 Dec 2026: skip lets her train, so no
   * Gym tab with a verify ask), or the check-in it came for. Opened from the Gym tab's card (`fromDoor`): back there.
   */
  const toGym = (): void => {
    // F475: on the "no longer joined" card the phone lets that gym go first, and the Workout tab opens.
    const gone = letGoIfGone();
    clearJoined();
    showBackupNoteOnce();
    leaving.current = true;
    void clearPendingGym();
    if (gone) return router.replace('/workout');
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
    leaving.current = true;
    const gymName = useGymFirst.getState().held?.gymName ?? useGymShop.getState().link?.gymName ?? '';
    clearJoined();
    void clearPendingGym();
    showBackupNoteOnce();
    const to = code ? afterJoinPath(code, params.then) : '/shop';
    // R-891: started on Connect your gym (phone number -> Find my gym -> here): those pages go, so Back from the
    // Workout tab never shows them again. Only now, after the join: Back from this screen before it still returns.
    if (joinClearsConnect(params.after) && router.canDismiss()) router.dismissAll();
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
    if (useGymFirst.getState().joiningAgain) return;
    if (!progress) return leave(router, '/shop');
    if (step === 'saving' || step === 'checking' || step === 'found') return;
    if (switching) return stayOld();
    later();
  };
  // Review fix B1 (15 Dec 2026), as Find my gym (R-1060, D8): while the number is being checked, Back waits. Both
  // phones: Android's back button is held, and iPhone's edge swipe-back is off for the same moment (on again after it).
  // F475: Back also waits while "Join again" is at work.
  const joiningAgain = useGymFirst((s) => s.joiningAgain);
  const navigation = useNavigation();
  const backWaits = progress && (step === 'saving' || step === 'checking' || step === 'found' || joiningAgain);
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
      // The same for a member who is in the gym already: her membership is read, or the message is made.
      joinedPageClosed();
    },
    [],
  );
  // The same swipe on "Your number is not on the list": the card goes, as with Back. `epoch`: the app draws all its pages
  // again (theme/gymTheme.ts), and this one comes back.
  useEffect(() => {
    const look = useGymTheme.getState().epoch;
    return () => {
      const s = useGymFirst.getState();
      const redrawn = useGymTheme.getState().epoch !== look;
      const mine = s.host === 'app' && code != null && s.held?.code.toUpperCase() === code.toUpperCase();
      // F475: off the "no longer joined" card: the phone lets that gym go, as "Skip for now" does.
      if (mine && !redrawn) letGoIfGone();
      if (mine && listCardLeft({ joined: s.held?.joined === true, step: s.step, redrawn })) clearJoined();
      // R-1140: the join is finished and only the link is owed: it ends here as with Back, and the tries go on.
      if (mine && !redrawn && keepTryingShown()) clearJoined();
    };
  }, [code]);

  useEffect(() => {
    if (heldHere && step === 'found') toVerified();
    // toVerified only reads the route and the code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldHere, step]);

  /**
   * F477 (inviteLanding.openInvite): the page opened and she is in this gym. When her join still waited (the phone closed
   * the app on its card, or her request is at the desk), the gym is asked first, with the spinner, for 5 seconds at most.
   * Else the page shows at once and one read behind it finds out that the gym removed the join. No internet, no answer:
   * the page as it was, and nothing that is saved goes.
   */
  const [opening, setOpening] = useState(false);
  const lookOnce = async (): Promise<void> => {
    const at = useGymShop.getState().link;
    if (!code || !at || standing == null) return;
    const key = at.memberKey;
    const end = await openInvite(
      { standing, progress, checkIn: routeWord(params.then) === 'checkin' },
      {
        saved: async () => {
          const [h, m] = await Promise.all([readSavedHeld(code), readKeptMembership(at.memberId)]);
          return { savedJoined: h?.joined === true, deskAsk: m != null && !m.answer.ok && m.answer.deskAsk != null };
        },
        shown: () => verifiedShown(at.gymName),
        read: () => apiDeskRead(key),
        waiting: setOpening,
        limitMs: OPEN_READ_MS,
      },
    );
    // Meanwhile she left the page, another reader let the gym go, or a join is on the screen: that one goes on.
    const stillHere = (): boolean => {
      if (closed.current || leaving.current || openedFor.current !== code) return false;
      if (useGymShop.getState().link?.memberKey !== key || useGymFirst.getState().held) return false;
      // A page that was opened on top of this one stays where it is, with its own check.
      return navigation.isFocused();
    };
    if (!stillHere()) return;
    if (end === 'joinAgain') {
      // The spinner stays until the dead account is forgotten, so nothing that she types is lost.
      setOpening(true);
      try {
        // F477: an account that the gym deleted with the join is forgotten first.
        await lookForDeadAccount();
        if (!stillHere()) return;
        // The gym's colours go, and the app draws this page again: it is the join form of the same gym now.
        gymLetGo(key, true);
        clearJoined();
      } finally {
        setOpening(false);
      }
      return;
    }
    if (end === 'verified') {
      void noteInGym(at);
      toVerified();
    }
    if (end === 'gymTab') {
      clearJoined();
      requestGymSection('gym');
      router.replace('/shop');
    }
  };
  // Once for each code: also a page that opened as a fresh join never asks right after its own join.
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!code || standing == null || openedFor.current === code) return;
    openedFor.current = code;
    leaving.current = false;
    void lookOnce();
    // lookOnce reads the page as it opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, standing]);

  // F477 (cause c): the add was found by another reader while this page says "You're already in": it leaves too. A card
  // that was open before she scanned moves nothing.
  const cardNow = useVerifiedNote((s) => s.gymName);
  const cardBefore = useRef(cardNow);
  useEffect(() => {
    if (leaving.current || !navigation.isFocused()) return;
    if (verifiedMeanwhile({ before: cardBefore.current, now: cardNow, gym: link?.gymName ?? null, standing, progress })) toVerified();
    // toVerified only reads the route and the code.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardNow, standing, progress]);

  /**
   * join-one-journey B3: "Join <gym>" on the verified look (its 18+ box and name are already checked there): the one
   * engine, with the number that Find my gym verified. It joins and links with that proof, and a refused link shows the
   * newest cards. Words = nothing was sent; the engine's own words come through the store.
   */
  const joinVerified = async (n: { first: string; last: string }, choice: SharingChoice): Promise<string | null> => {
    if (!code || look.state !== 'found') return null;
    const asked = await tapQuestions(() => closed.current, [under18Stop]);
    if (asked.kind !== 'go') return asked.kind === 'words' ? asked.words : null;
    setVerifyNumber(provenMobile);
    await startJoinVerify({ code, gymName: look.gym.gymName, first: n.first, last: n.last, choice, ...heldRoute(routeWord(params.then), routeWord(params.from)) }, 'app');
    return null;
  };

  // R-721 item 19: "Verify my number" (Find my gym) found the gym this phone is already in, joined with a code: the
  // number proof it kept is handed in here, as after a join, so the membership links and MettleUp Plus opens.
  // Does nothing without a fresh proof for this gym; never throws.
  useEffect(() => {
    if (standing === 'same') void claimIfJoined(link);
  }, [standing, link]);

  // R-1428: the join page of a gym this phone is not in yet (JoinQuiet with host "app" below) has a video button.
  const quietShows = look.state === 'found' && hydrated && !opening && !heldTitle && !quietVerified && quietFresh && Boolean(code);

  return (
    <Screen
      title={(quietVerified || quietFresh || heldTitle) && look.state === 'found' ? undefined : 'Join your gym'}
      onBack={onBackPress}
      right={
        quietShows ? (
          <View style={{ alignSelf: 'center' }}>
            <HelpVideoButton kind="join" spot="quiet" busy={quietWaits} />
          </View>
        ) : undefined
      }
    >
      {look.state === 'loading' || !hydrated || opening ? (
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
      ) : shownProgress && look.state === 'found' ? (
        <VerifyMembership gymName={look.gym.gymName} joinCode={held?.code} onLater={switching ? stayOld : later} title={heldTitle} />
      ) : quietVerified && code ? (
        <JoinQuiet
          code={code}
          start={quietStartName({ google: null, draft: name })}
          fromGoogle={false}
          here={here}
          onOtherWays={toCodeBox}
          verified={{ shown: shownNumber(provenMobile), mobile: provenMobile, onJoin: joinVerified }}
        />
      ) : quietFresh && code ? (
        <JoinQuiet
          code={code}
          start={doorStartName({ account: quietStartName({ google: null, draft: name }), pending: pendingHere, code, fromDoor })}
          fromGoogle={false}
          here={here}
          onOtherWays={toCodeBox}
          host="app"
          route={heldRoute(routeWord(params.then), routeWord(params.from))}
          beforeJoin={under18Stop}
          onLater={(_gym, names) => laterWith(names ?? null)}
          onWait={setQuietWaits}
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
