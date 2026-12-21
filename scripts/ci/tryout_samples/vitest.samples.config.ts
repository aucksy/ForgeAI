// R-1099 12a task 2.8: the code-lane samples only (`npx vitest run --root ../../scripts/ci/tryout_samples --config
// ../../scripts/ci/tryout_samples/vitest.samples.config.ts` from apps/mobile).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['**/*.sample.ts'] },
});
