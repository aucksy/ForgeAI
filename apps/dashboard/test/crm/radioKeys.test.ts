/** R-1397: the arrow keys move in a row of buttons that acts as one choice. */
import { describe, expect, it } from 'vitest';

import { radioStep } from '../../src/crm/ui/radioKeys';

describe('R-1397: radioStep', () => {
  it('goes to the next and the previous choice, and round at the ends', () => {
    expect([radioStep('ArrowRight', 0, 3), radioStep('ArrowDown', 2, 3), radioStep('ArrowLeft', 0, 3), radioStep('ArrowUp', 2, 3)]).toEqual([1, 0, 2, 1]);
  });
  it('leaves every other key, a single choice, and a key that was pressed elsewhere', () => {
    expect([radioStep('Enter', 0, 3), radioStep('Tab', 0, 3), radioStep('a', 0, 3), radioStep('toString', 0, 3), radioStep('ArrowRight', 0, 1), radioStep('ArrowRight', -1, 3)]).toEqual([null, null, null, null, null, null]);
  });
});
