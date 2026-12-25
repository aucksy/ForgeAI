/**
 * Test stand-in for `expo-constants` (aliased in vitest.config.ts): the real package needs a phone and stops a test file
 * while it loads. The app reads only the build settings, and a test that needs its own puts them there with vi.mock.
 */
export default { expoConfig: { version: '0.0.0', extra: {} } };
