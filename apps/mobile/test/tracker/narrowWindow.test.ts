/**
 * F438 part B, task 1.5: the Finish sheet's main button with the save choice in a narrow window.
 */
import { describe, expect, it } from 'vitest';

import { buttonLabel } from '@/tracker/lib/narrowWindow';

describe('F438 part B: "Save as routine and finish" in a narrow window', () => {
  it('narrow screen: a 300 dp bar at text size 1.3 gives "Save routine and finish"', () => {
    expect(buttonLabel('Save as routine and finish', 300, 1.3)).toBe('Save routine and finish');
  });
  it('a wide bar keeps the long words', () => {
    expect(buttonLabel('Save as routine and finish', 400, 1)).toBe('Save as routine and finish');
  });
  it('an unmeasured bar keeps the long words', () => {
    expect(buttonLabel('Save as routine and finish', 0, 1.3)).toBe('Save as routine and finish');
  });
});
