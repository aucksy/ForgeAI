/**
 * Your profile's second card (Release A, A9: the ONE profile editor, `app/edit-profile.tsx`): mobile
 * number, goal, experience, age, height and body figure (and the daily targets while nutrition is
 * switched on). SH-09: every welcome answer can be changed here. The name is the editor's first card
 * (one name box, not two), and the typed "Your gym, optional" box is gone (A2): the gym joined on the
 * Gym tab is the one the app knows. Body figure moved in from Units.
 *
 * Audit Phase 7 (SH-16, SH-10): no "Save profile" button any more. A tap on a choice saves at
 * once; a typed answer saves a moment after the member stops typing, when the box loses focus,
 * and when the app goes to the background. A wrong answer is written under its own box (and
 * spoken), never in a pop-up, and is simply not saved. A quiet "Saved" line confirms each save.
 * The mobile number is optional: add it, change it, or remove it ("Remove" offers Undo).
 * "Try again" after a failed save re-runs every failed box AND the last failed chip tap.
 *
 * Writes go through the existing save path: `updateProfile` (queued) for the profile columns,
 * `setMemberPhone` (queued) for the number. Pure rules: `profileAutosave.ts`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { anyCountryMobileInput } from '@forgeai/theme';
import { AccessibilityInfo, ActivityIndicator, AppState, Platform, Pressable, Text, TextInput, View } from 'react-native';

import { ChipGroup } from '@/components/settings/ChipGroup';
import type { ChipOption } from '@/components/settings/ChipGroup';
import { ageToText, EXPERIENCE_OPTIONS, heightForUnits, heightToText } from '@/components/settings/profileFields';
import { Card, Icon, LoadError } from '@/components/ui';
import { UndoBarSpot } from '@/components/UndoBarSpot';
import { useAnnounce } from '@/components/ui/useAnnounce';
import { phoneBackupWords } from '@/cloud/ageRule';
import { getProfile } from '@/db/repos/userRepo';
import { qaRead } from '@/lib/qaFault';
import { quietRetryLog, readWithRetry } from '@/lib/retryRead';
import { useRereadWhenFailed } from '@/lib/useRereadWhenFailed';
import { updateProfile } from '@/db/queuedWrites';
import { getMemberPhone, setMemberPhone } from '@/onboarding/db/dataActions';
import { notePhoneRemoved } from '@/onboarding/provenPhone';
import { NAME_MAX } from '@/onboarding/form';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { FEATURES } from '@/lib/features';
import { isNoProfileYet, reportCaught } from '@/lib/reportCaught';
import { tell } from '@/lib/tell';
import { useUnits } from '@/lib/useUnits';
import type { BodyFigure } from '@/tracker/catalog/bodyMapPaths';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import { color, radius, space, type } from '@/theme/tokens';
import type { UserProfile } from '@/types/models';
import { WithPadDone } from '@/components/NumberPadDone';
import { phoneBoxProps } from '@/components/phoneBox';

import {
  AUTOSAVE_DELAY_MS,
  checkProfileField,
  chipPatch,
  createDebouncer,
  NO_RETRY,
  SAVED_SHOWN_MS,
  saveFailed,
  saveWorked,
  TARGET_RULES,
  type ChipChange,
  type ProfileTextField,
  type ProfileWrite,
  type RetryList,
  type TargetKey,
} from './profileAutosave';

const GOAL_OPTIONS = [
  { id: 'muscle', label: 'Build muscle' },
  { id: 'fat_loss', label: 'Lose fat' },
  { id: 'strength', label: 'Get stronger' },
  { id: 'general', label: 'General fitness' },
] as const satisfies readonly ChipOption<UserProfile['goal']>[];

const FIGURE_OPTIONS = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
] as const satisfies readonly ChipOption<BodyFigure>[];

const TARGET_KEYS: readonly TargetKey[] = ['calorieTarget', 'proteinTargetG', 'carbsTargetG', 'fatTargetG'];

// Read when drawn: gym branding repaints the tokens.
const inputStyle = () => ({
  backgroundColor: color.surfaceSunken,
  borderWidth: 1,
  borderColor: color.borderStrong,
  borderRadius: radius.md,
  paddingHorizontal: space.md,
  paddingVertical: 12,
  minHeight: 48,
  color: color.ink,
  fontFamily: type.body,
  fontSize: type.size.body,
}) as const;

// Read when drawn: gym branding repaints the tokens.
const overline = () => ({
  fontFamily: type.bodySemi,
  fontSize: type.size.caption,
  color: color.inkMuted,
  letterSpacing: 1.1,
  textTransform: 'uppercase',
  marginBottom: space.sm,
}) as const;


type Texts = Record<ProfileTextField, string>;

const EMPTY_TEXTS: Texts = {
  name: '',
  phone: '',
  gymName: '',
  age: '',
  height: '',
  calorieTarget: '',
  proteinTargetG: '',
  carbsTargetG: '',
  fatTargetG: '',
};

function textsFrom(p: UserProfile, phone: string | null, units: 'metric' | 'imperial'): Texts {
  return {
    name: p.name,
    phone: phone ?? '',
    gymName: p.gymName,
    age: ageToText(p.age),
    height: heightToText(p.heightCm, units),
    calorieTarget: String(p.calorieTarget),
    proteinTargetG: String(p.proteinTargetG),
    carbsTargetG: String(p.carbsTargetG),
    fatTargetG: String(p.fatTargetG),
  };
}

/**
 * The line under a box. Spoken ONCE, by `commitNow`'s announcement when the line appears or
 * changes — no live region as well, or TalkBack would say it twice.
 */
