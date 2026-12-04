/**
 * R-77 (owner, 22 Oct 2026): right after the member joins a gym — once the gym's welcome opening has
 * gone — a pop-up offers the gym's logo for the home screen (Android asks before adding it), then
 * shows how to take the ForgeAI icon off the home screen (Android never lets an app remove its own
 * icon: gymIconWords.ts). Offered once per gym ("Not now" too); Settings → Your gym keeps "Add to
 * your home screen". Lives beside the opening in the root layout, outside the re-drawn screens, so
 * the join's re-draw never loses it.
 *
 * Review fixes: Android's "asked" only means its question was shown, so the remove step comes only
 * once the gym's icon is really pinned (checked when the app comes back from Android's question) —
 * a member who tapped Cancel is never told to take the ForgeAI icon off. And when the gym lets this
 * phone go (the tab disappears), the member is told why.
 */
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';

import { GhostButton, PrimaryButton, Sheet } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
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
import { useGymShop } from './gymStore';
import { useVerifyPrompt } from './verifyPrompt';
import type { GymLink } from './types';

/** After the opening goes, wait this long (the screens settle) before the pop-up comes up. */
const AFTER_OPENING_MS = 500;

/** add: the offer · confirm: Android's question is up · remove: pinned, take ForgeAI's off · notAdded · blocked: the phone stopped the question (R-780). */
type Step = 'add' | 'confirm' | 'remove' | 'notAdded' | 'blocked';

export function GymIconOfferHost() {
  const [pending, setPending] = useState<GymLink | null>(null);
  const [shown, setShown] = useState<GymLink | null>(null);
  const [step, setStep] = useState<Step>('add');
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState<string | null>(null);
  const opening = useGymTheme((s) => s.opening);
  const checking = useRef(false);

  // A NEW gym on this phone (the member's own join or switch; reading the saved link at start is not
  // one), and the gym letting this phone go (its words in `notice`).
  useEffect(() => {
    let unsub: (() => void) | null = null;
    let live = true;
    const watch = () => {
      if (!live) return;
      unsub = useGymShop.subscribe((s, prev) => {
        if (s.link && s.link.joinCode !== prev.link?.joinCode) setPending(s.link);
        if (!s.link) {
          setPending(null);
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
    if (!pending || opening) return undefined;
    let live = true;
    const t = setTimeout(() => {
      // The opening came up meanwhile: wait for it to go (this runs again then).
      if (useGymTheme.getState().opening) return;
      if (!canAddGymShortcut(pending)) {
        setPending(null);
        return;
      }
      void shortcutOffered(pending.joinCode).then((done) => {
        if (!live) return;
        if (!done && useGymShop.getState().link?.joinCode === pending.joinCode) {
          setStep('add');
          setWords(null);
          setShown(pending);
        }
        setPending(null);
      });
    }, AFTER_OPENING_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [pending, opening]);

  // R-782: the verify-membership pop-up waits while this offer is deciding or up.
  useEffect(() => {
    useVerifyPrompt.getState().hold(Boolean(pending || shown));
    return () => useVerifyPrompt.getState().hold(false);
  }, [pending, shown]);

  // Is the gym's icon on the home screen now? Asked without asking Android again (ask=false).
  const check = async (link: GymLink): Promise<void> => {
    if (checking.current) return;
    checking.current = true;
    const r = await addGymShortcut(link, false);
    checking.current = false;
    if (useGymShop.getState().link?.joinCode !== link.joinCode) return;
    setStep(r === 'updated' ? 'remove' : 'notAdded');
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
      if (seen === 'pinned') setStep('remove');
      else if (seen === 'blocked') setStep('blocked');
      return;
    }
    if (r === 'updated') {
      setWords(null);
      setStep('remove');
      return;
    }
    setWords(gymShortcutWords(r, shown.gymName));
  };

  const body = { fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 } as const;
  const title =
    step === 'add' || step === 'confirm'
      ? W.addTitle(shown.gymName)
      : step === 'remove'
        ? W.removeTitle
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
          <PrimaryButton label={step === 'remove' ? W.done : W.close} onPress={close} testID="gym-icon-offer-close" />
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
      ) : step === 'remove' ? (
        <View style={{ gap: space.sm }}>
          {W.removeSteps.map((line, i) => (
            <View key={line} style={{ flexDirection: 'row', gap: space.sm }}>
              <Text style={{ ...body, fontFamily: type.bodySemi, color: color.accent, minWidth: 18 }}>{`${i + 1}.`}</Text>
              <Text style={{ ...body, flex: 1, color: color.ink }}>{line}</Text>
            </View>
          ))}
          <Text style={{ ...body, marginTop: space.xs }}>{W.removeNote}</Text>
        </View>
      ) : (
        <Text style={body}>{W.notAddedBody}</Text>
      )}
    </Sheet>
  );
}
