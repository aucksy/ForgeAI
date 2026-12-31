import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * O1 test lane — pure-TypeScript unit tests (no React Native render, no native,
 * no emulator). Runs under Node via esbuild. Tests import the app's PURE logic
 * from `src/**` and assert on it; they never edit frozen source.
 *
 * Native packages (expo-sqlite / expo-secure-store / async-storage) are aliased
 * to a stub so a service that transitively imports them can still be loaded to
 * reach its pure exports. See test/stubs/native.ts.
 */
const nativeStub = resolve(__dirname, 'test/stubs/native.ts');
// expo-sqlite has its own stub: it still throws by default, but a real-SQL test can plug an
// in-memory SQLite (sql.js) into it — see test/helpers/realDb.ts. expo-crypto's only use
// (randomUUID) is served by Node's own, so code that creates rows can run for real.
const sqliteStub = resolve(__dirname, 'test/stubs/expo-sqlite.ts');
const cryptoStub = resolve(__dirname, 'test/stubs/expo-crypto.ts');
// expo-constants stops a test file while it loads; the app reads only the build settings (version, extra).
const constantsStub = resolve(__dirname, 'test/stubs/expo-constants.ts');
// expo-sharing does the same (R-1277): 31 test files had each their own stand-in for it.
const sharingStub = resolve(__dirname, 'test/stubs/expo-sharing.ts');

export default defineConfig({
  define: {
    // Some modules reference the RN `__DEV__` global at load time.
    __DEV__: 'true',
  },
  resolve: {
    alias: [
      { find: /^@\/(.*)$/, replacement: resolve(__dirname, 'src/$1') },
      // Light mode: the light/dark choice's synchronous store (device-only; reads fall back to "Same as phone").
      { find: 'expo-sqlite/kv-store', replacement: nativeStub },
      { find: 'expo-sqlite', replacement: sqliteStub },
      { find: 'expo-secure-store', replacement: nativeStub },
      { find: 'expo-crypto', replacement: cryptoStub },
      { find: 'expo-constants', replacement: constantsStub },
      { find: 'expo-sharing', replacement: sharingStub },
      { find: '@react-native-async-storage/async-storage', replacement: nativeStub },
      // Phase 1 workout screen: notifications, sounds and their audio files are
      // device-only; the pure rest/record/routine rules never reach them.
      { find: 'expo-notifications', replacement: nativeStub },
      { find: 'expo-audio', replacement: nativeStub },
      // Gym notices that pop up: the background job (device-only).
      { find: 'expo-background-task', replacement: nativeStub },
      { find: 'expo-task-manager', replacement: nativeStub },
      { find: 'expo-haptics', replacement: nativeStub },
      { find: /^.*\.wav$/, replacement: nativeStub },
      // Phase 2: the member's own exercise photo/video (device-only picker and files).
      { find: 'expo-file-system/legacy', replacement: nativeStub },
      // R-123: the backup file's reads and writes (src/backup/backupIo.ts); tests use an in-memory stand-in.
      { find: /^expo-file-system$/, replacement: nativeStub },
      { find: 'expo-image-picker', replacement: nativeStub },
      // R-1208: check-in by location asks the phone where it is (device-only).
      { find: 'expo-location', replacement: nativeStub },
      // Audit Phase 5: photo backup copies are shrunk on the phone only.
      { find: 'expo-image-manipulator', replacement: nativeStub },
      // Phase 3: progress photos clear the image library's caches on erase.
      { find: /^expo-image$/, replacement: nativeStub },
      // react-native ships Flow syntax that the bundler can't parse; it is pulled
      // in transitively (e.g. via expo-crypto) but never exercised by pure logic.
      { find: /^react-native$/, replacement: nativeStub },
      // R-870: the server function plus-check runs for real in r870-server.test.ts, with a made-up database client.
      { find: 'jsr:@supabase/supabase-js@2', replacement: resolve(__dirname, 'test/helpers/plusCheckWorld.ts') },
    ],
  },
  test: {
    environment: 'node',
    // Real-SQLite (sql.js) tests take a few seconds each when the whole suite runs in parallel
    // on a slow machine; 5 s timed some out at random. A real hang still fails, after 30 s.
    testTimeout: 30000,
    include: ['test/**/*.test.ts'],
    // Bundled pictures (Phase 2 exercise demos) load as opaque numbers, as under Metro.
    setupFiles: ['test/setup/assets.ts'],
    // Deterministic clock/timezone is asserted explicitly per test; keep the
    // runner itself free of global date mutation.
  },
});
