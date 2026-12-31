/**
 * Measures (R3, PLAN §4.3 — Hevy's Measures), one page instead of three (body weight,
 * measurements, photos), opened from Profile's Dashboard tile.
 *   Progress photos strip ("See all") · a graph of the chosen measure · chips Body weight / Waist /
 *   Body fat / … · that measure's dated list (tap → fix or delete, with Undo, as before) ·
 *   "+" top right → one form for the day: body weight, any measurements, a picture.
 * `?kind=bodyweight` (the "Log body weight" shortcut and widget) opens it on body weight.
 * R-120: measurements the gym's trainer took show here too, marked "From <gym>" (read-only; on a day
 * with the member's own entry, theirs is shown). Asked from the gym when the page opens (gymBodySync).
 */
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { StatHeading, leavePage } from '@/components/stats/parts';
import { askConfirm, Card, Chip, EmptyState, Icon, IconButton, LoadError, Screen, Skeleton } from '@/components/ui';
import { UndoBarSpot } from '@/components/UndoBarSpot';
import { CHIP_TOUCH_SLOP } from '@/components/ui/Chip';
import { getBodyWeightHistory } from '@/db/repos/userRepo';
import { qaRead } from '@/lib/qaFault';
import { quietRetryLog, readWithRetry } from '@/lib/retryRead';
import { dateWithYear, tinyDateWithYear, todayISO } from '@/lib/date';
import { shownDiff, trimNum } from '@/lib/format';
import { reportCaught } from '@/lib/reportCaught';
import { success, tap } from '@/lib/haptics';
import { kgToShown, shownToKg, weightUnitOf } from '@/lib/units';
import { useUnits } from '@/lib/useUnits';
import { tint } from '@/theme/tint';
import { chart, color, radius, space, type } from '@/theme/tokens';
import { Glyph } from '@/tracker/components/TrackerGlyph';
import { BodyEntrySheet, FloatAtBottom } from '@/tracker/components/BodyEntrySheet';
import { DateLineChart } from '@/tracker/components/DateLineChart';
import {
  deleteBodyWeight,
  editBodyWeight,
  editMeasurement,
  undoBodyWeight,
  undoMeasurements,
  type BodyWeightUndo,
  type MeasurementUndo,
} from '@/tracker/db/bodyEntries';
import { deleteMeasurement, getMeasurements } from '@/tracker/db/measurementRepo';
import { bodyWeightTypo, bodyWeightTypoText } from '@/tracker/engine/bodyCheck';
import { BODY_FAT_RANGE_TEXT, MEASURE_LABEL, measureInRange, measureToShown, measureUnit, shownToMeasure, type MeasurementEntry } from '@/tracker/engine/measurements';
import { MEASURE_CHIPS, changeSinceText, chipLabel, entryToOpen, openingChip, type MeasureChip } from '@/tracker/lib/measuresView';
import { getProgressPhotos, type ProgressPhoto } from '@/tracker/services/progressPhotos';
import { readGymMeasures, syncGymMeasures } from '@/tracker/services/gymBodySync';
import { useGymFresh } from '@/shop/gymFresh';
import { fromGymWords, gymPointsFor, type GymMeasuresStore, type GymPoint } from '@/shop/gymBody';
import { useGymShop } from '@/shop/gymStore';
import { isHealthWeight, WEIGHT_FROM_HC } from '@/tracker/phone/healthRead';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import type { BodyWeightEntry } from '@/types/models';
import { BubbleRoom } from '@/components/BubbleRoom';

const STRIP_MAX = 12;

/** One dated row of the chosen measure, whichever table it lives in. */
interface Row {
  id: string;
  dateISO: string;
  /** Stored value: kg for body weight, cm or % for a measurement. */
  value: number;
  weight?: BodyWeightEntry;
  measure?: MeasurementEntry;
  /** R-120: taken by the gym's trainer (read-only here). */
  gym?: GymPoint;
}

type Undo = { table: 'weight'; item: BodyWeightUndo } | { table: 'measure'; item: MeasurementUndo };


