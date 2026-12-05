/**
 * R-680: the restore question after a sign-in on an empty phone (cloud/restoreAsk.ts holds the rule, the words and
 * the answer). One sheet, two steps:
 *   ask      "Welcome back, <name>" (R-917): what comes back; "Bring back my workouts" (main button) or "Not now".
 *   confirm  "Delete your saved data?": the delete said plainly, with the 7 days; "Delete and start fresh" (red) or
 *            "Go back".
 * Nothing is deleted from the first step: Not now, the ×, the back button and a tap outside all lead to the
 * confirm; from the confirm they all lead back to the question. A double tap never answers twice.
 *
 * Mounted once at the app root (outside the welcome/app switch), so the question stays on screen while the welcome
 * screen gives way to the app.
 */
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';

import { GhostButton, PrimaryButton, Sheet } from '@/components/ui';
import { sheetWaitNow } from '@/components/ui/sheetClock';
import { RESTORE_WORDS, useRestoreAsk } from '@/cloud/restoreAsk';
import { color, radius, space, type } from '@/theme/tokens';

const CRITICAL_TINT = 'rgba(208, 59, 59, 0.16)';
const CRITICAL_PRESSED = 'rgba(208, 59, 59, 0.28)';

/** Read when it draws, so a gym's branding repaints it (test/theme/noModuleColours.test.ts). */
const bodyStyle = () => ({ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, lineHeight: 21 }) as const;

export function RestoreChoiceHost() {
  const open = useRestoreAsk((s) => s.open);
  const step = useRestoreAsk((s) => s.step);
  const n = useRestoreAsk((s) => s.n);
  const name = useRestoreAsk((s) => s.name);
  const photo = useRestoreAsk((s) => s.photo);
  const gym = useRestoreAsk((s) => s.gym);
  // A sheet that just closed (the welcome's code sheet) slides away first: two Modals in one frame can lose this one.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!open) {
      setReady(false);
      return undefined;
    }
    const wait = sheetWaitNow();
    if (wait === 0) {
      setReady(true);
      return undefined;
    }
    const t = setTimeout(() => setReady(true), wait);
    return () => clearTimeout(t);
  }, [open]);
  // One answer per step: a double tap on Not now never lands on "Delete and start fresh".
  const done = useRef(false);
  useEffect(() => {
    done.current = false;
  }, [open, step]);
  const once = (fn: () => void) => () => {
    if (done.current) return;
    done.current = true;
    fn();
  };
  const s = useRestoreAsk.getState();

  if (step === 'ask') {
    return (
      <Sheet visible={open && ready} title={RESTORE_WORDS.askTitle(name)} onClose={once(s.toConfirm)} closeLabel={RESTORE_WORDS.fresh}>
        <Text style={bodyStyle()}>{RESTORE_WORDS.askBody({ n, photo, gym })}</Text>
        <PrimaryButton label={RESTORE_WORDS.restore} onPress={once(() => s.answer('restore'))} testID="restore-choice-host-once" />
        <GhostButton label={RESTORE_WORDS.fresh} onPress={once(s.toConfirm)} />
      </Sheet>
    );
  }
  return (
    <Sheet visible={open && ready} title={RESTORE_WORDS.confirmTitle} onClose={once(s.back)} closeLabel={RESTORE_WORDS.back}>
      <Text style={bodyStyle()}>{RESTORE_WORDS.confirmBody(n)}</Text>
      <Pressable
        onPress={once(() => s.answer('fresh'))}
        accessibilityRole="button"
        accessibilityLabel={RESTORE_WORDS.confirm}
        style={({ pressed }) => ({
          minHeight: 52,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: color.critical,
          backgroundColor: pressed ? CRITICAL_PRESSED : CRITICAL_TINT,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: space.xl,
          paddingVertical: space.sm,
          marginTop: space.sm,
        })}
        testID="restore-choice-host-once-2"
      >
        <Text style={{ fontFamily: type.bodyBold, fontSize: 16, color: color.criticalText, textAlign: 'center' }}>{RESTORE_WORDS.confirm}</Text>
      </Pressable>
      <GhostButton label={RESTORE_WORDS.back} onPress={once(s.back)} />
    </Sheet>
  );
}
