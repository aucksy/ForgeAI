/**
 * Post-workout summary. Phase 2 (LW-21): the answer leads in one line (time · sets · kg lifted ·
 * records); long lists fold. LW-11: Finish lands here at once, and the "Update routine?"
 * question worked out on the workout screen is asked here, in the app's own sheet.
 * 15 Oct 2026: "Add photo" (Camera or Gallery, up to 4) — Hevy's "Add a photo / video" on Finish;
 * the workout is already saved here, so each photo is kept the moment it is picked.
 * R-147 (owner, 27 Oct 2026): the kg lifted against last time is the screen's proud headline — one
 * big card at the very top (KgHeroCard), with the comparison's exercises folded in it.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import {
  askConfirm,
  EmptyState,
  GhostButton,
  HeroCard,
  Icon,
  PrimaryButton,
  Screen,
  Skeleton,
} from '@/components/ui';
import { fmtInt } from '@/lib/format';
import { useUnits } from '@/lib/useUnits';
import { color, gradients, radius, space, type } from '@/theme/tokens';
import { inkTint } from '@/theme/tint';

import { CompareNote } from '@/tracker/components/CompareNote';
import { KgHeroCard } from '@/tracker/components/KgHeroCard';
import { feedShowAt } from '@/shop/feed/feedAnswer';
import { FeedFinishLine } from '@/shop/feed/FeedFinishLine';
import { useFeedNow } from '@/shop/feed/feedNow';
import { SessionSummary } from '@/tracker/components/SessionSummary';
import { ShortDayLine } from '@/tracker/components/ShortDayLine';
import { ShareSheet } from '@/tracker/components/ShareSheet';
import { WorkoutPhotos } from '@/tracker/components/WorkoutPhotos';
import { SHARE_TEXT_HINT, SHARE_TEXT_LABEL, shareTextNow } from '@/tracker/components/ShareTextRow';
import { Glyph, type GlyphName } from '@/tracker/components/TrackerGlyph';
import { getCloudCoachNote, getSessionCoachNote, type CoachNote } from '@/tracker/services/coachNote';
import { readTargetsMet } from '@/tracker/services/targetsMet';
import { finishAnswer, getSessionSummary, volumeComparison, withoutFirstWorkoutRecords, workoutName } from '@/tracker/services/finishSummary';
import { workoutMilestone } from '@/tracker/services/milestones';
import { newBadgeLine } from '@/tracker/engine/badges';
import { getBadgesEarnedIn } from '@/tracker/services/badgesService';
import { applyRoutineOffer, takeRoutineOffer, takeRoutineSave } from '@/tracker/services/routineOffer';
import { copySoon } from '@/cloud/copySync';
import { lifeLineDrawn, lifePageDue, useMemberAccess, useMemberPlan } from '@/plan/memberPlanStore';
import { lifeLineFor, type LifeLine } from '@/plan/plusForLife';
import { lifeAccountHere, readLifeRows } from '@/plan/plusForLifeRead';
import { isRoutineLimitError } from '@/plan/routineLimit';
import { updateRoutine } from '@/tracker/db/routineRepo';
import { RoutineSaveCard, type RoutineCardMode } from '@/tracker/components/RoutineSaveCard';
import { routineNameForDone } from '@/tracker/services/finishSaveChoice';
import { firstRoutineInput, offersFirstRoutine, routineCount, routineSaveFailure, saveFirstRoutine } from '@/tracker/services/saveFirstRoutine';
import { NearSavedLine } from '@/shop/NearSavedLine';
import { NearScanOffer } from '@/shop/NearScanOffer';
import { useWorkoutDone } from '@/shop/workoutDone';
import { workoutText } from '@/tracker/services/shareText';
import type { SessionSummaryData } from '@/tracker/services/finishSummary';
import { workoutShareScene } from '@/tracker/share/workoutCard';
import { workoutShareInput } from '@/tracker/share/workoutInput';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';
import { WholeWordsText } from '@/components/WholeWordsText';

const TICK = 24;

/** A half-width secondary button: hairline pill, glyph + one short word that never wraps. */
function ShareButton({
  glyph,
  label,
  spoken,
  hint,
  onPress,
}: {
  glyph: GlyphName;
  label: string;
  spoken: string;
  hint?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      accessibilityHint={hint}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        minHeight: 50,
        paddingHorizontal: space.md,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: color.borderStrong,
        backgroundColor: pressed ? inkTint(0.08) : inkTint(0.03),
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
      })}
      testID="finish-press"
    >
      <Glyph name={glyph} size={18} color={color.accent} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={{ flexShrink: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default function FinishScreen() {
  const units = useUnits(); // v0.27.0: the record and set texts follow Profile → Units
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = typeof params.id === 'string' ? params.id : params.id?.[0];

  const [data, setData] = useState<SessionSummaryData | null>(null);
  // F153: task 2.13 sends the choice.
  const feedOn = useFeedNow((s) => s.view?.kind === 'on');
  const [feedHidden, setFeedHidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState<Pick<CoachNote, 'text' | 'exercises' | 'cause' | 'source'> | null>(null);
  // R-147: the big "kg lifted vs last time" card and the exercises it opens to (kept when the AI
  // note replaces the line).
  const [hero, setHero] = useState<Pick<CoachNote, 'hero' | 'exercises' | 'cause' | 'againstId' | 'fair'> | null>(null);
  const [sharing, setSharing] = useState(false);
  const [routineLine, setRoutineLine] = useState<string | null>(null);
  // F438 part B (tasks 3.2 to 3.4): the routine card. "Save as routine and finish" hands the save here (taken once);
  // after "Just finish" a member with no own routines is asked "Will you do these exercises again?".
  const [routineCard, setRoutineCard] = useState<{
    mode: RoutineCardMode;
    name: string;
    routineId: string | null;
    retry: boolean;
    fillId: string | null;
  } | null>(null);
  const savingFirst = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const coachNotesPref = useTrackerPrefs((s) => s.coachNotes);
  // v0.25.1: the body figure chosen in Profile.
  const figure = useTrackerPrefs((s) => s.bodyFigure);
  // Phase 3: the picture to share on WhatsApp / Instagram.
  // R-147: "+45 kg more than last time" goes on the picture too, beside "Workout complete", when today beat it.
  const shareLine = hero?.hero?.shareLine ?? null;
  const scene = useMemo(
    () => (data ? workoutShareScene({ ...workoutShareInput(data), figure, ...(shareLine ? { beatLast: shareLine } : {}) }) : null),
    [data, figure, shareLine],
  );

  useEffect(() => {
    let alive = true;
    if (id) {
      getSessionSummary(id)
        .then(async (d) => {
          // R-147: the comparison is read before the screen shows, so the big card is there from the
          // first frame (it never pushes the screen down). It never fails the summary.
          // R-673 (7h): "Every target met." when Finish found every target box reached.
          const n = d ? await getSessionCoachNote(d, readTargetsMet(id)).catch(() => null) : null;
          if (alive) {
            setData(d);
            if (n) {
              setNote(n);
              setHero({ hero: n.hero, exercises: n.exercises, cause: n.cause, againstId: n.againstId ?? null, fair: n.fair === true });
            }
            setLoading(false);
          }
        })
        .catch(() => {
          if (alive) setLoading(false);
        });
    } else {
      setLoading(false);
    }
    return () => {
      alive = false;
    };
  }, [id]);

  // onboarding-signup-fixes D7 (F423): leaving the summary of a saved workout tells the gym logo offer to look again.
  const hadWorkout = useRef(false);
  useEffect(() => {
    if (data != null) hadWorkout.current = true;
  }, [data]);
  useEffect(
    () => () => {
      if (hadWorkout.current) useWorkoutDone.getState().bump();
    },
    [],
  );

  // #50: the finished workout is copied to the member's MettleUp account when signed in (a no-op otherwise).
  // R-320: that account is the one backup; the automatic Google Drive backup after each workout is gone.
  // F438 part B dropped this by mistake (found by the 1b chat, 18 Dec 2026); f438FinishCopy.test.ts keeps it.
  useEffect(() => {
    if (data) copySoon('finished a workout', 1500);
  }, [data]);

  // Make the routine from this workout (the held save, the ask card's "Save as routine", "Try again"). The save runs
  // even when the screen closes meanwhile; only the card's update waits for the screen.
  const runSave = (name: string, fillId: string | null, showBusy: boolean) => {
    if (!data || savingFirst.current) return;
    savingFirst.current = true;
    const used = name.trim() ? name.trim() : firstRoutineInput(data).name;
    if (showBusy) setRoutineCard((c) => ({ mode: 'saving', name, routineId: null, retry: false, fillId: c?.fillId ?? null }));
    saveFirstRoutine(data, used, fillId ?? undefined).then(
      (routineId) => {
        savingFirst.current = false;
        copySoon('saved a routine', 1500);
        if (mounted.current) setRoutineCard({ mode: 'saved', name: used, routineId, retry: false, fillId: null });
      },
      (e: unknown) => {
        savingFirst.current = false;
        // R-721: the limit reached at the same moment shows the failed line only (no pop-up, no "Try again").
        if (!isRoutineLimitError(e)) console.warn('[finish] could not save the routine', e);
        const f = routineSaveFailure(e);
        if (mounted.current) setRoutineCard({ mode: 'failed', name: used, routineId: null, retry: f.retry, fillId: f.fillId });
      },
    );
  };

  useEffect(() => {
    if (!data || !id) return;
    void (async () => {
      const held = await takeRoutineSave(id);
      if (held) {
        runSave(held.name, null, false);
        return;
      }
      if (!offersFirstRoutine(data, await routineCount())) return;
      const ids = data.session.exercises.map((g) => g.exercise.id);
      const name = await routineNameForDone(ids, data.session.title, data.session.startedAt).catch((e: unknown) => {
        console.warn('[finish] could not name the routine', e);
        return firstRoutineInput(data).name;
      });
      if (mounted.current) setRoutineCard({ mode: 'ask', name, routineId: null, retry: false, fillId: null });
    })().catch((e: unknown) => console.warn('[finish] could not offer the routine', e));
    // runSave reads `data` from this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, id]);

  // "Rename" on the saved card: the routine only (the workout keeps its name).
  const renameRoutine = async (name: string): Promise<void> => {
    const routineId = routineCard?.routineId;
    if (!routineId) return;
    try {
      await updateRoutine(routineId, { name });
    } catch (e) {
      console.warn('[finish] could not rename the routine', e);
      throw e;
    }
    if (mounted.current) setRoutineCard((c) => (c ? { ...c, name } : c));
  };

  // LW-11: "Update routine?" — asked here, once the summary is on screen (taken once per workout).
  useEffect(() => {
    if (!data || !id) return;
    const offer = takeRoutineOffer(id);
    if (!offer) return;
    void askConfirm({
      title: `Update "${offer.name}"?`,
      body: `${offer.text} Save these changes to the routine for next time?`,
      confirmLabel: 'Update routine',
      cancelLabel: 'Keep original',
    }).then((yes) => {
      if (!yes) return;
      applyRoutineOffer(offer).then(
        () => setRoutineLine(`"${offer.name}" is updated for next time.`),
        () => setRoutineLine("Couldn't update the routine. Your workout is saved; the routine is unchanged."),
      );
    });
  }, [data, id]);

  // The note (Phase C2; audit Phase 7: facts, not a coach): the deterministic line as soon as
  // the summary loads, then — only with the coach switch on, the member opted in AND a Groq key
  // set — a richer note when it arrives. Never blocks; falls back silently.
  useEffect(() => {
    if (!data || !coachNotesPref) return;
    let alive = true;
    // The richer note compares in its own way: it replaces the line (the big card stays).
    void getCloudCoachNote(data).then((rich) => {
      if (alive && rich) setNote({ text: rich, source: 'groq' });
    });
    return () => {
      alive = false;
    };
  }, [data, coachNotesPref]);

  // Audit Phase 9 (#4): this workout's milestone, if it is one (never blocks the summary).
  const [milestone, setMilestone] = useState<string | null>(null);
  useEffect(() => {
    if (!data || !id) return;
    let alive = true;
    void workoutMilestone(id).then((m) => {
      if (alive) setMilestone(m);
    });
    return () => {
      alive = false;
    };
  }, [data, id]);

  // F58: "New badge: Early bird" when this workout earned one (workout counts are the milestone
  // line above). Read after the summary shows; a failed read only leaves the line out.
  const [badgeLine, setBadgeLine] = useState<string | null>(null);
  useEffect(() => {
    if (!data || !id) return;
    let alive = true;
    void getBadgesEarnedIn(id).then((b) => {
      if (alive) setBadgeLine(newBadgeLine(b, units));
    });
    return () => {
      alive = false;
    };
  }, [data, id, units]);

  // R-1405: the quiet line about MettleUp Plus for life. The page listens to the kept record, so a server answer that
  // comes after the page was drawn still draws its line. A drawn line stays until the page closes; only "all places are
  // taken" may replace the promise, so the page never keeps a promise that is not true any more.
  const access = useMemberAccess();
  const lifeAsk = useMemberPlan((s) => s.giftAsk);
  const lifePromise = useMemberPlan((s) => s.lifePromise);
  const lifeFrom = useMemberPlan((s) => s.lifeFrom);
  const giftKept = useMemberPlan((s) => s.gift != null);
  const [life, setLife] = useState<LifeLine | null>(null);
  const lifeKind = life?.kind;
  useEffect(() => {
    if (!data || !id || !lifeAsk || lifeKind === 'taken') return;
    let alive = true;
    void (async () => {
      const [rows, by] = await Promise.all([readLifeRows(lifeAsk.since, lifeFrom), lifeAccountHere()]);
      const line = lifeLineFor({
        counted: rows.length,
        thisCounts: rows.some((r) => r.id === id),
        ask: lifeAsk,
        promise: lifePromise,
        by,
        now: Date.now(),
        access,
        giftKept,
        iphoneOff: access.why === 'off',
      });
      if (!alive || !line || !by || line.kind === lifeKind) return;
      setLife(line);
      lifeLineDrawn(line.kind, by);
    })().catch((e: unknown) => console.warn('[finish] the line about Plus for life could not be read', e));
    return () => {
      alive = false;
    };
    // `access` is a new object at each draw; only its reason counts here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, id, lifeAsk, lifePromise, lifeFrom, giftKept, access.why, lifeKind]);

  // R-1405: each way out of this page goes through the page "MettleUp Plus is yours." when that was not shown yet.
  const leave = (next: '/workout' | '/profile'): void => {
    if (lifePageDue()) router.replace({ pathname: '/plus-for-life', params: { next } });
    else router.dismissTo(next);
  };

  const comparison = data ? volumeComparison(data.totalVolumeKg) : null;
  // R-147: the big card compares with last time (it then holds the exercise list).
  const heroCompared = hero?.hero != null && hero.hero.tone !== 'first';
  // R-311 (owner, 3 Nov 2026): the line naming last time's workout opens it, to see what was done then.
  const lastId = hero?.againstId ?? null;
  const openLast = lastId ? () => router.push({ pathname: '/session/[id]', params: { id: lastId } }) : undefined;
  // The AI note compares in its own way; only the engine's line is about that workout.
  const noteOpensLast = note?.source === 'engine';

  const sharingText = useRef(false);
  const shareText = (title: string, getText: () => string): void => {
    if (sharingText.current) return;
    sharingText.current = true;
    void shareTextNow(getText, title).finally(() => {
      sharingText.current = false;
    });
  };

  return (
    <Screen title="Workout complete" subtitle="Saved to your history." onBack={() => leave('/workout')}>
      {loading ? (
        <View style={{ gap: space.lg }}>
          <Skeleton width="100%" height={128} radius={radius.xl} />
          <Skeleton width="100%" height={180} radius={radius.lg} />
        </View>
      ) : data ? (
        <View style={{ gap: space.lg }}>
          {/* R-147: kg lifted against the previous workout, the screen's headline. F438 (owner yes 19 Dec 2026, R-1103
              #10/#11, "every workout"): it now sits INSIDE the orange card below, so the kg shows once. */}
          {/* R-726 (F287): after a clearly lighter day, compared fairly, one steady card; with the sleep link on, last night's sleep under it. */}
          {hero?.hero ? (
            <ShortDayLine
              workoutId={data.session.id}
              startedAt={data.session.startedAt}
              tone={hero.hero.tone}
              easyWeek={!!data.easyWeek}
              drop={hero.hero.drop}
              fair={hero.fair}
            />
          ) : null}

          <HeroCard gradient={gradients.ember}>
            {/* Oct 2026: the tick sits ON the title's line (it used to float beside the whole
                block); the lines below start where the title's words start. */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
              <Icon name="check" size={TICK} color={color.onEmber} />
              <WholeWordsText style={{ flex: 1, fontFamily: type.displaySemi, fontSize: type.size.h2, color: color.onEmber }}>
                {workoutName(data)} done
              </WholeWordsText>
            </View>
            <View style={{ marginLeft: TICK + space.sm, marginTop: 2 }}>
              {/* Audit Phase 9 (#4): "Your 100th workout" — 1st, 10th, 25th, 50th, 100th… */}
              {milestone ? (
                <Text
                  accessibilityRole="header"
                  style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.onEmber, marginBottom: 2 }}
                >
                  {milestone}
                </Text>
              ) : null}
              {badgeLine ? (
                <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.onEmber, marginBottom: 2 }}>
                  {badgeLine}
                </Text>
              ) : null}
              {/* F438 (owner yes 19 Dec 2026, board H53MTK8VaJbFKM5rvsyGa6): the kg, its line, the previous workout and
                  "See each exercise" inside the orange card, above time and sets. */}
              {hero?.hero ? <KgHeroCard onEmber hero={hero.hero} exercises={heroCompared ? hero.exercises : undefined} cause={hero.cause} onOpenLast={openLast} /> : null}
              {/* UAT A-07 (30 Oct 2026): faded brown on orange was hard to read in sunlight; full strength now. */}
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.onEmber }}>
                {finishAnswer(withoutFirstWorkoutRecords(data, milestone), { kgShown: hero?.hero != null })}
              </Text>
              <NearSavedLine startedAt={data.session.startedAt} />
              {comparison && !hero?.hero ? (
                <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.onEmber, marginTop: 2 }}>
                  That's about {comparison}.
                </Text>
              ) : null}
            </View>
          </HeroCard>
          {life ? (
            <Text testID="life-line" style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>
              {life.text}
            </Text>
          ) : null}
          {/* R-1208: no visit by location with this workout: the QR scan, once a day. */}
          <NearScanOffer startedAt={data.session.startedAt} />
          {/* F153: only for a member who shares: when it is in the Gym feed, and "Hide". */}
          {feedOn ? <FeedFinishLine showAt={feedShowAt(Date.now())} now={Date.now()} hidden={feedHidden} onHide={() => setFeedHidden(true)} onShare={() => setFeedHidden(false)} /> : null}

          {/* Audit Phase 7: a line of facts (an easy week, its records, or kg lifted against the
              last workout of its kind) — plain, with no coach heading or sparkle while the coach
              is hidden, and never food or sleep advice while nutrition is. */}
          {/* R-75: the line opens to each exercise (up, down, why) with the arrow on the right. */}
          {/* R-147: the big card already says the engine's comparison; the line stays for an easy week,
              the AI note, or a comparison the card could not make. */}
          {note?.text && !(note.source === 'engine' && heroCompared && !data.easyWeek) ? (
            <CompareNote text={note.text} exercises={heroCompared ? undefined : note.exercises} cause={note.cause} onOpenLast={noteOpensLast ? openLast : undefined} />
          ) : null}

          {routineLine ? (
            <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>{routineLine}</Text>
          ) : null}

          {routineCard ? (
            <RoutineSaveCard
              mode={routineCard.mode}
              name={routineCard.name}
              exercises={data.session.exercises.map((g) => g.exercise.name)}
              canRetry={routineCard.retry}
              onNameChange={(name) => setRoutineCard((c) => (c ? { ...c, name } : c))}
              onSave={() => runSave(routineCard.name, null, true)}
              onNotNow={() => setRoutineCard(null)}
              onRetry={() => runSave(routineCard.name, routineCard.fillId, false)}
              onRename={renameRoutine}
            />
          ) : null}

          {/* 15 Oct 2026: photos on this workout (private, on this phone). */}
          {id ? <WorkoutPhotos sessionId={id} /> : null}

          {/* The totals already lead in the card above — no second copy in tiles. */}
          <SessionSummary data={withoutFirstWorkoutRecords(data, milestone)} showTotals={false} />

          {/* Oct 2026: one primary (Done), then the two ways to share side by side as equal
              buttons, then View history. It used to be four actions in three styles, with
              "Share as text" an off-centre link. The words stay short so the row never wraps;
              each says its whole name to a screen reader (and to the phone tests). */}
          <View style={{ gap: space.md, marginTop: space.sm }}>
            <PrimaryButton label="Done" icon="check" onPress={() => leave('/workout')} testID="finish-done" />
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <ShareButton
                glyph="image"
                label="Picture"
                spoken="Share as a picture"
                onPress={() => setSharing(true)}
              />
              <ShareButton
                glyph="list"
                label="Text"
                spoken={SHARE_TEXT_LABEL}
                hint={SHARE_TEXT_HINT}
                onPress={() => shareText(workoutName(data), () => workoutText(data))}
              />
            </View>
            <GhostButton label="View history" icon="calendar" onPress={() => leave('/profile')} testID="finish-history" />
          </View>
          {scene ? (
            <ShareSheet
              visible={sharing}
              scene={scene}
              fileName={`mettleup-workout-${data.session.dateISO}`}
              onClose={() => setSharing(false)}
            />
          ) : null}
        </View>
      ) : (
        <View style={{ gap: space.lg }}>
          <EmptyState
            icon="dumbbell"
            title="Summary unavailable"
            body="Your workout was saved — we just couldn't load its summary."
          />
          <PrimaryButton label="Done" icon="check" onPress={() => leave('/workout')} testID="finish-done-2" />
        </View>
      )}
    </Screen>
  );
}
