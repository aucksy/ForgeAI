/**
 * R-782 G6 (picture tour-20d, Device QA run 46892192339): on the "Connect your gym" screen, typing a gym code opened
 * the keyboard over "Find this gym" - Android only lifts the box itself into view. The page now scrolls to its end
 * when the keyboard shrinks it while the code box is open. These fail on the old screen (no helper, no own scroll view).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { codeBoxScrollToEnd } from '@/onboarding/connectGym';

const screen = readFileSync(join(__dirname, '../../src/app/connect-gym.tsx'), 'utf8');

describe('R-782 code box stays above the keyboard', () => {
  it('scrolls to the end when the keyboard shrinks the page while a code is typed', () => {
    expect(codeBoxScrollToEnd({ typing: true, prevHeight: 780, nextHeight: 470 })).toBe(true);
  });

  it('does not move the page when no code box is open, on the first layout, or when the keyboard closes', () => {
    expect(codeBoxScrollToEnd({ typing: false, prevHeight: 780, nextHeight: 470 })).toBe(false);
    expect(codeBoxScrollToEnd({ typing: true, prevHeight: 0, nextHeight: 470 })).toBe(false);
    expect(codeBoxScrollToEnd({ typing: true, prevHeight: 470, nextHeight: 780 })).toBe(false);
    expect(codeBoxScrollToEnd({ typing: true, prevHeight: 780, nextHeight: 780 })).toBe(false);
  });

  it('the screen owns its scroll view and scrolls it to the end on that signal', () => {
    expect(screen).toMatch(/<Screen scroll=\{false\}/);
    expect(screen).toMatch(/<ScrollView[\s\S]*?ref=\{page\}[\s\S]*?onLayout=/);
    expect(screen).toMatch(/codeBoxScrollToEnd\(\{ typing/);
    expect(screen).toMatch(/page\.current\?\.scrollToEnd\(/);
    expect(screen).toMatch(/keyboardShouldPersistTaps="handled"/);
  });
});
