/**
 * R-1199: "Meena opened WhatsApp with “Plan ending” (today, 10:40 am)" beside a member; nothing when nobody did in the last 3 days.
 * The page or the box around it does the reading (useMessageMarks), never this row.
 */
import type { CSSProperties } from 'react';

import { markLine } from '../logic/messageMarks';
import { useMessageMark } from '../shop/messageMarks';
import { color, font } from './kit';

export function MessagedMark({ memberId, style }: { memberId: string; style?: CSSProperties }) {
  const line = markLine(useMessageMark(memberId), Date.now());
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
