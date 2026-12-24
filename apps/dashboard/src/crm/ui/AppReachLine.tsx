/** R-1202: "12 members have joined your gym in the MettleUp app. They can see this." (words: logic/appReachWords.ts). */
import type { CSSProperties } from 'react';

import { appReachWords } from '../logic/appReachWords';
import { useAppMembers } from '../shop/AppMembers';
import { color, font } from './kit';

export function AppReachLine({ get = false, margin = '4px 0 0' }: { get?: boolean; margin?: CSSProperties['margin'] }) {
  const { members } = useAppMembers();
  const words = appReachWords(members === null ? null : members.length, get);
  if (words === null) return null;
  return (
    <p data-testid="app-reach" style={{ margin, fontFamily: font.body, fontSize: 13, lineHeight: 1.5, color: color.inkSecondary }}>
      {words}
    </p>
  );
}
