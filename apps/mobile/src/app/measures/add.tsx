/**
 * Measures → "+" (R3, PLAN §4.3): ONE form for a day — the date, body weight, any of the ten
 * measurements and a picture, as Hevy's "+". Blank boxes are skipped. An earlier day that
 * already has a value asks before replacing it (as the old body-weight and measurement forms
 * did); a likely body-weight typo gets the same one gentle question.
 */
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { isStorageFull } from '@/components/saveProblemStore';
import { askConfirm, Card, GhostButton, IconButton, PrimaryButton, Screen } from '@/components/ui';
import { getBodyWeightHistory } from '@/db/repos/userRepo';
import { qaRead } from '@/lib/qaFault';
import { readWithRetry } from '@/lib/retryRead';
import { todayISO } from '@/lib/date';
import { trimNum } from '@/lib/format';
import { success } from '@/lib/haptics';
import { reportCaught } from '@/lib/reportCaught';
import { tell } from '@/lib/tell';
import { kgToShown, weightUnitOf } from '@/lib/units';
import { useUnits } from '@/lib/useUnits';
import { color, space, type } from '@/theme/tokens';
import { DayRow, FormNote, NumberBox } from '@/tracker/components/BodyEntrySheet';
import { DatePickerSheet } from '@/tracker/components/DatePickerSheet';
import { saveDayEntries, setPhotoDate } from '@/tracker/db/bodyEntries';
import { getMeasurements } from '@/tracker/db/measurementRepo';
import { bodyWeightTypo, bodyWeightTypoText, replaceMeasurementsQuestion, replaceWeighInQuestion, shouldAskReplace } from '@/tracker/engine/bodyCheck';
import { MEASURE_LABEL, measureToShown, measureUnit, summarize, type MeasureKind, type MeasurementEntry } from '@/tracker/engine/measurements';
import { MEASURE_CHIPS, entryPlan, openingChip } from '@/tracker/lib/measuresView';
import { refreshPhotoBackup } from '@/tracker/services/photoBackup';
import { addPhotoFromCamera, addPhotoFromGallery } from '@/tracker/services/progressPhotos';
import type { BodyWeightEntry } from '@/types/models';

