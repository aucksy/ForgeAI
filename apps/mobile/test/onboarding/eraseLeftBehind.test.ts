/**
 * Silent-failure audit H1 (14 Oct 2026): Erase all data says what it could not clear.
 *  - every failed step is logged and its name returned (it reached nobody before);
 *  - the AI-keys step fails when a key stays (it used allSettled, so it never failed);
 *  - the message names what is still on the phone, in plain words.
 */
import { describe, expect, it, vi } from 'vitest';

const keys = vi.hoisted(() => ({ groqFails: true }));
vi.mock('@/lib/keys', () => ({
  setOpenAiKey: async () => undefined,
  setAnthropicKey: async () => undefined,
  setGroqKey: async () => {
    if (keys.groqFails) throw new Error('keystore locked');
  },
}));

import {
  eraseDeviceData,
  eraseLeftBehindText,
  eraseStepWords,
  fileEraseSteps,
  isPrivateCacheEntry,
  runEraseSteps,
} from '@/onboarding/eraseDevice';

describe('runEraseSteps', () => {
  it('logs each failed step with the ForgeErr tag, and nothing when all pass', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await runEraseSteps([{ name: 'ok', run: async () => undefined }])).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
    const failed = await runEraseSteps([
      { name: 'ai-keys', run: async () => Promise.reject(new Error('x')) },
      { name: 'ok', run: async () => undefined },
    ]);
    expect(failed).toEqual(['ai-keys']);
    expect(String(warn.mock.calls[0][0])).toMatch(/^\[ForgeErr\] erase step "ai-keys" failed/);
    warn.mockRestore();
  });
});

describe('the AI-keys step', () => {
  it('fails when one key stays behind (before: allSettled hid it)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    keys.groqFails = true;
    expect(await eraseDeviceData()).toContain('ai-keys');
    keys.groqFails = false;
    expect(await eraseDeviceData()).not.toContain('ai-keys');
    warn.mockRestore();
  });
});

/** R-632: folders and files on a stand-in phone; any path containing `fails` cannot be deleted. */
function fakeFiles(fails: string, cacheFiles: string[] = []) {
  return {
    documentDirectory: 'docs/',
    cacheDirectory: 'cache/',
    deleteAsync: async (uri: string) => {
      if (uri.includes(fails)) throw new Error('file is busy');
    },
    readDirectoryAsync: async (uri: string) => (uri === 'cache/' ? cacheFiles : []),
  };
}

describe('R-632: every file left behind is named', () => {
  it('a progress photo or the profile photo that could not be deleted (before: "erased" while it stayed)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await runEraseSteps(fileEraseSteps(fakeFiles('profile-photo/')))).toContain('progress-photos');
    expect(await runEraseSteps(fileEraseSteps(fakeFiles('progress-photos/')))).toContain('progress-photos');
    warn.mockRestore();
  });

  it('a shared or imported file that could not be deleted (before: the cache step swallowed it)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await runEraseSteps(fileEraseSteps(fakeFiles('cache/share', ['share'])))).toContain('cache');
    warn.mockRestore();
  });

  it('the Google Drive upload copies are the member\'s own files', () => {
    expect(isPrivateCacheEntry('drive-upload')).toBe(true);
    expect(isPrivateCacheEntry('drive-upload/')).toBe(true);
  });

  it('the new parts have plain words, never a raw step name', () => {
    expect(eraseStepWords('progress-photos')).toBe('progress and profile photos');
    expect(eraseStepWords('saved-keys')).toBe('other saved settings');
  });
});

describe('eraseLeftBehindText', () => {
  it('names one thing left behind', () => {
    expect(eraseLeftBehindText(['ai-keys'])).toBe('Everything else was erased, but not your AI keys. Tap Try again below.');
  });
  it('a photo that stayed is called the app\'s own copy, not the phone\'s Gallery (R-632 item 10)', () => {
    expect(eraseLeftBehindText(['progress-photos'])).toBe(
      "Everything else was erased, but not your progress and profile photos (the app's own copies, not your phone's Gallery). Tap Try again below.",
    );
    expect(eraseLeftBehindText(['ai-keys', 'exercise-media'])).toBe(
      "Everything else was erased, but not your AI keys and exercise photos and videos (the app's own copies, not your phone's Gallery). Tap Try again below.",
    );
  });
  it('names several, joined in plain English', () => {
    expect(eraseLeftBehindText(['ai-keys', 'drive-link', 'gym-link'])).toBe(
      'Everything else was erased, but not your AI keys, Google Drive link and gym sign-in. Tap Try again below.',
    );
  });
  it('an unknown step keeps its own name', () => {
    expect(eraseStepWords('something-new')).toBe('something-new');
  });
});
