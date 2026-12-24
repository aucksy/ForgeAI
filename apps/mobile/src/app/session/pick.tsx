/**
 * F438 (part A, design D6-D8): "Pick exercises", opened by "Next" on the Workout tab's body-part card.
 * From the top: a back control, the search box, the 6 body-part chips (the ticked parts marked; a tap adds or
 * removes that part's section), "Tap each exercise you want to do.", then one section per ticked part (all 6 when
 * none is ticked), each the 5 most common exercises and "See all <part> exercises". A tap on a row picks it and
 * shows its number; the numbers are the workout's order. Typing replaces the sections with today's forgiving
 * search ("Did you mean" and "Create" when nothing matches). Pinned at the bottom: the tray of picks (a tap
 * unticks) and "Start workout (n exercises)".
 * F438 lab (owner, 19 Dec 2026: "two rows of pills ... I really love it"): the routine "Add exercise" screen's two
 * pill rows. Row 1 = the body parts ("All body parts", then the 6, ticked as on the tiles); row 2 = the equipment
 * ("All equipment", Barbell, Dumbbell ...; one at a time), which keeps only that equipment in every section and in
 * the search. A section with none of it says so and points to "All equipment".
 * Back keeps the ticks and picks (pickStore, in memory); they clear only after a workout started from them.
 * The pinned bar is add-exercise.tsx's pattern (Screen scroll={false}, ScreenBottomHeld, usePinnedBarEnd); the
 * root KeyboardRoom makes room for the keyboard.
 */
