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
  fileEraseSteps,
  isPrivateCacheEntry,
  runEraseSteps,
} from '@/onboarding/eraseDevice';
import { CLIP_TIMES_FILE } from '@/onboarding/eraseList';
import { OPENED_FILE } from '@/tracker/clips/clipCache';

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

describe('R-632: every file left behind is found (R-680: logged, never shown)', () => {
  it('a progress photo or the profile photo that could not be deleted (before: "erased" while it stayed)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await runEraseSteps(fileEraseSteps(fakeFiles('profile-photo/')))).toContain('progress-photos');
    expect(await runEraseSteps(fileEraseSteps(fakeFiles('progress-photos/')))).toContain('progress-photos');
    warn.mockRestore();
  });

  it('which clips she opened goes, on Android (documents) and on the iPhone (caches); the clips stay (R-1295)', async () => {
    const files = fakeFiles('nothing-fails');
    const removed: string[] = [];
    const phone = { ...files, deleteAsync: async (uri: string) => void removed.push(uri) };
    expect(await runEraseSteps(fileEraseSteps(phone))).toEqual([]);
    expect(removed.filter((p) => p.includes('exercise-clips'))).toEqual(['docs/exercise-clips/_opened.json', 'cache/exercise-clips/_opened.json']);
    expect(CLIP_TIMES_FILE).toBe(`exercise-clips/${OPENED_FILE}`);
    expect(isPrivateCacheEntry('exercise-clips')).toBe(false);
  });

  it('a shared or imported file that could not be deleted (before: the cache step swallowed it)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await runEraseSteps(fileEraseSteps(fakeFiles('cache/share', ['share'])))).toContain('cache');
    warn.mockRestore();
  });

  // R-1139: a crash report that waits (also the copy of a save that was cut off), and the phone part's own three files, are gone after an erase.
  it('the waiting crash reports are removed, and files of the app itself stay', async () => {
    const crash = ['mettleup-crash.json', 'mettleup-crash.json.new', 'mettleup-crash-java.txt', 'mettleup-crash-iphone.txt', 'mettleup-crash-reading.txt'];
    for (const name of crash) expect(isPrivateCacheEntry(name), name).toBe(true);
    const phone = fakeFiles('nothing-fails', [...crash, 'beep.wav']);
    const removed: string[] = [];
    const steps = fileEraseSteps({ ...phone, deleteAsync: async (uri: string) => void removed.push(uri) });
    expect(await runEraseSteps(steps.filter((s) => s.name === 'cache'))).toEqual([]);
    expect(removed).toEqual(crash.map((name) => `cache/${name}`));
  });

  it('the Google Drive upload copies are the member\'s own files', () => {
    expect(isPrivateCacheEntry('drive-upload')).toBe(true);
    expect(isPrivateCacheEntry('drive-upload/')).toBe(true);
  });
});
