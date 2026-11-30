/**
 * R-723 (F301, owner 30 Nov 2026), the phone side: after "Update on watch", the watch pop-up reads the watch again
 * about every 15 seconds (up to 10 minutes, and at once on coming back to the front) and says "Your watch is
 * updated" once every watch is on the phone's version. The re-read never resets a pop-up the member is reading.
 * The watch-line rule's samples are the same as scripts/ci/test_watch_news.py (the watch build's Python twin).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { usesBannedWord } from '@/lib/words';
import {
  REREAD_FOR_MS,
  REREAD_MS,
  WATCH_UPDATE_WORDS,
  qaWatchLink,
  rereadWait,
  rereads,
  stepOnReRead,
  stepWords,
  watchLine,
} from '@/tracker/services/watchUpdateCard';

describe('R-723 "Your watch is updated"', () => {
  it('moves to updated only after "Update on watch" and only on up to date', () => {
    for (const s of ['opened', 'fallback', 'noWatch'] as const) {
      expect(stepOnReRead(s, 'up-to-date')).toBe('updated');
      expect(stepOnReRead(s, 'update-ready')).toBe(s);
      expect(stepOnReRead(s, 'away')).toBe(s);
      expect(stepOnReRead(s, 'unknown')).toBe(s);
    }
    // A member who never tapped "Update on watch": nothing changes (the next open reads "up to date": no pop-up).
    expect(stepOnReRead('offer', 'up-to-date')).toBe('offer');
    expect(stepOnReRead('updated', 'update-ready')).toBe('updated');
  });

  it('re-reads only while waiting for the watch', () => {
    expect(rereads('opened')).toBe(true);
    expect(rereads('fallback')).toBe(true);
    expect(rereads('noWatch')).toBe(true);
    expect(rereads('offer')).toBe(false);
    expect(rereads('updated')).toBe(false);
  });

  it('every 15 seconds for up to 10 minutes from the tap or the return to the front', () => {
    expect(REREAD_MS).toBe(15_000);
    expect(REREAD_FOR_MS).toBe(10 * 60_000);
    expect(rereadWait(0, 0)).toBe(REREAD_MS);
    expect(rereadWait(0, REREAD_FOR_MS - REREAD_MS)).toBe(REREAD_MS);
    expect(rereadWait(0, REREAD_FOR_MS - REREAD_MS + 1)).toBeNull();
  });

  it('says it plainly, with one "Got it" and no "Try again"', () => {
    const w = stepWords('updated');
    expect(w.title).toBe('Your watch is updated');
    expect(w.body).toBe(WATCH_UPDATE_WORDS.updated);
    expect(w.again).toBe('');
    expect(usesBannedWord(`${w.title} ${w.body}`)).toBe(false);
    // G5 fresh reader: "newest" read as false while the phone itself had an update waiting. The step shows only
    // when the watch has the phone's version, so the line says exactly that, never "newest" or "latest".
    expect(w.body).toBe('MettleUp on your watch now matches your phone.');
    expect(w.body).not.toMatch(/newest|latest/i);
  });

  it('the pop-up re-reads on its own timer and never resets the step it shows', () => {
    const src = readFileSync(resolve(__dirname, '../../src/components/WatchUpdatePrompt.tsx'), 'utf8');
    const reread = src.slice(src.indexOf('const rereadOnce'), src.indexOf('const rereadOnce') + 2500);
    expect(reread).toContain('stepOnReRead');
    expect(reread).toContain('rereadWait');
    expect(reread).not.toContain("setStep('offer')");
    expect(reread).not.toContain('retry.current');
    expect(reread).toContain("AppState.addEventListener('change'");
    // Review: each "Update on watch" / "Try again" tap starts the 10 minutes again.
    expect(src).toContain('[waiting, qa, phoneVersion, taps]');
    expect(src).toContain('setTaps((n) => n + 1)');
    // "Try again" only when the step has one.
    expect(src).toMatch(/after\.again \?/);
  });

  it('QA builds: "watch=updated" makes the watch current without a new check (UAT of this pop-up)', () => {
    expect(qaWatchLink('mettleup://qa-update?watch=updated')).toEqual({ watch: 'updated', tap: null });
    const src = readFileSync(resolve(__dirname, '../../src/components/WatchUpdatePrompt.tsx'), 'utf8');
    expect(src).toContain("l.watch === 'updated') await qaWriteWatchStandIn('same')");
    expect(src).toContain("l.watch && l.watch !== 'updated') await check()");
  });
});

describe('R-723 the watch-line rule (same samples as the Python twin)', () => {
  it('picks the watch lines', () => {
    expect(watchLine('Watch: bigger buttons.')).toBe('Bigger buttons.');
    expect(watchLine('Your watch keeps it.')).toBe('Your watch keeps it.');
    expect(watchLine('On your watch, turn the dial.')).toBe('On your watch, turn the dial.');
    expect(watchLine('A phone-only line.')).toBeNull();
    expect(watchLine('Have a Wear OS watch? Start a workout.')).toBeNull();
  });
});
