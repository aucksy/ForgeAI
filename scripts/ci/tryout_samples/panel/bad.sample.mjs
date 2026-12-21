// R-1099 12a task 2.8 (A2.6): written in the NORMAL form; the lane's own rewrite (tryout_soft_specs.py, task 2.5)
// must make both checks soft, so one test reads "2 failing" naming both planted checks.
import { test, expect } from '@playwright/test';

test('two planted checks', async () => {
  expect(1, 'planted check one').toBe(2);
  await expect.poll(() => 1, { message: 'planted check two', timeout: 1000 }).toBe(2);
});