export default function AddMeasuresScreen() {
  const router = useRouter();
  const units = useUnits();
  const params = useLocalSearchParams<{ kind?: string }>();
  const first = openingChip(params.kind);
  const [day, setDay] = useState(todayISO());
  const [pickingDay, setPickingDay] = useState(false);
  const [weight, setWeight] = useState('');
  const [typed, setTyped] = useState<Partial<Record<MeasureKind, string>>>({});
  const [weightsRead, setWeights] = useState<BodyWeightEntry[]>([]);
  const [entriesRead, setEntries] = useState<MeasurementEntry[]>([]);
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // R-634: the day's earlier entries were read. Until then Save reads them first, so nothing is
  // replaced without the replace question.
  const [historyRead, setHistoryRead] = useState(false);
  const busy = useRef(false);
  // R-691 S3b: false once the page is closed (×, back, swipe). A save still waiting then stops: no
  // sheet over Body, nothing written, no second go-back.
  const onPage = useRef(true);
  const navigation = useNavigation();
  useEffect(
    () =>
      navigation.addListener('beforeRemove', () => {
        onPage.current = false;
      }),
    [navigation],
  );
  // R-691 S3c: what the boxes hold right now, read again after Save's wait.
  const onScreen = useRef({ weight, typed, day });
  onScreen.current = { weight, typed, day };
  // R-691 S2b: failed saves in a row on this page; a save that works resets it.
  const failedSaves = useRef(0);
  const notSavedLine = (): string =>
    failedSaves.current >= 2
      ? "It still isn't saving. Write your numbers down, then close the app and open it again."
      : 'The numbers you typed are still filled in on this page.';

  /**
   * R-691: the day's earlier entries, tried again quietly (4 tries, about 4 s) before a read counts
   * as failed. Each quiet retry leaves a log line; the member sees nothing unless every try fails.
   */
  const readHistory = (where: string, wanted?: () => boolean) =>
    readWithRetry(() => Promise.all([qaRead('add-measures/history', getBodyWeightHistory), getMeasurements()]), {
      wanted,
      onRetry: (e) => reportCaught(`${where}/retried`, e),
    });

  useEffect(() => {
    let alive = true;
    void readHistory('add-measures/history-read', () => alive)
      .then(([w, m]) => {
        if (!alive) return;
        setWeights(w);
        setEntries(m);
        setHistoryRead(true);
      })
      .catch((e: unknown) => reportCaught('add-measures/history-read', e));
    return () => {
      alive = false;
    };
  }, []);

  const lastWeight = weightsRead.length > 0 ? weightsRead[weightsRead.length - 1] : null;
  const hints: Partial<Record<MeasureKind, number>> = {};
  for (const s of summarize(entriesRead)) hints[s.kind] = s.latest;
  // The measure the page was opened from goes first, so the box the member wants is on top.
  const order = [first, ...MEASURE_CHIPS.filter((c) => c !== first)];

  const addPicture = async (from: 'camera' | 'gallery'): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setNote(null);
    try {
      const photo = from === 'camera' ? await addPhotoFromCamera() : await addPhotoFromGallery();
      if (photo) {
        // R-634: the picture is added even when its date cannot move; the line says so.
        setPhotoIds((ids) => [...ids, photo.id]);
        if (photo.dateISO !== day) {
          try {
            await setPhotoDate(photo.id, day);
          } catch (e) {
            reportCaught('add-measures/photo-date', e);
            setNote("Picture added, but its date didn't change. Change it in Progress photos.");
          }
        }
        void refreshPhotoBackup().catch((e: unknown) => reportCaught('add-measures/photo-backup', e));
      }
    } catch (e) {
      const denied = e instanceof Error && e.message === 'camera-denied';
      // A refused camera is the member's own choice, not a failure: its own line, no log.
      if (!denied) reportCaught('add-measures/picture', e);
      setNote(denied ? 'Camera not allowed. Allow the camera for MettleUp in your phone settings, or choose a photo from the gallery.' : "Couldn't add the picture. Please try again.");
    } finally {
      busy.current = false;
    }
  };

  /** A bad number or nothing typed stops a save, with its own line. True = go on and save. */
  const readyToSave = (plan: ReturnType<typeof entryPlan>): boolean => {
    if (plan.bad.length > 0) {
      void tell('Check the numbers', `${plan.bad.join(', ')}: type a number above 0, like 82.5.`);
      return false;
    }
    if (plan.empty) {
      if (photoIds.length > 0) {
        router.back();
        return false;
      }
      void tell('Nothing to save', 'Type at least one measure, or add a picture.');
      return false;
    }
    return true;
  };

  const onSave = async (): Promise<void> => {
    if (busy.current) return;
    let plan = entryPlan(weight, typed, units);
    if (!readyToSave(plan)) return;
    busy.current = true;
    setSaving(true);
    // R-691: Try again on the "Couldn't save just now" sheet runs the save once more, after this one ends.
    let again = false;
    try {
      let weights = weightsRead;
      let entries = entriesRead;
      if (!historyRead) {
        try {
          // S3b: closing the page ends the quiet tries.
          [weights, entries] = await readHistory('add-measures/history-reread', () => onPage.current);
        } catch (e) {
          // Every quiet try failed. No reason is shown (R-691 N1): the numbers stay in the boxes.
          reportCaught('add-measures/history-reread', e);
          if (!onPage.current) return;
          failedSaves.current += 1;
          again = await askConfirm({
            title: "Couldn't save just now",
            body: notSavedLine(),
            confirmLabel: 'Try again',
            cancelLabel: 'Close',
          });
          return;
        }
        if (!onPage.current) return;
        setWeights(weights);
        setEntries(entries);
        setHistoryRead(true);
        // S3c: the numbers (and the day) on the page NOW, not the ones from before the wait.
        plan = entryPlan(onScreen.current.weight, onScreen.current.typed, units);
        if (!readyToSave(plan)) return;
      }
      const dayNow = onScreen.current.day;
      const today = todayISO();
      if (plan.weightKg != null) {
        const hit = bodyWeightTypo(plan.weightKg, weights, { dateISO: dayNow });
        if (hit && !(await askConfirm({ title: bodyWeightTypoText(hit, plan.weightKg, units), confirmLabel: 'Keep it', cancelLabel: 'Fix it' }))) return;
        const other = weights.find((w) => w.dateISO === dayNow);
        if (other && shouldAskReplace(dayNow, today, other)) {
          const ok = await askConfirm({
            title: replaceWeighInQuestion(other, units, today),
            body: 'That day already has a weigh-in. Saving replaces it.',
            confirmLabel: 'Replace',
            destructive: true,
          });
          if (!ok) return;
        }
      }
      const over = entries.filter((e) => e.dateISO === dayNow && plan.measures[e.kind] != null);
      if (shouldAskReplace(dayNow, today, over.length > 0 ? over : null)) {
        const parts = over.map((e) => `${MEASURE_LABEL[e.kind]} ${trimNum(measureToShown(e.kind, e.value, units))} ${measureUnit(e.kind, units)}`);
        const ok = await askConfirm({
          title: replaceMeasurementsQuestion(parts, dayNow, today),
          body: 'That day already has these. Saving replaces them.',
          confirmLabel: 'Replace',
          destructive: true,
        });
        if (!ok) return;
      }
      if (!onPage.current) return;
      // S4 (G2 critic 4): the weight and the measures in ONE transaction: all of the day, or none of it.
      await saveDayEntries(dayNow, plan.weightKg, plan.measures);
      failedSaves.current = 0;
      // Pictures added before the day was changed move to the day saved.
      let kept = 0;
      for (const id of photoIds) {
        try {
          await setPhotoDate(id, dayNow);
        } catch (e) {
          reportCaught('add-measures/save-photo-date', e);
          kept += 1;
        }
      }
      // S3b: the page was closed meanwhile: never a second go-back (it would close Body too).
      if (!onPage.current) return;
      success();
      router.back();
      if (kept > 0) {
        void tell(kept === 1 ? 'Saved. A picture kept its old date' : `Saved. ${kept} pictures kept their old date`, 'Change the date in Progress photos.');
      }
    } catch (e) {
      // A failed write is not tried again by itself (R-691 write rule): one Close, the numbers stay.
      reportCaught('add-measures/save', e);
      if (!onPage.current) return;
      failedSaves.current += 1;
      // S4b: only a full phone is named, because only the member can fix it.
      void tell("Couldn't save just now", isStorageFull(e) ? "Your phone's storage may be full. Free some space, then tap Save again." : notSavedLine());
    } finally {
      busy.current = false;
      setSaving(false);
      // The newest Save (the numbers on screen now), never a stale copy of this one (R-691 R4).
      if (again && onPage.current) void saveRef.current();
    }
  };
  const saveRef = useRef(onSave);
  saveRef.current = onSave;

  const wUnit = weightUnitOf(units);

  return (
    <Screen
      title="Add measures"
      subtitle="Fill in any you like."
      right={
        <IconButton
          icon="close"
          onPress={() => {
            onPage.current = false;
            router.back();
          }}
          accessibilityLabel="Close"
        />
      }
    >
      <View style={{ gap: space.lg }}>
        <DayRow dateISO={day} onPress={() => setPickingDay(true)} label="Date" />
        <Card style={{ gap: space.md }}>
          {order.map((c) => (
            <View key={c} style={{ gap: 6 }}>
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>
                {c === 'bodyweight' ? 'Body weight' : MEASURE_LABEL[c]}
              </Text>
              {c === 'bodyweight' ? (
                <NumberBox
                  value={weight}
                  onChangeText={setWeight}
                  unit={wUnit}
                  placeholder={lastWeight ? trimNum(kgToShown(lastWeight.weightKg, units)) : '—'}
                  accessibilityLabel={`Body weight in ${wUnit}`}
                />
              ) : (
                <NumberBox
                  value={typed[c] ?? ''}
                  onChangeText={(t) => setTyped((cur) => ({ ...cur, [c]: t }))}
                  unit={measureUnit(c, units)}
                  placeholder={hints[c] != null ? trimNum(measureToShown(c, hints[c] as number, units)) : '—'}
                  accessibilityLabel={`${MEASURE_LABEL[c]} in ${measureUnit(c, units) === '%' ? 'percent' : measureUnit(c, units) === 'in' ? 'inches' : 'centimetres'}`}
                />
              )}
            </View>
          ))}
        </Card>

        <Card style={{ gap: space.sm }}>
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>Add picture</Text>
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>
            {photoIds.length > 0 ? `${photoIds.length} ${photoIds.length === 1 ? 'picture' : 'pictures'} added. They stay on your phone.` : 'A progress photo for this day. It stays on your phone.'}
          </Text>
          <GhostButton label="Take a picture" icon="camera" onPress={() => void addPicture('camera')} />
          <GhostButton label="Choose from gallery" onPress={() => void addPicture('gallery')} />
          <FormNote text={note} tone="error" />
        </Card>

        <PrimaryButton label="Save" icon="check" loading={saving} onPress={() => void onSave()} />
      </View>
      <DatePickerSheet
        visible={pickingDay}
        title="Date"
        value={day}
        onChoose={(iso) => {
          setDay(iso);
          setPickingDay(false);
        }}
        onClose={() => setPickingDay(false)}
      />
    </Screen>
  );
}
