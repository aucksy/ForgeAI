/**
 * R-957 (owner, 10 Dec 2026, item 96: "it's applied everywhere then, right? Wherever it is used."): the small
 * heading "TOTAL OF ALL SETS" above any number that is an exercise's sets added up: the workout card's box (while a
 * set is open and after the last one), the "990 kg to beat" line on See exercises, and the finish screen's list of
 * exercises (+40 kg). R-951 drew it on the live box only. The quiet style of the SET / PREVIOUS column heads; one
 * line that shrinks a little at the largest text instead of wrapping. Hidden from screen readers: each place's
 * spoken label opens with the same words (BOX_TITLE). In the finish lists each row speaks on its own ("Bench: up
 * 40 kg"), so there it is `spoken`: a screen reader reads it as a heading, in plain case.
 */
import { Text } from 'react-native';

import { color, type } from '@/theme/tokens';

import { BOX_TITLE } from '../lib/kgTarget';

export function TotalHead({ marginTop = 0, spoken = false }: { marginTop?: number; spoken?: boolean }) {
  return (
    <Text
      accessibilityElementsHidden={!spoken}
      importantForAccessibility={spoken ? 'yes' : 'no'}
      accessibilityRole={spoken ? 'header' : undefined}
      accessibilityLabel={spoken ? BOX_TITLE : undefined}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      // Read when drawn: gym branding repaints the tokens.
      style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: color.inkMuted, letterSpacing: 0.4, marginTop }}
    >
      {BOX_TITLE.toUpperCase()}
    </Text>
  );
}
