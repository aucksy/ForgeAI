/**
 * ios-store-review: the code box of the app-review number (MettleUp's own business number), in place of the WhatsApp message.
 * Only a reviewer sees it: signed in, and joining the demo gym or in Find my gym (findGym.waitingMode). The right code
 * verifies the number on the server; the page's 3-second question then brings the proof, as after a message.
 * The box keeps its own line: that question clears the page's line every 3 seconds. Shared code: Android and iPhone alike.
 */
import { useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';

import { WithPadDone } from '@/components/NumberPadDone';
import { PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { REVIEW_WORDS, reviewAnswerShows, reviewPollEnds, type CheckStart } from '@/shop/findGym';
import { sendReviewCode } from '@/shop/findGymApi';
import { color, radius, space, type } from '@/theme/tokens';

import { WA_CHECK_WORDS } from '../waCheckPhase';

export function ReviewCodeBox({ start, error, noAnswer }: { start: CheckStart; error: string | null; noAnswer: boolean }) {
  const [code, setCode] = useState('');
  const [look, setLook] = useState<'box' | 'sent' | 'ended'>('box');
  const [line, setLine] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  /** A tap at work; a ref, so a second tap in the same frame sends nothing. */
  const working = useRef(false);

  const verify = async (): Promise<void> => {
    if (working.current) return;
    if (code.length !== 6) return setLine(REVIEW_WORDS.wrong);
    working.current = true;
    setSending(true);
    setLine(null);
    try {
      const next = reviewAnswerShows(await sendReviewCode(start.id, code));
      setLook(next.look);
      setLine(next.line);
    } finally {
      working.current = false;
      setSending(false);
    }
  };

  const text = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.ink } as const;
  // The check is over: no box, and no line that asks for a code.
  const over = reviewPollEnds(error) ?? (look === 'ended' ? line : null);
  if (over !== null) {
    return (
      <Text accessibilityLiveRegion="polite" style={text}>
        {over}
      </Text>
    );
  }
  if (look === 'sent') {
    return (
      <View testID="review-code-sent" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <ActivityIndicator color={color.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ ...text, fontFamily: type.bodySemi, fontSize: type.size.body }}>{WA_CHECK_WORDS.checkingTitle}</Text>
          {noAnswer ? <Text style={{ ...text, color: color.inkSecondary }}>{WA_CHECK_WORDS.offlineBody}</Text> : null}
        </View>
      </View>
    );
  }
  return (
    <>
      <Text style={text}>{REVIEW_WORDS.intro}</Text>
      <Text style={{ ...text, fontFamily: type.bodySemi }}>{REVIEW_WORDS.codeLabel}</Text>
      <WithPadDone screen="review-code" testID="pad-done-done-bar-review-code">
        {(barId) => (
          <TextInput
            value={code}
            editable={!sending}
            onChangeText={(t) => {
              setCode(t.replace(/\D/g, '').slice(0, 6));
              setLine(null);
            }}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            inputAccessoryViewID={barId}
            accessibilityLabel={REVIEW_WORDS.codeLabel}
            testID="review-code-input"
            style={{
              backgroundColor: color.surfaceSunken,
              borderWidth: 1,
              borderColor: color.border,
              borderRadius: radius.md,
              paddingHorizontal: space.md,
              paddingVertical: space.sm,
              minHeight: 48,
              color: color.ink,
              fontFamily: type.bodyMedium,
              fontSize: type.size.body,
            }}
          />
        )}
      </WithPadDone>
      <InlineError message={line ?? error} />
      <PrimaryButton label={REVIEW_WORDS.verify} loading={sending} onPress={() => void verify()} testID="review-code-verify" />
    </>
  );
}
