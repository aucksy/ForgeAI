/**
 * Test stand-in for `expo-sharing` (aliased in vitest.config.ts): the real package needs a phone and stops a test file
 * while it loads. Here the phone cannot share; a test that needs a share sheet puts its own there with vi.mock.
 */
export const isAvailableAsync = async (): Promise<boolean> => false;
export const shareAsync = async (): Promise<void> => undefined;
