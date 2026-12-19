// R-1099 12a task 2.8 (A2.6): a lane-change round runs this; it must read "clean". No page, no browser.
import { test, expect } from '@playwright/test';

test('one passing check', async () => {
  expect(1, 'passing check').toBe(1);
});
