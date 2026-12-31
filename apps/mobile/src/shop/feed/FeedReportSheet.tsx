/** F153 Gym feed: report a post or a person. A tap on a reason sends it; then the thanks and "Block <name> too". */
import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';

import { GhostButton, PrimaryButton, Sheet, SheetRow } from '@/components/ui';
import { color, type } from '@/theme/tokens';

import type { FeedReportAnswer, FeedReportReason } from './feedTypes';
import { blockToo, FEED_WORDS } from './feedWords';
const REASONS: readonly FeedReportReason[] = ['rude', 'photo', 'pretend', 'other'];

export interface FeedReportSheetProps {
  /** What is reported; null = closed. */
  about: 'post' | 'person' | null;
  name: string;
  /** `already`: the server had a report of this member before. */
  onSend: (reason: FeedReportReason) => void | Promise<FeedReportAnswer | null>;
  onBlock: () => void;
  onClose: () => void;
}

export function FeedReportSheet({ about, name, onSend, onBlock, onClose }: FeedReportSheetProps) {
  const [sent, setSent] = useState<false | 'thanks' | 'already'>(false);
  /** A late answer belongs to the sheet that asked. */
  const turn = useRef(0);
  useEffect(() => {
    turn.current += 1;
    if (about) setSent(false);
  }, [about]);
  const w = FEED_WORDS.report;
  return (
    <Sheet visible={about != null} title={sent ? w.sentTitle : about === 'person' ? w.personTitle : w.postTitle} onClose={onClose}>
      {sent ? (
        <>
          <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary }}>
            {sent === 'already' ? w.already : w.thanks}
          </Text>
          <PrimaryButton label={w.done} onPress={onClose} testID="feed-report-done" />
          <GhostButton label={blockToo(name)} onPress={onBlock} testID="feed-report-block" />
        </>
      ) : (
        REASONS.map((r) => (
          <SheetRow
            key={r}
            label={w[r]}
            onPress={() => {
              setSent('thanks');
              const mine = turn.current;
              void Promise.resolve(onSend(r)).then((a) => {
                if (a === 'already' && turn.current === mine) setSent('already');
              });
            }}
            testID={`feed-report-${r}`}
          />
        ))
      )}
    </Sheet>
  );
}
