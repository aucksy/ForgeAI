/** F153 Gym feed: report a post or a person. A tap on a reason sends it; then the thanks and "Block <name> too". */
import { useEffect, useState } from 'react';
import { Text } from 'react-native';

import { GhostButton, PrimaryButton, Sheet, SheetRow } from '@/components/ui';
import { color, type } from '@/theme/tokens';

import { blockToo, FEED_WORDS } from './feedWords';

export type FeedReportReason = 'rude' | 'photo' | 'pretends' | 'other';
const REASONS: readonly FeedReportReason[] = ['rude', 'photo', 'pretends', 'other'];

export interface FeedReportSheetProps {
  /** What is reported; null = closed. */
  about: 'post' | 'person' | null;
  name: string;
  onSend: (reason: FeedReportReason) => void;
  onBlock: () => void;
  onClose: () => void;
}

export function FeedReportSheet({ about, name, onSend, onBlock, onClose }: FeedReportSheetProps) {
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (about) setSent(false);
  }, [about]);
  const w = FEED_WORDS.report;
  return (
    <Sheet visible={about != null} title={about === 'person' ? w.personTitle : w.postTitle} onClose={onClose}>
      {sent ? (
        <>
          <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary }}>
            {w.thanks}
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
              setSent(true);
              onSend(r);
            }}
            testID={`feed-report-${r}`}
          />
        ))
      )}
    </Sheet>
  );
}
