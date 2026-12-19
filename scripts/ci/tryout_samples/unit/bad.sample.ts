// R-1099 12a task 2.8 (A2.6): a lane-change round runs this; it must read "2 failing", naming both planted cases.
import { expect, test } from 'vitest';

test('planted case one', () => {
  expect(1).toBe(2);
});

test('planted case two', () => {
  expect('a').toBe('b');
});
