/** R-1156: tells the pages of a navigator whether they are in front (useTypingRoom.ts). The tabs and the Stack draw it round each screen. */
import { useIsFocused } from 'expo-router';
import type { ReactElement } from 'react';

import { PageInFront } from './useTypingRoom';

export function PageFront({ children }: { children: ReactElement }) {
  return <PageInFront.Provider value={useIsFocused()}>{children}</PageInFront.Provider>;
}
