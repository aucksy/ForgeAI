// R-1099 12a task 2.8: the code-lane samples only (`npx vitest run --root ../../scripts/ci/tryout_samples --config
// "$GITHUB_WORKSPACE/scripts/ci/tryout_samples/vitest.samples.config.ts"` from apps/mobile; vitest reads --config from --root).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['**/*.sample.ts'] },
});
