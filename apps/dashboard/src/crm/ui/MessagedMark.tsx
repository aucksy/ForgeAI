/**
 * R-1199: "Meena opened WhatsApp with “Plan ending” (today, 10:40 am)" beside a member; nothing when nobody did in the last 3 days.
 * F687: also "Meena told them in the app: …", when that is the newer of the two.
 * The page or the box around it does the reading (useMessageMarks), never this row.
 */
import type { CSSProperties } from 'react';

import { newerLine } from '../logic/appNotice';
import { useMessageMark, useNoticeMark } from '../shop/messageMarks';
import { color, font } from './kit';

export function MessagedMark({ memberId, style }: { memberId: string; style?: CSSProperties }) {
  const line = newerLine(useMessageMark(memberId), useNoticeMark(memberId), Date.now());
  if (!line) return null;
  return (
    <span
      data-testid="messaged-mark"
      style={{ display: 'block', marginTop: 2, fontFamily: font.body, fontSize: 12, fontWeight: 400, color: color.inkMuted, overflowWrap: 'anywhere', ...style }}
    >
      {line}
    </span>
  );
}
