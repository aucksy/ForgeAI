/** R-1202: "12 members have joined your gym in the MettleUp app. They can see this." (words: logic/appReachWords.ts). */
import type { CSSProperties } from 'react';

import { appReachWords } from '../logic/appReachWords';
import { useAppMembers } from '../shop/AppMembers';
import { color, font } from './kit';

/** `saved` false: what stands on the page is not saved, so members do not see it yet. `plans`: the count only (Diet plans, Workout plans). */
export function AppReachLine({ get = false, saved = true, plans = false, margin = '4px 0 0' }: { get?: boolean; saved?: boolean; plans?: boolean; margin?: CSSProperties['margin'] }) {
  const { members } = useAppMembers();
  const words = appReachWords(members === null ? null : members.length, get, saved, plans);
  if (words === null) return null;
  return (
    <p data-testid="app-reach" style={{ margin, fontFamily: font.body, fontSize: 13, lineHeight: 1.5, color: color.inkSecondary }}>
      {words}
    </p>
  );
}
