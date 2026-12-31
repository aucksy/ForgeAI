/**
 * R-1353: a quick second tap on a pop-up never reaches the page behind it.
 *
 * A pop-up is an Android window of its own. It is gone the moment it closes, and only its picture slides out, so the
 * second of two quick taps landed on the page behind: "My routines" tapped twice also opened the workout under it.
 * This view stands around all pages. While a pop-up is on its way out (0.3 seconds, sheetClock.ts) it takes the tap for
 * itself. A swipe that starts in that moment stops here too. An on/off switch flips by itself, so ToggleRow asks the clock.
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { sheetWaitNow } from './sheetClock';

export function TapShield({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1 }} onStartShouldSetResponderCapture={() => sheetWaitNow() > 0}>
      {children}
    </View>
  );
}
