// R-1099 12a task 2.8 (A2.6): a lane-change round runs this; it must read "clean". Outside every CI glob.
import { expect, test } from 'vitest';

test('one passing case', () => {
  expect(1 + 1).toBe(2);
});