import { useRouter } from 'expo-router';
import { useCallback, useContext, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, SectionList, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { Chip, Icon, LoadError, PrimaryButton, Screen, Skeleton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { ScreenBottomHeld, usePinnedBarEnd } from '@/components/ui/Screen';
import { useBubbleRoom } from '@/components/BubbleRoom';
import { START_FAILED, navigateOnce, runGuarded } from '@/lib/guardedAction';
import { tap } from '@/lib/haptics';
import { color, radius, space, type } from '@/theme/tokens';

import { ExerciseDemoSheet } from '@/tracker/components/ExerciseDemoSheet';
import { ExerciseThumb } from '@/tracker/components/ExerciseThumb';
import { PickRow } from '@/tracker/components/PickRow';
import { getAllTrackerExercises, type TrackerExercise } from '@/tracker/db/exerciseInfo';
import { getHiddenExerciseIds } from '@/tracker/db/exerciseManage';
import { buttonLabel } from '@/tracker/lib/narrowWindow';
import { GEAR_LABEL } from '@/tracker/components/ExercisePickerList';
import { ALL_GEAR_WORD, ALL_PARTS_WORD, SEE_ALL_WORD, noGearLine, pickGears, pickSections, pickStartLabel, pillScrollTo, readPickData, type Gear } from '@/tracker/lib/pickScreenData';
import { createOffer, didYouMean, filterExercises } from '@/tracker/services/exerciseSearch';
import { pickSafeCreate, pickSafeStart } from '@/tracker/services/pickStart';
import { askAboutOpenWorkout, openActiveWorkout } from '@/tracker/services/workoutStart';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { useExerciseList } from '@/tracker/store/exerciseListStore';
import { PART_LABEL, PART_ORDER, usePickStore, type Part } from '@/tracker/store/pickStore';

type Row = TrackerExercise;
interface Section {
  key: string;
  part: Part | null;
  data: Row[];
  more: boolean;
}

export default function PickExercisesScreen() {
  const router = useRouter();
  const bubbleRoom = useBubbleRoom();
  const version = useExerciseList((s) => s.version);
  const parts = usePickStore((s) => s.parts);
  const picks = usePickStore((s) => s.picks);
  const togglePart = usePickStore((s) => s.togglePart);
  const togglePick = usePickStore((s) => s.togglePick);
  const clearParts = usePickStore((s) => s.clearParts);

  const [all, setAll] = useState<Row[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [gear, setGear] = useState<Gear | null>(null);
  const [expanded, setExpanded] = useState<Set<Part>>(new Set());
  const [demo, setDemo] = useState<Row | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const nav = useRef(false);
  const listRef = useRef<SectionList<Row, Section>>(null);

  useEffect(() => {
    let alive = true;
    readPickData({ all: getAllTrackerExercises, hidden: getHiddenExerciseIds })
      .then((d) => {
        if (!alive) return;
        setAll(d.all);
        setHidden(d.hidden);
        setLoaded(true);
        setFailed(false);
      })
      .catch((e: unknown) => {
        // A re-read that fails keeps the list already on screen (as today's list).
        console.warn('[ForgeErr] pick exercises: the exercises could not be read', e);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt, version]);

  const byId = useMemo(() => new Map(all.map((e) => [e.id, e])), [all]);
  const visible = useMemo(() => all.filter((e) => !hidden.has(e.id)), [all, hidden]);
  const picked = useMemo(() => picks.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : [])), [picks, byId]);
  const numberOf = useMemo(() => new Map(picked.map((e, i) => [e.id, i + 1])), [picked]);

  const searched = useDeferredValue(query);
  const searching = searched.trim() !== '';
  const results = useMemo(() => (searching ? filterExercises(visible, { query: searched, muscle: null, equipment: gear }) : []), [visible, searched, searching, gear]);
  const gears = useMemo(() => pickGears(all, hidden), [all, hidden]);
  const createName = searching && loaded ? createOffer(searched, all) : null;
  const suggestion = createName ? didYouMean(searched, results) : null;

  const sections = useMemo<Section[]>(() => {
    if (searching) return [{ key: 'search', part: null, data: results, more: false }];
    return pickSections(all, hidden, parts, expanded, gear).map((s) => ({ key: s.part, part: s.part, data: s.data, more: s.more }));
  }, [searching, results, all, hidden, parts, expanded, gear]);

  // Adding a part on this screen scrolls to its new section.
  const scrollTo = useRef<Part | null>(null);
  useEffect(() => {
    const p = scrollTo.current;
    if (!p) return;
    scrollTo.current = null;
    const i = sections.findIndex((s) => s.part === p);
    if (i >= 0) listRef.current?.scrollToLocation({ sectionIndex: i, itemIndex: 0, viewOffset: 40, animated: true });
  }, [sections]);

  const onChip = (p: Part): void => {
    tap();
    if (!parts.includes(p)) scrollTo.current = p;
    togglePart(p);
  };

  const onAllParts = (): void => {
    tap();
    clearParts();
  };

  // The chosen equipment pill is moved fully into view (it was cut to "Dumb" at the screen's edge).
  const gearRow = useRef<ScrollView>(null);
  const gearAt = useRef({ x: 0, w: 0 });
  const gearPills = useRef(new Map<Gear, { x: number; w: number }>());
  const showGearPill = (g: Gear): void => {
    const pill = gearPills.current.get(g);
    const to = pill ? pillScrollTo(pill, gearAt.current, space.screenX) : null;
    if (to != null) gearRow.current?.scrollTo({ x: to, animated: true });
  };

  const onGear = (g: Gear | null): void => {
    tap();
    setGear((cur) => (g == null || cur === g ? null : g));
    if (g) showGearPill(g);
  };

  const onToggle = useCallback(
    (ex: Row) => {
      tap();
      setStartError(null);
      togglePick(ex.id);
    },
    [togglePick],
  );

  const pickedNow = (): Row[] => usePickStore.getState().picks.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));

  const steps = {
    hydrate: () => useActiveWorkout.getState().hydrate(),
    ask: () => askAboutOpenWorkout({ startLabel: 'Start workout' }),
    resume: () => void openActiveWorkout(router),
    start: () => useActiveWorkout.getState().startPicked(pickedNow()),
    show: () => router.replace('/session/active'),
    clearPicks: () => usePickStore.getState().clear(),
  };

  const onStart = (): void => {
    if (picks.length === 0) return;
    setStartError(null);
    void runGuarded(
      startingRef,
      async () => {
        setStarting(true);
        try {
          const how = await pickSafeStart(steps);
          return how === 'started' ? ('left' as const) : undefined;
        } finally {
          setStarting(false);
        }
      },
      () => setStartError(START_FAILED),
    );
  };

  // D8: "Create" starts the workout with the picks, then opens the new-exercise form for it (Save adds it there).
  // F438 build fix (18 Dec 2026): after "Resume workout" the form opens too, for the open workout (pickSafeCreate).
  const onCreate = (typed: string): void => {
    setStartError(null);
    void runGuarded(
      startingRef,
      async () => {
        const how = await pickSafeCreate({
          ...steps,
          openForm: () => {
            navigateOnce(nav, () => router.push(`/library/new?for=workout&name=${encodeURIComponent(typed.trim())}`));
          },
        });
        // After "Resume workout" this page stays under the open workout: its buttons must work again.
        return how === 'started' ? ('left' as const) : undefined;
      },
      () => setStartError(START_FAILED),
    );
  };

  const n = picked.length;
  const barEnd = usePinnedBarEnd();
  const { fontScale } = useWindowDimensions();
  const [barW, setBarW] = useState(0);
  // F438 task 4.4 (his "Yes, same fix", 18 Dec 2026): no pick = a greyed, disabled "Start workout" (disabled below).
  const long = pickStartLabel(n);

  const searchBox = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 48,
        paddingLeft: space.md,
        borderRadius: radius.md,
        backgroundColor: color.surfaceSunken,
        borderWidth: 1,
        borderColor: color.border,
      }}
    >
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search exercises"
        placeholderTextColor={color.inkMuted}
        autoCorrect={false}
        accessibilityLabel="Search exercises"
        testID="pick-search"
        style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.ink, paddingVertical: 0 }}
      />
      {query !== '' ? (
        <Pressable
          onPress={() => setQuery('')}
          accessibilityRole="button"
          accessibilityLabel="Clear the search"
          style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
          testID="pick-clear-search"
        >
          <Icon name="close" size={18} color={color.inkMuted} />
        </Pressable>
      ) : null}
    </View>
  );

  const offers = createName ? (
    <View style={{ gap: space.sm, marginTop: space.sm }}>
      {suggestion ? (
        <Pressable
          onPress={() => onToggle(suggestion)}
          accessibilityRole="button"
          accessibilityLabel={`Did you mean ${suggestion.name}?`}
          style={({ pressed }) => [offerRow(), { borderStyle: 'solid', opacity: pressed ? 0.7 : 1 }]}
          testID="pick-did-you-mean"
        >
          <Icon name="check" size={18} color={color.accent} />
          <Text style={offerText()} numberOfLines={2}>
            Did you mean <Text style={{ fontFamily: type.bodySemi, color: color.accent }}>{suggestion.name}</Text>?
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        onPress={() => onCreate(createName)}
        accessibilityRole="button"
        accessibilityLabel={`Create “${createName}”`}
        style={({ pressed }) => [offerRow(), { opacity: pressed ? 0.7 : 1 }]}
        testID="pick-create"
      >
        <Icon name="plus" size={18} color={color.accent} />
        <Text numberOfLines={2} style={offerText()}>
          Create “{createName}”
        </Text>
      </Pressable>
    </View>
  ) : null;

  const header = (
    <View style={{ gap: space.md, marginBottom: space.sm }}>
      {/* The routine "Add exercise" screen's two pill rows (ExercisePickerList): the same pills and spacing. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={pillRowEdge()} contentContainerStyle={pillRow()}>
        <View style={{ marginRight: space.sm }}>
          <Chip label={ALL_PARTS_WORD} selected={parts.length === 0} onPress={onAllParts} testID="pick-chip-all" />
        </View>
        {PART_ORDER.map((p) => (
          <Chip key={p} label={PART_LABEL[p]} selected={parts.includes(p)} role="checkbox" onPress={() => onChip(p)} testID={`pick-chip-${p}`} />
        ))}
      </ScrollView>
      {gears.length > 1 ? (
        <ScrollView
          ref={gearRow}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={(e) => (gearAt.current.x = e.nativeEvent.contentOffset.x)}
          onLayout={(e) => (gearAt.current.w = e.nativeEvent.layout.width)}
          style={pillRowEdge()}
          contentContainerStyle={pillRow()}
        >
          <View style={{ marginRight: space.sm }}>
            <Chip label={ALL_GEAR_WORD} selected={gear == null} onPress={() => onGear(null)} testID="pick-gear-all" />
          </View>
          {gears.map((g) => (
            <View key={g} onLayout={(e) => void gearPills.current.set(g, { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width })}>
              <Chip label={GEAR_LABEL[g]} selected={gear === g} onPress={() => onGear(g)} testID={`pick-gear-${g}`} />
            </View>
          ))}
        </ScrollView>
      ) : null}
      <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>Tap each exercise you want to do.</Text>
    </View>
  );

  const body = !loaded ? (
    failed ? (
      <LoadError
        what="your exercises"
        onRetry={() => {
          setFailed(false);
          setAttempt((a) => a + 1);
        }}
      />
    ) : (
      <View style={{ gap: space.sm }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} width="100%" height={64} radius={radius.md} />
        ))}
      </View>
    )
  ) : (
    <SectionList<Row, Section>
      ref={listRef}
      sections={sections}
      keyExtractor={(item, i) => `${item.id}-${i}`}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      stickySectionHeadersEnabled={false}
      initialNumToRender={14}
      windowSize={9}
      ListHeaderComponent={header}
      // Proof find 1221: the list itself runs to the screen's edges (a list cuts off what sits outside it), and its
      // rows keep the page margin through this padding, so only the chip rows reach the edges.
      style={{ marginHorizontal: -space.screenX }}
      contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: space.xl + bubbleRoom }}
      ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
      onScrollToIndexFailed={() => undefined}
      renderSectionHeader={({ section }) =>
        section.part ? (
          <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink, marginTop: space.md, marginBottom: space.sm }}>
            {PART_LABEL[section.part]}
          </Text>
        ) : null
      }
      renderSectionFooter={({ section }) =>
        section.part && section.more ? (
          <Pressable
            onPress={() => {
              const p = section.part as Part;
              setExpanded((cur) => new Set(cur).add(p));
            }}
            accessibilityRole="button"
            accessibilityLabel={`See all ${SEE_ALL_WORD[section.part]} exercises`}
            testID={`pick-see-all-${section.part}`}
            style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accentBright }}>{`See all ${SEE_ALL_WORD[section.part]} exercises`}</Text>
          </Pressable>
        ) : section.part && section.data.length === 0 && gear ? (
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.sm }}>{noGearLine(section.part)}</Text>
        ) : section.part == null ? (
          offers
        ) : null
      }
      renderItem={({ item }) => <PickRow ex={item} number={numberOf.get(item.id) ?? null} onToggle={onToggle} onDemo={setDemo} />}
      extraData={numberOf}
    />
  );

  return (
    <Screen scroll={false} title="Pick exercises" onBack={() => router.back()}>
      <ScreenBottomHeld.Provider value>
        <View style={{ flex: 1, gap: space.md }}>
          {searchBox}
          {body}
        </View>
      </ScreenBottomHeld.Provider>
      <View style={{ paddingTop: space.sm, paddingBottom: barEnd, gap: space.sm }} onLayout={(e) => setBarW(Math.round(e.nativeEvent.layout.width))}>
        {n > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} testID="pick-tray">
            {picked.map((ex, i) => (
              <Pressable
                key={ex.id}
                onPress={() => onToggle(ex)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${ex.name}, number ${i + 1}`}
                testID={`pick-tray-${i + 1}`}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <View pointerEvents="none">
                  <ExerciseThumb catalogKey={ex.catalogKey} name={ex.name} size={40} media={{ uri: ex.mediaUri, type: ex.mediaType }} />
                </View>
                <View
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    minWidth: 18,
                    height: 18,
                    borderRadius: 9,
                    paddingHorizontal: 4,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: color.accent,
                  }}
                >
                  <Text style={{ fontFamily: type.bodySemi, fontSize: 11, color: color.onAccent }}>{i + 1}</Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <PrimaryButton
          label={buttonLabel(long, barW, fontScale)}
          accessibilityLabel={long}
          oneLine /* F438 UAT (run 50220827553): "Start workout (2 exercises)" wrapped onto 2 lines at 360 dp, font 1.3 */
          disabled={n === 0}
          loading={starting}
          onPress={onStart}
          testID="pick-start"
        />
        <InlineError message={startError} />
      </View>
      <ExerciseDemoSheet
        visible={demo != null}
        catalogKey={demo?.catalogKey ?? null}
        name={demo?.name ?? ''}
        media={demo ? { uri: demo.mediaUri, type: demo.mediaType } : null}
        onClose={() => setDemo(null)}
      />
    </Screen>
  );
}

// The pill rows' spacing, as ExercisePickerList's rows (gap, end room), with room for the pressed scale.
// Proof find 1221 (21 Dec 2026): the rows stopped at the page margin and cut the last chip ("Dumb"). They now run to
// the screen's edges, so a cut chip at the edge reads as "scroll for more"; the first chip still lines up with the page.
const pillRowEdge = () => ({ marginHorizontal: -space.screenX }) as const;
const pillRow = () => ({ gap: space.sm, paddingHorizontal: space.screenX, paddingVertical: space.xs }) as const;

// Read when drawn: gym branding repaints the tokens.
const offerRow = () =>
  ({
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    borderStyle: 'dashed',
  }) as const;

// Read when drawn: gym branding repaints the tokens.
const offerText = () => ({ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.ink }) as const;
