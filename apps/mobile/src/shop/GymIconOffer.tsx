/**
 * R-77 (owner, 22 Oct 2026), changed by onboarding-signup-fixes D7 (F423): after the first workout finished
 * since this phone first saw the gym link (phone or watch; never during sign-up or right after joining) — and
 * once the gym's welcome opening has gone — a pop-up offers the gym's logo for the home screen (Android asks before adding it).
 * Once the icon is on the home screen the pop-up closes: no second page about the MettleUp icon (R-1103 #12, owner 19 Dec
 * 2026: "They can do it themselves"). Offered once per gym ("Not now" too); Settings → Your gym keeps "Add to
 * your home screen". Lives beside the opening in the root layout, outside the re-drawn screens, so
 * the join's re-draw never loses it.
 *
 * Review fixes: Android's "asked" only means its question was shown, so the pop-up closes only once
 * the gym's icon is really pinned (checked when the app comes back from Android's question); a member
 * who tapped Cancel sees "Not added". And when the gym lets this
 * phone go (the tab disappears), the member is told why.
 */
import { useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';

import { GhostButton, PrimaryButton, Sheet } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { useSaysOpen } from '@/lib/openPopUps';
import { tell } from '@/lib/tell';
import { useGymTheme } from '@/theme/gymTheme';
import { color, space, type } from '@/theme/tokens';

import {
  addGymShortcut,
  canAddGymShortcut,
  confirmPinAsked,
  gymShortcutWords,
  markShortcutOffered,
  shortcutOffered,
} from './gymShortcut';
import { GYM_ICON_WORDS as W, UNLINKED_TITLE } from './gymIconWords';
import { iconOfferMayShow } from './gym';
import { askGymMessages } from './gymMessagesAsk';
import { shouldOfferGymIcon } from './gymIconOfferRule';
import { useGymShop } from './gymStore';
import { useVerifyPrompt } from './verifyPrompt';
import type { GymLink } from './types';
import { lastFinishedAt, linkSeenAt, useWorkoutDone } from './workoutDone';

/** After the opening goes, wait this long (the screens settle) before the pop-up comes up. */
const AFTER_OPENING_MS = 500;

/** add: the offer · confirm: Android's question is up · notAdded · blocked: the phone stopped the question (R-780). Pinned: the sheet closes (R-1103 #12). */
type Step = 'add' | 'confirm' | 'notAdded' | 'blocked';

export function GymIconOfferHost() {
  const [queued, setQueued] = useState<GymLink | null>(null);
  const [shown, setShown] = useState<GymLink | null>(null);
  useSaysOpen('offer', shown != null);
  const [step, setStep] = useState<Step>('add');
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState<string | null>(null);
  const opening = useGymTheme((s) => s.opening);
  const checking = useRef(false);
  // D7: the gym link, finished workouts (`count` rises on leaving a saved workout's summary) and app-to-front.
  const link = useGymShop((s) => s.link);
  const workoutsDone = useWorkoutDone((s) => s.count);
  const [toFront, setToFront] = useState(0);
  // K5: only over the main tabs. Coming back from a share to the workout summary covered it; it looks when she is on a tab.
  const onTabs = iconOfferMayShow(useSegments());
  const offerBusy = useRef(false);
  offerBusy.current = Boolean(queued || shown);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setToFront((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  // D7: a new link offers nothing; the first time this phone sees a link it saves when (gym_icon_link_seen:<CODE>).
  // It looks again on a link change, a finished workout and app-to-front (a watch workout is seen then), and
  // offers once a workout ended after that time.
  const linkCode = link?.joinCode ?? null;
  useEffect(() => {
    if (!linkCode) return undefined;
    let live = true;
    void (async () => {
      // K5: saved on every page: a late first look would be after the workout, and the offer would be lost.
      const seen = await linkSeenAt(linkCode);
      if (!onTabs) return;
      const last = await lastFinishedAt();
      if (!live || offerBusy.current) return;
      if (!shouldOfferGymIcon({ linkSeen: seen, lastFinished: last })) return;
      const now = useGymShop.getState().link;
      if (!now || now.joinCode !== linkCode) return;
      // Already offered for this gym: nothing queued, so the verify prompt is not held for nothing. F450: the first
      // finished workout is the notification question's moment (once per install; askGymMessages keeps the mark).
      if (await shortcutOffered(linkCode)) return void askGymMessages('workout');
      if (live && !offerBusy.current) setQueued(now);
    })().catch((e: unknown) => console.warn('[ForgeErr] gym icon: look for a finished workout', e));
    return () => {
      live = false;
    };
  }, [linkCode, workoutsDone, toFront, onTabs]);

  // The gym letting this phone go (its words in `notice`). D7: a NEW gym no longer offers here.
  useEffect(() => {
    let unsub: (() => void) | null = null;
    let live = true;
    const watch = () => {
      if (!live) return;
      unsub = useGymShop.subscribe((s, prev) => {
        if (!s.link) {
          setQueued(null);
          setShown(null);
          if (prev.link && s.notice) void tell(UNLINKED_TITLE(prev.link.gymName), s.notice);
        }
      });
    };
    if (useGymShop.persist.hasHydrated()) watch();
    else {
      const done = useGymShop.persist.onFinishHydration(() => {
        done();
        watch();
      });
    }
    return () => {
      live = false;
      unsub?.();
    };
  }, []);

  // Once the welcome opening has gone: offer it, if this phone can pin it and it was never offered.
  useEffect(() => {
    if (!queued || opening) return undefined;
    if (!onTabs) return undefined; // K5: she opened a page meanwhile; this runs again on a tab.
    let live = true;
    const t = setTimeout(() => {
      // The opening came up meanwhile: wait for it to go (this runs again then).
      if (useGymTheme.getState().opening) return;
      if (!canAddGymShortcut(queued)) {
        setQueued(null);
        void askGymMessages('workout');
        return;
      }
      void shortcutOffered(queued.joinCode).then((done) => {
        if (!live) return;
        if (!done && useGymShop.getState().link?.joinCode === queued.joinCode) {
          setStep('add');
          setWords(null);
          setShown(queued);
        }
        setQueued(null);
      });
    }, AFTER_OPENING_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [queued, opening, onTabs]);

  // R-782: the verify-membership pop-up waits while this offer is deciding or up.
  useEffect(() => {
    useVerifyPrompt.getState().hold(Boolean(queued || shown));
    return () => useVerifyPrompt.getState().hold(false);
  }, [queued, shown]);

  /** The gym icon is on the home screen: the pop-up closes (R-1103 #12), then F450's after-workout question. */
  const done = (): void => {
    setShown(null);
    void askGymMessages('workout');
  };

  // Is the gym's icon on the home screen now? Asked without asking Android again (ask=false).
  const check = async (link: GymLink): Promise<void> => {
    if (checking.current) return;
    checking.current = true;
    const r = await addGymShortcut(link, false);
    checking.current = false;
    if (useGymShop.getState().link?.joinCode !== link.joinCode) return;
    // R-1103 #12 (owner, 19 Dec 2026): the gym icon is on the home screen: the sheet closes. No second page about the
    // MettleUp icon ("They can do it themselves").
    if (r === 'updated') return void done();
    setStep('notAdded');
  };

  // Back from Android's question (it covers the app): see whether the member added it.
  useEffect(() => {
    if (!shown || step !== 'confirm') return undefined;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check(shown);
    });
    return () => sub.remove();
    // `check` reads only refs and setters, so it is not a dependency.
  }, [shown, step]);

  if (!shown) return null;
  const close = (): void => {
    if (busy) return;
    void markShortcutOffered(shown.joinCode);
    setShown(null);
    void askGymMessages('workout');
  };
  const add = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    const r = await addGymShortcut(shown);
    setBusy(false);
    void markShortcutOffered(shown.joinCode);
    if (r === 'asked') {
      setWords(null);
      setStep('confirm');
      // R-780: on Realme-type phones no question shows. Say so instead of waiting for it forever.
      const seen = await confirmPinAsked(shown, AppState);
      if (useGymShop.getState().link?.joinCode !== shown.joinCode) return;
      if (seen === 'pinned') return void done();
      else if (seen === 'blocked') setStep('blocked');
      return;
    }
    if (r === 'updated') return void done();
    setWords(gymShortcutWords(r, shown.gymName));
  };

  const body = { fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 } as const;
  const title =
    step === 'add' || step === 'confirm'
      ? W.addTitle(shown.gymName)
      : step === 'blocked'
          ? W.blockedTitle
          : W.notAddedTitle;
  return (
    <Sheet
      visible
      title={title}
      onClose={close}
      closeLabel={W.close}
      footer={
        step === 'add' ? (
          <View style={{ gap: space.sm }}>
            <PrimaryButton label={W.add} loading={busy} onPress={() => void add()} testID="gym-icon-offer-add" />
            {busy ? null : <GhostButton label={W.notNow} onPress={close} />}
          </View>
        ) : step === 'confirm' ? (
          <View style={{ gap: space.sm }}>
            <PrimaryButton label={W.checkAgain} onPress={() => void check(shown)} testID="gym-icon-offer-check" />
            <GhostButton label={W.notNow} onPress={close} />
          </View>
        ) : step === 'blocked' ? (
          <View style={{ gap: space.sm }}>
            <PrimaryButton
              label={W.openSettings}
              onPress={() => void Linking.openSettings().catch((e) => console.warn('[ForgeErr] gym icon: open settings', e))}
              testID="gym-icon-offer-button"
            />
            {busy ? null : <GhostButton label={W.tryAgain} onPress={() => void add()} />}
          </View>
        ) : (
          <PrimaryButton label={W.close} onPress={close} testID="gym-icon-offer-close" />
        )
      }
    >
      {step === 'add' ? (
        <View style={{ gap: space.md }}>
          <Text style={body}>{W.addBody(shown.gymName)}</Text>
          <InlineError message={words} />
        </View>
      ) : step === 'confirm' ? (
        <Text style={body}>{W.confirmBody}</Text>
      ) : step === 'blocked' ? (
        <Text style={body}>{W.blockedBody(W.tryAgain)}</Text>
      ) : (
        <Text style={body}>{W.notAddedBody}</Text>
      )}
    </Sheet>
  );
}