function FieldError({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <Text
      style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.criticalText, marginTop: space.xs, lineHeight: 19 }}
    >
      {message}
    </Text>
  );
}

let changeLostShowing = false;

/**
 * R-634: a change on Your profile (either card) that failed to save after the page closed. One sheet
 * however many boxes failed; it says which page, because it shows on the page the member went back to.
 */
export function tellProfileChangeLost(): void {
  if (changeLostShowing) return;
  changeLostShowing = true;
  void tell("Your profile change wasn't saved", 'Open Your profile and type it again.')
    .catch((e: unknown) => reportCaught('profile/change-lost-sheet', e))
    .finally(() => {
      changeLostShowing = false;
    });
}

/** R-691 G5 4: what the number read gives when every quiet try failed (never confused with "no number"). */
const UNREAD = Symbol('phone unread');
/** The number could not be read (every quiet try failed): reported, and the card opens with the box locked. */
const reportPhoneUnread = (e: unknown): typeof UNREAD => {
  reportCaught('profile/phone-read', e);
  return UNREAD;
};

/** The hidden copy of the failure card (it only gives the spinner card its size) does nothing. */
const noop = (): void => undefined;

export function ProfileCard({
  onSaved,
  showHint = true,
  onLoadFailedChange,
}: {
  onSaved?: () => void;
  showHint?: boolean;
  /** R-691 G5 13f: told when the card starts or stops showing its load failure (Your profile hides a line above it). */
  onLoadFailedChange?: (failed: boolean) => void;
}) {
  const units = useUnits();
  const bodyFigure = useTrackerPrefs((s) => s.bodyFigure);
  const setBodyFigure = useTrackerPrefs((s) => s.setBodyFigure);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [texts, setTexts] = useState<Texts>(EMPTY_TEXTS);
  const [errors, setErrors] = useState<Partial<Record<ProfileTextField, string>>>({});
  const [savedPhone, setSavedPhone] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'saved' | 'failed'>('idle');
  // The number just removed, while its Undo bar shows ("Number removed · Undo").
  const [undoPhone, setUndoPhone] = useState<string | null>(null);
  // R-634: the card's own read failed (not "no profile yet"): "Couldn't load your goal, age and height" + Try again.
  const [loadFailed, setLoadFailed] = useState(false);
  // R-691 S8/S12: Try again was tapped after a failure: a spinner in a card the size of the failure card.
  const [retrying, setRetrying] = useState(false);
  // R-691 S12 (G2 critic 18): the card is still reading (first time, or tried again quietly): the whole card
  // in its normal size, boxes locked, a small spinner beside "Mobile number · optional", no chip picked.
  const [reading, setReading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // R-691 G5 4: the mobile number alone could not be read. Its box is locked and never saved (a save would
  // replace the number on record with whatever the box shows), with a calm line and its own Try again.
  const [phoneUnread, setPhoneUnread] = useState(false);
  const [phoneRetrying, setPhoneRetrying] = useState(false);
  // R-691 G5 4: the calm line is spoken once, the moment it shows (the line itself has no live region).
  useAnnounce(phoneUnread ? "Couldn't load your mobile number just now." : null);
  /** Numbers each read of the mobile number: only the newest one changes the card. */
  const phoneGen = useRef(0);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  // The latest of everything, for saves that run after a pause (never a stale closure).
  const live = useRef({ profile, texts, savedPhone, units, phoneUnread });
  live.current = { profile, texts, savedPhone, units, phoneUnread };
  /** What each box said when it was last loaded or saved — an untouched box is never re-saved (#12). */
  const seeded = useRef<Texts>(EMPTY_TEXTS);
  const shownUnits = useRef(units);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** What "Try again" re-runs: failed boxes and the last failed chip tap (`RetryList`). */
  const retryList = useRef<RetryList>(NO_RETRY);
  const shownErrors = useRef(errors);
  shownErrors.current = errors;
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  // R-691: the read is tried again quietly (4 tries, about 4 s) before the card says it failed; each
  // quiet retry leaves a log line. "No profile yet" is normal (the card simply stays empty; nothing to
  // edit yet), so it is never tried again and never logged. The mobile number has its own quiet tries
  // (S10, G2 critic 6): a hiccup never leaves an empty number box with no Remove button.
  useEffect(() => {
    let alive = true;
    const wanted = () => alive;
    // This read also reads the number, so it is the newest number read.
    const phoneMine = ++phoneGen.current;
    Promise.all([
      // "No profile yet" (demo data loading, just after Erase all data) is a read that worked: nothing to
      // show yet. Any other failure is handed on, so it is tried again.
      readWithRetry(
        () =>
          qaRead('profile/details-read', getProfile).catch((e: unknown) => {
            if (isNoProfileYet(e)) return null;
            throw e;
          }),
        // R-691 G5 2: a quiet retry is logged, never reported; only a read whose every try failed is.
        { wanted, onRetry: quietRetryLog('profile/details-read') },
      ),
      readWithRetry(() => qaRead('profile/phone-read', getMemberPhone), { wanted, onRetry: quietRetryLog('profile/phone-read') }).catch((e: unknown) =>
        // R-691 G5 5: a read stopped because the card closed is not a failure.
        // quiet: reportPhoneUnread reports every real failure; only a read the closed card stopped is quiet.
        alive ? reportPhoneUnread(e) : UNREAD,
      ),
    ])
      .then(([p, read]) => {
        if (!alive) return;
        setReading(false);
        setRetrying(false);
        setLoadFailed(false);
        if (p == null) return;
        const unread = read === UNREAD;
        const phone = typeof read === 'symbol' ? null : read;
        const t = textsFrom(p, phone, shownUnits.current);
        seeded.current = t;
        setProfile(p);
        if (phoneGen.current === phoneMine) {
          setSavedPhone(phone);
          setPhoneUnread(unread);
          setPhoneRetrying(false);
        }
        setTexts(t);
      })
      .catch((e: unknown) => {
        // R-691 G5 5: a read stopped because the card closed (or a newer read began) is not a failure.
        if (!alive) return;
        reportCaught('profile/details-read', e);
        setReading(false);
        setRetrying(false);
        setLoadFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);
  // R-691 S8 + G5 3: Try again (and the reread below) shows the spinner card, so only one read runs at a time.
  const tryAgain = (): void => {
    if (retrying) return;
    setRetrying(true);
    setAttempt((a) => a + 1);
  };
  // A card that failed reads again by itself when the app comes back to the front or something is saved,
  // the same way as Try again (G5 3: a tap while it runs finds the spinner, not a second read).
  useRereadWhenFailed(loadFailed, tryAgain);
  // R-691 G5 13f: Your profile hides "Changes save as you type." while this card shows its failure.
  useEffect(() => {
    onLoadFailedChange?.(loadFailed);
  }, [loadFailed, onLoadFailedChange]);

  // R-691 G5 4: read the mobile number again on its own (its Try again, app front, after a save).
  const readPhoneAgain = (): void => {
    if (phoneRetrying) return;
    setPhoneRetrying(true);
    const mine = ++phoneGen.current;
    const wanted = () => mounted.current && phoneGen.current === mine;
    readWithRetry(() => qaRead('profile/phone-read', getMemberPhone), { wanted, onRetry: quietRetryLog('profile/phone-read') })
      .then((phone) => {
        if (!wanted()) return;
        setSavedPhone(phone);
        seeded.current = { ...seeded.current, phone: phone ?? '' };
        setTexts((t) => ({ ...t, phone: phone ?? '' }));
        setPhoneUnread(false);
        setPhoneRetrying(false);
      })
      .catch((e: unknown) => {
        if (!wanted()) return;
        reportCaught('profile/phone-read', e);
        setPhoneRetrying(false);
      });
  };
  useRereadWhenFailed(phoneUnread && !phoneRetrying, readPhoneAgain);

  const showSaved = useCallback(() => {
    setStatus('saved');
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setStatus((s) => (s === 'saved' ? 'idle' : s)), SAVED_SHOWN_MS);
  }, []);

  /** Write one change through the queued save path, then show "Saved". */
  const write = useCallback(
    async (w: ProfileWrite, field: ProfileTextField | null, text: string | null, chip: ChipChange | null = null): Promise<boolean> => {
      // After "Erase all data" (or while the demo loads) the card is about to go: write nothing.
      const boot = useOnboarding.getState();
      if (boot.status !== 'ready' || boot.busy) return false;
      try {
        if (w.phone !== undefined) {
          await setMemberPhone(w.phone);
          setSavedPhone(w.phone);
          // R-966: a number she removed is never put back by a later gym WhatsApp check.
          void notePhoneRemoved(w.phone == null);
        }
        if (w.profile && Object.keys(w.profile).length > 0) {
          const updated = await updateProfile(w.profile);
          setProfile(updated);
        }
        if (field && text != null) {
          seeded.current = { ...seeded.current, [field]: text };
          retryList.current = saveWorked(retryList.current, { field });
        }
        if (chip) retryList.current = saveWorked(retryList.current, { chip });
        showSaved();
        onSavedRef.current?.();
        return true;
      } catch (e) {
        reportCaught('profile/details-save', e);
        if (!mounted.current) tellProfileChangeLost();
        if (field) retryList.current = saveFailed(retryList.current, { field });
        if (chip) retryList.current = saveFailed(retryList.current, { chip });
        setStatus('failed');
        AccessibilityInfo.announceForAccessibility("Couldn't save your change.");
        return false;
      }
    },
    [showSaved],
  );

  /**
   * Check one box and save it if it changed. `reveal`: the member has left the box (or pressed
   * done), so a wrong answer is now written under it and spoken; while they are still typing a
   * half-typed answer stays quiet.
   */
  const commitNow = useCallback(
    async (field: ProfileTextField, reveal: boolean): Promise<void> => {
      const { profile: p, texts: t, savedPhone: phone, units: u } = live.current;
      if (!p) return;
      // R-691 G5 4: never save a field whose read failed: the box does not show the number on record.
      if (field === 'phone' && live.current.phoneUnread) return;
      const text = t[field];
      if (text === seeded.current[field] && !retryList.current.fields.includes(field)) {
        setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
        return;
      }
      const r = checkProfileField(field, text, { profile: p, savedPhone: phone, units: u });
      if (r.kind === 'invalid') {
        if (reveal) {
          if (shownErrors.current[field] !== r.message) AccessibilityInfo.announceForAccessibility(r.message);
          setErrors((e) => ({ ...e, [field]: r.message }));
        }
        return;
      }
      setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
      if (r.kind === 'same') {
        seeded.current = { ...seeded.current, [field]: text };
        return;
      }
      // R-630: an age under 18 is saved only after the sheet's "Delete and continue". While still typing, wait.
      if (field === 'age') {
        const [{ ageNeedsAsk }, { readUnder18Job }, { jobRunning }] = await Promise.all([
          import('@/cloud/ageRule'),
          import('@/cloud/under18Run'),
          import('@/cloud/under18Job'),
        ]);
        // G5 code review: only a delete still running counts as asked; a finished one asks again (17, 30, then 16).
        if (ageNeedsAsk(r.write.profile?.age, jobRunning(await readUnder18Job()))) {
          if (!reveal) return;
          const { askUnder18, afterUnder18Confirmed } = await import('@/cloud/under18Ask');
          if (!(await askUnder18())) {
            // Cancel: the old age stays, nothing is deleted.
            setTexts((t) => ({ ...t, age: seeded.current.age }));
            return;
          }
          if (await write(r.write, field, text)) await afterUnder18Confirmed();
          return;
        }
      }
      await write(r.write, field, text);
    },
    [write],
  );

  // One check-and-save at a time per box: a blur right after a pause (or "done" then blur)
  // waits for the save already running, then finds nothing left to write.
  const inflight = useRef(new Map<ProfileTextField, Promise<void>>());
  const commit = useCallback(
    (field: ProfileTextField, reveal: boolean): Promise<void> => {
      const run = (inflight.current.get(field) ?? Promise.resolve()).then(() => commitNow(field, reveal));
      inflight.current.set(
        field,
        run.catch((e: unknown) => reportCaught('profile/details-commit', e)),
      );
      return run;
    },
    [commitNow],
  );

  const debouncer = useRef(createDebouncer<ProfileTextField>((f) => commit(f, false), AUTOSAVE_DELAY_MS));
  // `commit` is stable, but keep the debouncer pointed at the current one regardless.
  useEffect(() => {
    debouncer.current.cancel();
    debouncer.current = createDebouncer<ProfileTextField>((f) => commit(f, false), AUTOSAVE_DELAY_MS);
  }, [commit]);

  // Leaving the app (home button, switching apps): save what is waiting rather than lose it.
  // The card going away (an erase, the app closing) does the same; `write` refuses after an erase.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') void debouncer.current.flush();
    });
    return () => {
      sub.remove();
      void debouncer.current.flush();
      if (savedTimer.current) clearTimeout(savedTimer.current);
    };
  }, []);

  // #12: Units switched while this card is open — re-write the height box in the new unit, and
  // what counts as "unchanged" with it (an untouched height is never refused in the wrong unit).
  useEffect(() => {
    const from = shownUnits.current;
    shownUnits.current = units;
    if (from === units) return;
    const next = heightForUnits({
      text: live.current.texts.height,
      seeded: seeded.current.height,
      storedCm: live.current.profile?.heightCm ?? 0,
      from,
      to: units,
    });
    seeded.current = { ...seeded.current, height: next.seeded };
    setTexts((t) => ({ ...t, height: next.text }));
    setErrors((e) => (e.height ? { ...e, height: undefined } : e));
  }, [units]);

  const edit = (field: ProfileTextField, text: string): void => {
    setTexts((t) => ({ ...t, [field]: text }));
    live.current = { ...live.current, texts: { ...live.current.texts, [field]: text } };
    if (status === 'failed') setStatus('idle');
    debouncer.current.schedule(field);
  };

  const leave = (field: ProfileTextField) => (): void => {
    debouncer.current.drop(field);
    void commit(field, true);
  };

  /**
   * A chip: saved at once. It moves straight away and moves back if the save failed — and the
   * tap is remembered, so "Try again" makes it again.
   */
  const pick = async (change: ChipChange): Promise<void> => {
    const before = live.current.profile;
    if (!before) return;
    if (before[change.key] === change.value) {
      retryList.current = saveWorked(retryList.current, { chip: change });
      return;
    }
    const was = chipPatch({ key: change.key, value: before[change.key] } as ChipChange);
    setProfile((p) => (p ? { ...p, ...chipPatch(change) } : p));
    const ok = await write({ profile: chipPatch(change) }, null, null, change);
    if (!ok) setProfile((p) => (p ? { ...p, ...was } : p));
  };

  /** Remove: saved at once (no "Are you sure?"), with Undo putting the old number back. */
  const removePhone = (): void => {
    const previous = live.current.savedPhone;
    if (!previous) return;
    setUndoPhone(null);
    edit('phone', '');
    debouncer.current.drop('phone');
    void commit('phone', true).then(() => {
      // Saved only when the box's "last saved" text is now blank; a failed save shows the
      // "Couldn't save" line instead, and the number is still on record.
      if (seeded.current.phone === '') setUndoPhone(previous);
    });
  };

  const undoRemovePhone = (): void => {
    const previous = undoPhone;
    setUndoPhone(null);
    if (!previous) return;
    edit('phone', previous);
    debouncer.current.drop('phone');
    void commit('phone', true);
  };

  const retry = (): void => {
    setStatus('idle');
    const { fields, chips } = retryList.current;
    for (const f of fields) void commit(f, true);
    for (const c of chips) void pick(c);
  };

  const box = (field: ProfileTextField, { label, ...extra }: Partial<React.ComponentProps<typeof TextInput>> & { label: string }) => (
    <TextInput
      value={texts[field]}
      onChangeText={(t) => edit(field, t)}
      onBlur={leave(field)}
      onSubmitEditing={leave(field)}
      editable={profile != null && !(field === 'phone' && phoneUnread)}
      placeholderTextColor={color.inkFaint}
      accessibilityLabel={label}
      returnKeyType="done"
      style={[inputStyle(), errors[field] ? { borderColor: color.criticalText } : null]}
      {...extra}
    />
  );

  if (retrying) {
    // S12: the same size as the failure card it replaces (a hidden copy of it), so nothing jumps.
    return (
      <Card>
        <View>
          <View style={{ opacity: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <LoadError compact what="your goal, age and height" onRetry={noop} />
          </View>
          <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={color.accent} accessibilityLabel="Loading your goal, age and height" />
          </View>
        </View>
      </Card>
    );
  }
  if (loadFailed) {
    return (
      <Card>
        <LoadError compact what="your goal, age and height" onRetry={tryAgain} />
      </Card>
    );
  }

  // R-691 S17: "Saved" sits beside the first label (or beside the hint, when the card shows it), so the
  // card has no empty row at the top and nothing below moves when "Saved" comes and goes.
  // Only the changing part is a live region, so a screen reader says "Saved" and nothing else.
  const savedMark = (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {status === 'saved' ? (
        <>
          <Icon name="check" size={14} color={color.inkSecondary} />
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkSecondary }}>Saved</Text>
        </>
      ) : null}
    </View>
  );

  return (
    <Card>
      {/* The quiet confirmation: "Saved", gone after a moment. */}
      {showHint ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.sm, marginBottom: space.sm }}>
          <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>Changes save as you go.</Text>
          {savedMark}
        </View>
      ) : null}
      {status === 'failed' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.sm, marginBottom: space.sm }}>
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.criticalText, flexShrink: 1 }}>
            Couldn&apos;t save your change.
          </Text>
          <Pressable
            onPress={retry}
            accessibilityRole="button"
            accessibilityLabel="Try saving again"
            style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: space.sm, opacity: pressed ? 0.6 : 1 })}
            testID="profile-card-try-saving-again"
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>Try again</Text>
          </Pressable>
        </View>
      ) : null}

      <View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: space.sm, marginBottom: space.sm }}>
          {/* R-691 G5 13c: back in capitals like GOAL and EXPERIENCE (the label family before R-691). */}
          <Text style={[overline(), { flexShrink: 1, marginBottom: 0 }]}>Mobile number · optional</Text>
          {reading ? (
            <ActivityIndicator size="small" color={color.accent} accessibilityLabel="Loading your details" />
          ) : showHint ? null : (
            savedMark
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <WithPadDone screen="profile-card">
              {(barId) =>
                box('phone', {
                  label: 'Mobile number, optional',
                  // Typing a new number ends the Undo offer (Undo would overwrite it).
                  onChangeText: (t: string) => {
                    setUndoPhone(null);
                    // R-580: an Indian number keeps only its 10 digits; another country's "+" number stays as typed.
                    edit('phone', anyCountryMobileInput(texts.phone, t));
                  },
                  placeholder: 'e.g. +91 98765 43210',
                  ...phoneBoxProps(),
                  inputAccessoryViewID: barId,
                })
              }
            </WithPadDone>
          </View>
          {savedPhone ? (
            <Pressable
              onPress={removePhone}
              accessibilityRole="button"
              accessibilityLabel="Remove mobile number"
              style={({ pressed }) => ({ minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: space.sm, opacity: pressed ? 0.6 : 1 })}
              testID="profile-card-remove-mobile-number"
            >
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.criticalText }}>Remove</Text>
            </Pressable>
          ) : null}
        </View>
        <FieldError message={errors.phone} />
        {undoPhone ? (
          <View style={{ marginTop: space.sm }}>
            <UndoBarSpot
              key={undoPhone}
              message="Number removed"
              onAction={undoRemovePhone}
              onDismiss={() => setUndoPhone(null)}
            />
          </View>
        ) : null}
        {phoneUnread ? (
          // R-691 G5 4: calm, and the box above is locked, so nothing typed can replace the number on record.
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.sm, marginTop: space.xs }}>
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted, flexShrink: 1 }}>
              {"Couldn't load your mobile number just now."}
            </Text>
            {phoneRetrying ? (
              <ActivityIndicator size="small" color={color.accent} accessibilityLabel="Loading your mobile number" style={{ minHeight: 48 }} />
            ) : (
              <Pressable
                onPress={readPhoneAgain}
                accessibilityRole="button"
                accessibilityLabel="Try loading your mobile number again"
                style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: space.sm, opacity: pressed ? 0.6 : 1 })}
                testID="profile-card-try-loading-your-mobile-number-again"
              >
                <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>Try again</Text>
              </Pressable>
            )}
          </View>
        ) : !errors.phone && !undoPhone ? (
          // R-691 S16 (G5 review fix): the owner's R-631 D5 (A) decision beats the older words. Wherever "on this
          // phone" is said, the phone's own backup is named too (ageRule.phoneBackupWords; iCloud on an iPhone). The old
          // Find my gym sentence is left out: that page is shut while MettleUp Plus is off (MEMBER_PLAN_GATE_ON false).
          // NEEDS THE OWNER'S YES before release (privacy wording).
          <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs, lineHeight: 17 }}>
            {`Any country. It is kept on this phone, and ${phoneBackupWords(Platform.OS === 'ios' ? 'ios' : 'android')}.`}
          </Text>
        ) : null}
      </View>

      <View style={{ marginTop: space.lg }}>
        <ChipGroup label="Goal" options={GOAL_OPTIONS} selectedId={profile?.goal ?? null} onSelect={(g) => void pick({ key: 'goal', value: g })} />
      </View>

      <View style={{ marginTop: space.lg }}>
        <ChipGroup
          label="Experience"
          options={EXPERIENCE_OPTIONS}
          selectedId={profile?.experience ?? null}
          onSelect={(x) => void pick({ key: 'experience', value: x })}
        />
        <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs, lineHeight: 17 }}>
          Your Targets use it: new lifters may jump two steps when a weight looks easy.
        </Text>
      </View>

      {/* Two boxes side by side; each takes at least half the card and wraps under the other
          when the phone's text is large. */}
      <View style={{ marginTop: space.lg, flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <View style={{ flexGrow: 1, flexBasis: 140 }}>
          <Text style={overline()}>Age · optional</Text>
          {box('age', { label: 'Age in years, optional', placeholder: 'e.g. 28', keyboardType: 'number-pad', maxLength: 3 })}
          <FieldError message={errors.age} />
        </View>
        <View style={{ flexGrow: 1, flexBasis: 140 }}>
          <Text style={overline()}>{units === 'imperial' ? 'Height (in) · optional' : 'Height (cm) · optional'}</Text>
          {box('height', {
            label: units === 'imperial' ? 'Height in inches, optional' : 'Height in centimetres, optional',
            placeholder: units === 'imperial' ? 'e.g. 69' : 'e.g. 175',
            keyboardType: 'decimal-pad',
            maxLength: 5,
          })}
          <FieldError message={errors.height} />
        </View>
      </View>

      {/* v0.25.1: the body figure the body map and the share picture draw (Units until Release A). */}
      <View style={{ marginTop: space.lg }}>
        <ChipGroup label="Body figure" options={FIGURE_OPTIONS} selectedId={bodyFigure} onSelect={setBodyFigure} />
        <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs, lineHeight: 17 }}>
          The body drawn on Charts and on share pictures, and the person in the exercise films.
        </Text>
      </View>

      {/* Calorie and macro targets only drive nutrition, which is hidden (owner decision D4). */}
      {FEATURES.nutrition ? (
        <View style={{ marginTop: space.lg }}>
          <Text style={overline()}>Daily targets</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {TARGET_KEYS.map((k) => {
              const rule = TARGET_RULES[k];
              return (
                <View key={k} style={{ flexBasis: 140, flexGrow: 1 }}>
                  <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkSecondary, marginBottom: 4 }}>
                    {rule.label} ({rule.unit})
                  </Text>
                  {box(k, { label: `${rule.label} target in ${rule.unit}`, placeholder: '0', keyboardType: 'number-pad', maxLength: 5 })}
                  <FieldError message={errors[k]} />
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </Card>
  );
}