export default function MeasuresScreen() {
  const router = useRouter();
  const units = useUnits();
  const params = useLocalSearchParams<{ kind?: string }>();
  const [chip, setChip] = useState<MeasureChip>(() => openingChip(params.kind));
  // Review fix: a shortcut tap while this page is already open (on another chip) still opens it
  // on the measure it names.
  useEffect(() => {
    if (params.kind) setChip(openingChip(params.kind));
  }, [params.kind]);

  const [weights, setWeights] = useState<BodyWeightEntry[] | null>(null);
  const [measures, setMeasures] = useState<MeasurementEntry[] | null>(null);
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [failed, setFailed] = useState(false);
  // R-634: the photo read failed. Photos already on screen stay; only an empty strip shows the error.
  const [photosFailed, setPhotosFailed] = useState(false);
  const photosDown = photosFailed && photos.length === 0;
  const [gym, setGym] = useState<GymMeasuresStore>({});
  const gymLink = useGymShop((st) => st.link);

  // R-691: a photos read is working (a small spinner shows in the failure card, which cannot be tapped then).
  const [photosRetrying, setPhotosRetrying] = useState(false);
  // R-691 G5 1: each photos read gets a number; only the newest one may change the page, and never after
  // the page closed (Try again included, which used to change the page whenever it ended).
  const photosGen = useRef(0);
  const onPage = useRef(true);
  useEffect(() => {
    onPage.current = true;
    return () => {
      onPage.current = false;
    };
  }, []);
  /** The photos, tried again quietly (4 tries, about 4 s) before the card says they did not load. */
  const readPhotos = useCallback((wanted: () => boolean): Promise<void> => {
    // G5 3: every read (the page's own or Try again) shows the spinner, so two never run at once by a tap.
    setPhotosRetrying(true);
    const mine = ++photosGen.current;
    const current = () => wanted() && onPage.current && photosGen.current === mine;
    return readWithRetry(() => qaRead('body/photos-read', getProgressPhotos), {
      wanted: current,
      // G5 2: a quiet retry is logged, never reported.
      onRetry: quietRetryLog('body/photos-read'),
    }).then(
      (p) => {
        if (!current()) return;
        setPhotos(p);
        setPhotosFailed(false);
        setPhotosRetrying(false);
      },
      (e: unknown) => {
        // G5 5: a read stopped because the page closed (or a newer read began) is not a failure.
        if (!current()) return;
        reportCaught('body/photos-read', e);
        setPhotosFailed(true);
        setPhotosRetrying(false);
      },
    );
  }, []);
  const retryPhotos = (): void => {
    if (photosRetrying) return;
    void readPhotos(() => true);
  };

  // R-691 S19b (G2 critic 9): each read gets a number; only the newest one may change the page, so an
  // older read that ends late never overwrites a newer answer (Try again, an edit, the page's focus).
  const readGen = useRef(0);
  // R-1136: the gym's pop-up said that it saved new measurements: this page reads again at once.
  const measureNews = useGymFresh((s) => s.measurement);
  const load = useCallback(() => {
    let alive = true;
    const mine = ++readGen.current;
    const wanted = () => alive && readGen.current === mine;
    // R-691: weights and measures are tried again quietly too, before the page shows a failure. The QA
    // switch `body/measures-read` lets a phone test show the quiet retry and the failure (G2 critic 10).
    void readWithRetry(() => Promise.all([qaRead('body/measures-read', getBodyWeightHistory), getMeasurements()]), {
      wanted,
      onRetry: quietRetryLog('body/measures-read'),
    })
      .then(([w, m]) => {
        if (!wanted()) return;
        setWeights(w);
        setMeasures(m);
        setFailed(false);
      })
      .catch((e: unknown) => {
        // G5 5: a read stopped because the page closed (or a newer read began) is not a failure.
        if (!wanted()) return;
        reportCaught('body/measures-read', e);
        setFailed(true);
      });
    void readPhotos(wanted);
    // R-120: the kept copy at once (works offline), then ask the gym (at most every 10 minutes).
    void readGymMeasures().then((g) => alive && setGym(g));
    void syncGymMeasures(gymLink).then((changed) => {
      if (changed && alive) void readGymMeasures().then((g) => alive && setGym(g));
    });
    return () => {
      alive = false;
    };
    // measureNews is here only to read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gymLink, readPhotos, measureNews]);
  useFocusEffect(load);
  // R-691 S19b (G2 critic 9): Try again shows the page's loading shape at once, so a second tap is not possible.
  const retryMeasures = (): void => {
    setFailed(false);
    load();
  };

  const unitOf = (c: MeasureChip): string => (c === 'bodyweight' ? weightUnitOf(units) : measureUnit(c, units));
  const shown = useCallback((c: MeasureChip, v: number): number => (c === 'bodyweight' ? kgToShown(v, units) : measureToShown(c, v, units)), [units]);

  const rows: Row[] = useMemo(() => {
    const own: Row[] =
      chip === 'bodyweight'
        ? (weights ?? []).map((w) => ({ id: w.id, dateISO: w.dateISO, value: w.weightKg, weight: w }))
        : (measures ?? []).filter((m) => m.kind === chip).map((m) => ({ id: m.id, dateISO: m.dateISO, value: m.value, measure: m }));
    // R-120: the gym's, on the days the member has none of their own.
    const fromGym = gymPointsFor(gym, chip, new Set(own.map((r) => r.dateISO))).map((p) => ({ id: p.id, dateISO: p.dateISO, value: p.value, gym: p }));
    return [...own, ...fromGym];
  }, [chip, weights, measures, gym]);
  const sorted = useMemo(() => [...rows].sort((a, b) => (a.dateISO < b.dateISO ? -1 : a.dateISO > b.dateISO ? 1 : 0)), [rows]);
  const points = sorted.map((r) => ({ x: r.dateISO, y: shown(chip, r.value) }));
  const latest = sorted.length > 0 ? sorted[sorted.length - 1] : null;
  // A-32: the difference of the two values as they show, the same as in the monthly report.
  const change = sorted.length > 1 ? shownDiff(shown(chip, sorted[0].value), shown(chip, sorted[sorted.length - 1].value)) : null;

  // ------------------------------------------------ fix or delete (the flows Body weight and Measurements had)
  const [editing, setEditing] = useState<Row | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [undo, setUndo] = useState<Undo[]>([]);
  // R-634: the last Undo failed; the bar holds only the part that did not come back.
  const [undoFailed, setUndoFailed] = useState(false);

  // F55: the days whose weigh-in came from Health Connect (still the value it gave).
  const hcDays = usePhonePrefs((st) => st.healthWeightDays);
  const fromHc = (r: Row): boolean => r.weight != null && isHealthWeight(r.dateISO, r.value, hcDays ?? {});
  const valueText = (c: MeasureChip, v: number): string => `${trimNum(shown(c, v))} ${unitOf(c)}`;
  // The member's own entries only: a gym entry on that day simply gives way to theirs.
  const otherOn = (iso: string, r: Row): Row | undefined => rows.find((x) => !x.gym && x.dateISO === iso && x.id !== r.id);

  const onSaveEdit = async (text: string, dateISO: string): Promise<void> => {
    const r = editing;
    if (!r || saving) return;
    setEditError(null);
    const v = parseFloat(text.replace(',', '.'));
    const kind = r.measure?.kind;
    if (!Number.isFinite(v) || v <= 0 || (kind && !measureInRange(kind, v))) {
      setEditError(kind === 'body_fat' ? BODY_FAT_RANGE_TEXT : 'Type a number above 0, like 82.5.');
      return;
    }
    setSaving(true);
    try {
      if (r.weight) {
        const kg = shownToKg(v, units);
        const hit = bodyWeightTypo(kg, weights ?? [], { dateISO, excludeId: r.id });
        if (hit && !(await askConfirm({ title: bodyWeightTypoText(hit, kg, units), confirmLabel: 'Keep it', cancelLabel: 'Fix it' }))) return;
      }
      const other = otherOn(dateISO, r);
      if (other) {
        const ok = await askConfirm({
          title: `${dateWithYear(dateISO)} already has ${chipLabel(chip)} ${valueText(chip, other.value)}`,
          body: 'Replace it with this one?',
          confirmLabel: 'Replace',
          destructive: true,
        });
        if (!ok) return;
      }
      if (r.weight) {
        const before = r.weight;
        const out = await editBodyWeight(r.id, { dateISO, weightKg: shownToKg(v, units) });
        if (out.replaced) {
          setUndoFailed(false);
          setUndo((cur) => [...cur, { table: 'weight', item: { kind: 'edited', before, replaced: out.replaced } }]);
        }
      } else if (r.measure) {
        const before = r.measure;
        const out = await editMeasurement(r.id, { dateISO, value: shownToMeasure(before.kind, v, units) });
        if (out.replaced) {
          setUndoFailed(false);
          setUndo((cur) => [...cur, { table: 'measure', item: { kind: 'edited', before, replaced: out.replaced } }]);
        }
      }
      success();
      setEditing(null);
      load();
    } catch (e) {
      reportCaught('body/edit-save', e);
      setEditError("Couldn't save the change. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (): Promise<void> => {
    const r = editing;
    if (!r) return;
    try {
      if (r.weight) {
        await deleteBodyWeight(r.id);
        const entry = r.weight;
        setUndoFailed(false);
        setUndo((cur) => [...cur, { table: 'weight', item: { kind: 'deleted', entry } }]);
      } else if (r.measure) {
        await deleteMeasurement(r.id);
        const entry = r.measure;
        setUndoFailed(false);
        setUndo((cur) => [...cur, { table: 'measure', item: { kind: 'deleted', entry } }]);
      }
      setEditing(null);
      load();
    } catch (e) {
      reportCaught('body/delete', e);
      setEditError("Couldn't delete it. Please try again.");
    }
  };

  const onUndo = async (): Promise<void> => {
    const items = undo;
    setUndo([]);
    setUndoFailed(false);
    if (items.length === 0) return;
    const w = items.flatMap((u) => (u.table === 'weight' ? [u.item] : []));
    const m = items.flatMap((u) => (u.table === 'measure' ? [u.item] : []));
    // R-634: weigh-ins and measures are undone as two separate steps (each is one write); only the
    // step that failed goes back into a fresh Undo bar, so a second tap never repeats the part that worked.
    const left: Undo[] = [];
    if (w.length > 0) {
      try {
        await undoBodyWeight(w);
      } catch (e) {
        reportCaught('body/undo-weight', e);
        left.push(...items.filter((u) => u.table === 'weight'));
      }
    }
    if (m.length > 0) {
      try {
        await undoMeasurements(m);
      } catch (e) {
        reportCaught('body/undo-measures', e);
        left.push(...items.filter((u) => u.table === 'measure'));
      }
    }
    if (left.length > 0) {
      setUndoFailed(true);
      // Merge: an Undo for a delete made while this one ran stays on the bar.
      setUndo((cur) => [...left, ...cur]);
    }
    load();
  };
  const lastUndo = undo.length > 0 ? undo[undo.length - 1] : null;
  const undoText = (u: Undo): string => {
    if (u.item.kind === 'deleted') {
      const day = u.item.entry.dateISO;
      return `${u.table === 'weight' ? 'Weigh-in' : MEASURE_LABEL[(u.item.entry as MeasurementEntry).kind]} on ${tinyDateWithYear(day)} deleted`;
    }
    return `Replaced the entry on ${tinyDateWithYear(u.item.replaced?.dateISO ?? u.item.before.dateISO)}`;
  };

  // F199 / R-403: the chart's picked day, and the member's own entry on it (null = nothing to open).
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const pickedRow = pickedDay ? entryToOpen(rows, pickedDay) : null;
  const openRow = (r: Row): void => {
    tap();
    setEditError(null);
    setEditing(r);
  };

  const add = () => router.push({ pathname: '/measures/add', params: { kind: chip } });

  return (
    <View style={{ flex: 1 }}>
      <Screen title="Body" onBack={() => leavePage(router, '/profile')} right={<IconButton icon="plus" onPress={add} accessibilityLabel="Add measures" testID="measures-add-measures" />}>
        {/* Progress photos */}
        <StatHeading
          title="Progress photos"
          sub={photos.length > 0 ? `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}` : undefined}
          // R-691 G5 10: no "Add" while the photos cannot be read (adding one then would look like the only photo).
          action={photosDown ? undefined : { label: photos.length > 0 ? 'See all' : 'Add', spoken: photos.length > 0 ? 'See all progress photos' : 'Add a progress photo', onPress: () => router.push('/photos') }}
        />
        {photosDown ? (
          failed && weights == null ? null : (
            // R-691 G5 10: a warning look (not the "no photos yet" card), "your photos", and the whole card is
            // the Try again button (72 dp tall). While a read runs it shows a spinner and cannot be tapped.
            <Pressable
              onPress={retryPhotos}
              disabled={photosRetrying}
              accessibilityRole="button"
              accessibilityState={{ busy: photosRetrying, disabled: photosRetrying }}
              accessibilityLabel="Try loading your progress photos again"
              style={{ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: tint(color.warning, 0.08), borderWidth: 1, borderColor: tint(color.warning, 0.35) }}
              testID="measures-try-loading-your-progress-photos-again"
            >
              <Glyph name="info" size={20} color={color.warning} />
              <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.ink }}>
                {"Couldn't load your photos just now."}
              </Text>
              {photosRetrying ? (
                <ActivityIndicator size="small" color={color.accent} accessibilityLabel="Loading your photos" style={{ minWidth: 44, minHeight: 44 }} />
              ) : (
                <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent, paddingHorizontal: space.sm }}>Try again</Text>
              )}
            </Pressable>
          )
        ) : photos.length === 0 ? (
          <Pressable
            onPress={() => router.push('/photos')}
            accessibilityRole="button"
            accessibilityLabel="Add a progress photo"
            style={{ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border }}
            testID="measures-add-a-progress-photo"
          >
            <Icon name="camera" size={20} color={color.accent} />
            <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary }}>
              Add a progress photo. It stays on your phone.
            </Text>
          </Pressable>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.screenX }} contentContainerStyle={{ paddingHorizontal: space.screenX, gap: space.sm }}>
            {photos.slice(0, STRIP_MAX).map((p) => (
              <Pressable
                key={p.id}
                onPress={() => router.push('/photos')}
                accessibilityRole="button"
                accessibilityLabel={`Progress photo, ${dateWithYear(p.dateISO)}`}
                style={{ width: 84, gap: 4 }}
                testID="measures-progress-photo"
              >
                <View style={{ width: 84, height: 112, borderRadius: radius.md, overflow: 'hidden', backgroundColor: color.surfaceRaised }}>
                  <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory" />
                </View>
                <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{tinyDateWithYear(p.dateISO)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* The chosen measure */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="radiogroup"
          style={{ marginTop: space.xl, marginHorizontal: -space.screenX }}
          contentContainerStyle={{ paddingHorizontal: space.screenX, gap: space.sm, paddingVertical: CHIP_TOUCH_SLOP }}
        >
          {MEASURE_CHIPS.map((c) => (
            <Chip key={c} role="radio" label={chipLabel(c)} selected={c === chip} onPress={() => {
                setPickedDay(null);
                setChip(c);
              }} />
          ))}
        </ScrollView>

        {failed && weights == null ? (
          <LoadError what="your measures" onRetry={retryMeasures} />
        ) : weights == null || measures == null ? (
          <Skeleton width="100%" height={240} radius={radius.lg} />
        ) : !latest ? (
          <View>
            <EmptyState
              icon={chip === 'bodyweight' ? 'scale' : 'ruler'}
              title={`No ${chipLabel(chip).toLowerCase()} entries yet`}
              body="Tap + to add one. Each measure gets its own graph here."
            />
          </View>
        ) : (
          <>
            <Card style={{ marginTop: space.md }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: space.sm, marginBottom: space.md }}>
                <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{chipLabel(chip)}</Text>
                <Text style={{ fontFamily: type.monoBold, fontSize: type.size.h2, color: color.ink }}>
                  {trimNum(shown(chip, latest.value))}
                  <Text style={{ fontFamily: type.mono, fontSize: type.size.sub, color: color.inkMuted }}>{` ${unitOf(chip)}`}</Text>
                </Text>
              </View>
              {change !== null ? (
                <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.md }}>
                  {changeSinceText(change, unitOf(chip), sorted[0].dateISO)}
                </Text>
              ) : null}
              {points.length >= 2 ? (
                <DateLineChart
                  data={points}
                  color={chip === 'bodyweight' ? chart.series[0] : chart.series[1]}
                  fillGradient
                  yFormat={(n) => trimNum(n)}
                  onInspect={(p) => setPickedDay(p?.x ?? null)}
                  resetKey={chip}
                  // F199 / R-403: the picked point's box opens that day's entry to fix or delete it,
                  // as a tap on its row does; a gym-recorded point is read-only, so its box is a label.
                  onOpenPicked={pickedRow ? () => openRow(pickedRow) : undefined}
                  pickedDate={(x) => tinyDateWithYear(x)}
                />
              ) : (
                <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>Add it again on another day to see a graph.</Text>
              )}
            </Card>

            <StatHeading title="History" sub={rows.some((r) => r.gym) ? 'Tap your own entry to fix or delete it. Ask your gym to change the ones they recorded.' : 'Tap an entry to fix or delete it.'} />
            <View style={{ gap: space.sm }}>
              {[...sorted].reverse().map((r) =>
                r.gym ? (
                  <View
                    key={r.id}
                    accessible
                    accessibilityLabel={`${dateWithYear(r.dateISO)}, ${valueText(chip, r.value)}. ${fromGymWords(r.gym)}`}
                    style={{
                      minHeight: 48,
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: space.sm,
                      paddingVertical: space.sm,
                      paddingHorizontal: space.md,
                      borderRadius: radius.md,
                      backgroundColor: color.surface,
                      borderWidth: 1,
                      borderColor: color.border,
                    }}
                  >
                    <View style={{ flexShrink: 1, gap: 2 }}>
                      <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.inkSecondary }}>{dateWithYear(r.dateISO)}</Text>
                      <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.accent }}>{fromGymWords(r.gym)}</Text>
                    </View>
                    <Text style={{ fontFamily: type.mono, fontSize: type.size.body, color: color.ink }}>{valueText(chip, r.value)}</Text>
                  </View>
                ) : (
                <Pressable
                  key={r.id}
                  onPress={() => {
                    setEditError(null);
                    setEditing(r);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${dateWithYear(r.dateISO)}, ${valueText(chip, r.value)}.${fromHc(r) ? ` ${WEIGHT_FROM_HC}.` : ''} Fix or delete`}
                  style={({ pressed }) => ({
                    minHeight: 48,
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: space.sm,
                    paddingVertical: space.sm,
                    paddingHorizontal: space.md,
                    borderRadius: radius.md,
                    backgroundColor: pressed ? color.surfaceRaised : color.surface,
                    borderWidth: 1,
                    borderColor: color.border,
                  })}
                  testID="measures-from-hc-r"
                >
                  <View style={{ flexShrink: 1, gap: 2 }}>
                    <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.inkSecondary }}>{dateWithYear(r.dateISO)}</Text>
                    {/* F55: a weigh-in added from Health Connect says so (until the member fixes it). */}
                    {fromHc(r) ? (
                      <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }}>{WEIGHT_FROM_HC}</Text>
                    ) : null}
                  </View>
                  <Text style={{ fontFamily: type.mono, fontSize: type.size.body, color: color.ink }}>{valueText(chip, r.value)}</Text>
                </Pressable>
                ),
              )}
            </View>
          </>
        )}
        <BubbleRoom />
      </Screen>

      <BodyEntrySheet
        visible={editing != null}
        title={chip === 'bodyweight' ? 'Fix this weigh-in' : `Fix this ${chipLabel(chip).toLowerCase()} entry`}
        unit={unitOf(chip)}
        value={editing ? trimNum(shown(chip, editing.value)) : ''}
        dateISO={editing?.dateISO ?? todayISO()}
        valueLabel={chip === 'bodyweight' ? `Body weight in ${unitOf(chip)}` : chipLabel(chip)}
        dayTitle={chip === 'bodyweight' ? 'Weigh-in date' : 'Measurement date'}
        saving={saving}
        error={editError}
        noteFor={(iso) => {
          const other = editing ? otherOn(iso, editing) : undefined;
          return other ? `Replaces ${valueText(chip, other.value)} on ${tinyDateWithYear(iso)}.` : null;
        }}
        onSave={(text, iso) => void onSaveEdit(text, iso)}
        onDelete={() => void onDelete()}
        onClose={() => setEditing(null)}
      />
      {lastUndo ? (
        <FloatAtBottom>
          <UndoBarSpot
            key={`${undo.length}`}
            message={undoFailed ? "Couldn't undo it. Try again." : undo.length === 1 ? undoText(lastUndo) : `${undo.length} changes to your measures`}
            actionLabel={undo.length === 1 ? 'Undo' : 'Undo all'}
            onAction={() => void onUndo()}
            onDismiss={() => {
              setUndo([]);
              setUndoFailed(false);
            }}
          />
        </FloatAtBottom>
      ) : null}
    </View>
  );
}
