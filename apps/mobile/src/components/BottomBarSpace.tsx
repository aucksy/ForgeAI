/**
 * R-917 fresh eyes (6 Dec 2026, phone run 47626599069 picture inv-04): "Switch to <gym>" sat under Android's bottom
 * bar. The shared page shell (components/ui/Screen, a frozen file) pads the bottom of its scroll by a fixed space
 * only, never the system bar's height, so on an edge-to-edge phone (gesture bar or the 3-button bar) the last button
 * of a long page could never scroll fully clear of it. Put this as the LAST child of a scrolling Screen: it adds the
 * bar's height, so the last button always ends above the bar. Draws nothing where the phone has no bottom bar.
 */
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export function BottomBarSpace() {
  const insets = useSafeAreaInsets();
  if (insets.bottom <= 0) return null;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: insets.bottom }} />;
}
