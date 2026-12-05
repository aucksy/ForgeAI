/**
 * R-795 slice 2: the coach's "Delete this?" card. The coach can no longer delete anything by itself; this card names
 * the one item (by its stored id) and only the member's tap on Delete removes it (ai/pendingDelete.ts).
 *
 *  - ask: title, a small line, "Nothing is deleted until you tap Delete.", then Keep and Delete (Remove for an
 *    exercise taken out of a routine). On open it checks the item still exists; if not, it shows "Already deleted".
 *  - after one tap the buttons go and the card shows the result in place (a card answers once). The saved result
 *    line (state deleted/kept/gone) draws nothing: the card above already shows it, and the line is for the coach.
 *
 * Board (owner reviews it at the morning release review): https://claude.ai/artifact/RcbQefYMg4vsmUb11BYqgh
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import {
  actionWord,
  answerDelete,
  answeredResult,
  confirmLine,
  confirmTitle,
  resultLine,
  resultTitle,
  savedState,
  waitLine,
  type DeleteResult,
} from '@/ai/pendingDelete';
import { Icon } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { success, tap, warn } from '@/lib/haptics';
import { color, radius, shadow, space, type } from '@/theme/tokens';

import type { ConfirmDeleteView } from './payload';

const BAD_BG = 'rgba(208, 59, 59, 0.16)';
const GOOD_BG = 'rgba(61, 203, 108, 0.14)';
const GREY_BG = 'rgba(144, 151, 168, 0.14)';
// White on color.critical: 5.3:1 light, 4.8:1 dark, like the red Delete swipe on a set. Not onAccent: that is 4.0:1
// on the dark red and flips with a gym's brand colour (G5 design match, 6 Dec 2026).
const ON_RED = '#FFFFFF';

function Header({ icon, iconColor, iconBg, title, line }: { icon: IconName; iconColor: string; iconBg: string; title: string; line: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: iconBg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={iconColor} />
      </View>
      <View style={{ flex: 1 }}>
        {/* 3 lines: at the largest text 2 lines cut 'Remove "Barbell Bench Press" from "Push Day"?' before the
            routine's name (G5 pictures, run 47559718422). A planted long name is still cut, in quotes. */}
        <Text numberOfLines={3} accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, lineHeight: 22, color: color.ink }}>
          {title}
        </Text>
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, marginTop: 2 }}>{line}</Text>
      </View>
    </View>
  );
}

function ResultHeader({ view, result }: { view: ConfirmDeleteView; result: DeleteResult }) {
  const look: Record<DeleteResult, [IconName, string, string]> = {
    deleted: ['check', color.goodText, GOOD_BG],
    kept: ['check', color.accent, color.accentSoft],
    gone: ['trash', color.inkSecondary, GREY_BG],
  };
  const [icon, iconColor, iconBg] = look[result];
  return <Header icon={icon} iconColor={iconColor} iconBg={iconBg} title={resultTitle(view, result)} line={resultLine(view, result)} />;
}

export function ConfirmDeleteCard({ cardId, view }: { cardId: string; view: ConfirmDeleteView }) {
  const [result, setResult] = useState<DeleteResult | null>(() => answeredResult(cardId));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Once per card when drawn: a card answered before an app restart shows its saved result, and an item deleted since
  // (Routines screen, an older card) is "Already deleted", with no button. Never overrides a tap in progress.
  useEffect(() => {
    if (answeredResult(cardId)) return;
    let live = true;
    savedState(cardId, view)
      .then((s) => {
        // A tap that started meanwhile wins: its own answer is set when it finishes.
        if (live && s) setResult(answeredResult(cardId) ?? s);
      })
      // The card stays as it was drawn (buttons shown); a tap still re-checks the item before any delete.
      .catch((e) => console.warn('[ForgeErr] coach delete card: saved state not read', e));
    return () => {
      live = false;
    };
    // The card's item never changes for one message id; the payload object is rebuilt on each draw (G5 review 2).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  const answer = async (choice: 'delete' | 'keep') => {
    if (busy || result) return;
    tap();
    setBusy(true);
    setFailed(false);
    try {
      const r = await answerDelete(cardId, view, choice);
      if (r === 'deleted') success();
      else if (r === 'gone') warn();
      setResult(r);
    } catch (e) {
      console.warn('[ForgeErr] coach delete card: delete failed', e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const plate = {
    alignSelf: 'stretch' as const,
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: result ? color.border : color.borderStrong,
    padding: space.lg,
    gap: space.md + 2,
    ...shadow.card,
  };

  if (result) {
    return (
      <View style={plate} accessibilityLiveRegion="polite">
        <ResultHeader view={view} result={result} />
      </View>
    );
  }

  const act = actionWord(view);
  return (
    <View style={plate}>
      <Header icon="trash" iconColor={color.criticalText} iconBg={BAD_BG} title={confirmTitle(view)} line={confirmLine(view)} />
      <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 19, color: color.inkSecondary }}>
        {failed ? `That did not work, so nothing was deleted. Tap ${act} to try again.` : waitLine(view)}
      </Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={`Keeps "${view.name}". Nothing is deleted.`}
          testID={`confirm-delete-${view.what}-keep`}
          disabled={busy}
          onPress={() => void answer('keep')}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 48,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: color.borderStrong,
            backgroundColor: color.surfaceRaised,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>Keep</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityHint={`${act}s "${view.name}". You can't undo this.`}
          testID={`confirm-delete-${view.what}-action`}
          disabled={busy}
          onPress={() => void answer('delete')}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 48,
            borderRadius: radius.md,
            backgroundColor: color.critical,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          {busy ? (
            <ActivityIndicator color={ON_RED} />
          ) : (
            <Text style={{ fontFamily: type.bodyBold, fontSize: type.size.body, color: ON_RED }}>{act}</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}
