/**
 * R-862 (owner, 3 Dec 2026: "A"): two Apple review fixes for the first iPhone release, on both phones.
 *  1. Gym mates never see each other's bio (no report or block yet, App Store rule 1.2): the phone stops
 *     sending it, the mate page never reads one, and the switch's caption no longer promises it.
 *  2. Both help boxes say who writes the quick answer (App Store rule 5.1.2(i)).
 * Written from docs/designs/R-862.md section 4 and 9, before the build.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { FEEDBACK_WORDS as FEEDBACK_WORDS_TYPED } from '@/lib/feedback';
import { MATE_WORDS, mateProfileFrom, mateShareFrom } from '@/shop/mateProfile';

// G3 (tests first): open checks run as it.fails until the build turns them plain.
const FEEDBACK_WORDS = FEEDBACK_WORDS_TYPED as unknown as Record<string, string>;
const TODAY = '2026-12-03';
const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('R-862 gym mates never see a bio', () => {
  it.fails('the phone never sends its bio', () => {
    expect(mateShareFrom('Leg day lover', [], [], new Map(), TODAY).bio).toBeNull();
  });

  it.fails('the mate page never shows a bio, even when an older phone or the server still has one', () => {
    const p = mateProfileFrom([{ ok: true, name: 'Asha R.', bio: 'Leg day lover', workouts: [] }]);
    expect(p).not.toBeNull();
    expect(p && 'bio' in p ? p.bio : null).toBeNull();
  });

  it.fails('the share caption no longer promises the bio, and says it stays private', () => {
    expect(MATE_WORDS.shareCaption).not.toMatch(/see your bio/i);
    expect(MATE_WORDS.shareCaption).toMatch(/Never your bio/);
  });
});

describe('R-862 the help box says who writes the quick answer', () => {
  it.fails('names Claude and Anthropic, and what Claude reads', () => {
    expect(FEEDBACK_WORDS.aiPrivacy).toMatch(/Claude/);
    expect(FEEDBACK_WORDS.aiPrivacy).toMatch(/Anthropic/);
    expect(FEEDBACK_WORDS.aiPrivacy).toMatch(/your message/);
    expect(FEEDBACK_WORDS.aiPrivacy).not.toMatch(/deleted|never stored|never kept/i);
  });

  it.fails('the message box both help screens use draws the line', () => {
    expect(src('src/components/feedback/FeedbackComposer.tsx')).toMatch(/FEEDBACK_WORDS\.aiPrivacy/);
    expect(src('src/app/settings/feedback.tsx')).toMatch(/FeedbackComposer/);
    expect(src('src/components/feedback/FeedbackButton.tsx')).toMatch(/FeedbackComposer/);
  });
});
