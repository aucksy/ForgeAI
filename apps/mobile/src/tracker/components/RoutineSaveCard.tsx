/**
 * F438 part B (tasks 3.2 to 3.4): the summary's routine card. Four looks:
 * - "ask": "Will you do these exercises again?" (after "Just finish" with no own routines), the line, the exercises,
 *   a name box, "Save as routine" and "Not now".
 * - "saving": the same card while the save runs (buttons off).
 * - "saved": a green check, "Saved as a routine", the name, the exercises one per line, "Rename" (a name box with
 *   "Save" that renames the routine only) and "Next time, find it in "My routines" on the Workout tab.".
 * - "failed": "Couldn't save the routine. Your workout is saved.", with "Try again" only when a retry can help.
 * The screen owns the save; this card only draws and reports taps.
 */
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Card, GhostButton, Icon, PrimaryButton } from '@/components/ui';
import { color, radius, space, type } from '@/theme/tokens';
import { tint } from '@/theme/tint';

import { SAVE_FIRST_ROUTINE } from '../services/saveFirstRoutine';

export type RoutineCardMode = 'ask' | 'saving' | 'saved' | 'failed';

const field = () =>
  ({
    minHeight: 48,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: color.surfaceSunken,
    borderWidth: 1,
    borderColor: color.borderStrong,
    fontFamily: type.bodySemi,
    fontSize: type.size.body,
    color: color.ink,
  }) as const;

function ExerciseLines({ names }: { names: readonly string[] }) {
  return (
    <View style={{ gap: 2 }}>
      {names.map((n, i) => (
        <Text key={`${i}-${n}`} style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>
          {n}
        </Text>
      ))}
    </View>
  );
}

export function RoutineSaveCard({
  mode,
  name,
  exercises,
  canRetry,
  onNameChange,
  onSave,
  onNotNow,
  onRetry,
  onRename,
}: {
  mode: RoutineCardMode;
  name: string;
  exercises: readonly string[];
  canRetry: boolean;
  onNameChange: (name: string) => void;
  onSave: () => void;
  onNotNow: () => void;
  onRetry: () => void;
  /** Resolves when the routine has its new name; rejects when it could not be renamed. */
  onRename: (name: string) => Promise<void>;
}) {
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  if (mode === 'failed') {
    return (
      <Card style={{ gap: space.sm }}>
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>{SAVE_FIRST_ROUTINE.failed}</Text>
        {canRetry ? <GhostButton label={SAVE_FIRST_ROUTINE.retry} onPress={onRetry} testID="finish-routine-retry" /> : null}
      </Card>
    );
  }

  if (mode === 'saved') {
    const saveName = async () => {
      const next = draft.trim();
      if (!next || busy) return;
      setBusy(true);
      try {
        await onRename(next);
        setRenaming(false);
      } catch (e) {
        // Not renamed: the box stays open with "Save" on again, so the member can try again (as before R-1088).
        console.warn('[finish] the routine keeps its name; the rename box stays open', e);
      } finally {
        setBusy(false);
      }
    };
    return (
      <Card style={{ gap: space.sm }}>
        {/* F438 (owner yes 19 Dec 2026, R-1103 #10): the look of agreed board 8: a tick in a green circle, a large
            title, then the name in a box with "Rename" beside it. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(color.good, 0.16) }}>
            <Icon name="check" size={20} color={color.goodText} />
          </View>
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
            {SAVE_FIRST_ROUTINE.savedTitle}
          </Text>
        </View>
        {renaming ? (
          <View style={{ gap: space.sm }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={name}
              placeholderTextColor={color.inkFaint}
              maxLength={60}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={() => void saveName()}
              accessibilityLabel="Routine name"
              testID="finish-routine-name"
              style={field()}
            />
            <PrimaryButton label={SAVE_FIRST_ROUTINE.save} icon="check" onPress={() => void saveName()} disabled={!draft.trim() || busy} testID="finish-routine-rename-save" />
          </View>
        ) : (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: color.border,
              backgroundColor: color.surfaceSunken,
              paddingLeft: space.md,
              paddingRight: space.xs,
            }}
          >
            <Text style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.body, color: color.ink }} testID="finish-routine-saved-name">
              {name}
            </Text>
            <Pressable
              onPress={() => {
                setDraft(name);
                setRenaming(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${SAVE_FIRST_ROUTINE.rename} ${name}`}
              hitSlop={4}
              style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm, opacity: pressed ? 0.6 : 1 })}
              testID="finish-routine-rename"
            >
              <Icon name="edit" size={18} color={color.accentBright} />
              <Text style={{ fontFamily: type.bodyBold, fontSize: type.size.body, color: color.accentBright }}>{SAVE_FIRST_ROUTINE.rename}</Text>
            </Pressable>
          </View>
        )}
        <ExerciseLines names={exercises} />
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>{SAVE_FIRST_ROUTINE.savedLine}</Text>
      </Card>
    );
  }

  // "ask" and "saving"
  const saving = mode === 'saving';
  return (
    <Card style={{ gap: space.sm }}>
      <Text accessibilityRole="header" style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
        {SAVE_FIRST_ROUTINE.ask}
      </Text>
      <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>{SAVE_FIRST_ROUTINE.askLine}</Text>
      <ExerciseLines names={exercises} />
      <TextInput
        value={name}
        onChangeText={onNameChange}
        placeholderTextColor={color.inkFaint}
        maxLength={60}
        editable={!saving}
        returnKeyType="done"
        accessibilityLabel="Routine name"
        testID="finish-routine-ask-name"
        style={field()}
      />
      <PrimaryButton label={SAVE_FIRST_ROUTINE.button} icon="plus" onPress={onSave} disabled={saving || !name.trim()} loading={saving} testID="finish-routine-save" />
      <GhostButton label={SAVE_FIRST_ROUTINE.notNow} onPress={onNotNow} disabled={saving} testID="finish-routine-not-now" />
    </Card>
  );
}
