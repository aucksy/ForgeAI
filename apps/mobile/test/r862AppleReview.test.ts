/**
 * R-862 (owner, 3 Dec 2026: "A"): two Apple review fixes for the first iPhone release, on both phones.
 *  1. Gym mates never see each other's bio: the page and its sender are gone (F153); the feed has its own rules and tests.
 *  2. Both help boxes say who writes the quick answer (App Store rule 5.1.2(i)).
 * Written from docs/designs/R-862.md section 4 and 9, before the build.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { FEEDBACK_WORDS } from '@/lib/feedback';
import { hasMateStandIn } from '@/shop/feed/feedQaSample';

const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('the made-up gym of the test pictures', () => {
  it('opens only in a build for the phone tests', () => {
    expect(hasMateStandIn({ qaStandIns: ['mateSample'] })).toBe(true);
    expect(hasMateStandIn({ qaStandIns: ['gymTalk'] })).toBe(false);
    expect(hasMateStandIn(undefined)).toBe(false);
    expect(src('src/app/shop/feed/index.tsx')).toMatch(/sample && hasMateStandIn\(/);
  });
});

describe('R-862 the help box says who writes the quick answer', () => {
  it('names Claude and Anthropic, and what Claude reads', () => {
    expect(FEEDBACK_WORDS.aiPrivacy).toMatch(/Claude/);
    expect(FEEDBACK_WORDS.aiPrivacy).toMatch(/Anthropic/);
    expect(FEEDBACK_WORDS.aiPrivacy).toMatch(/your message/);
    expect(FEEDBACK_WORDS.aiPrivacy).not.toMatch(/deleted|never stored|never kept/i);
  });

  it('the message box both help screens use draws the line', () => {
    expect(src('src/components/feedback/FeedbackComposer.tsx')).toMatch(/FEEDBACK_WORDS\.aiPrivacy/);
    expect(src('src/app/settings/feedback.tsx')).toMatch(/FeedbackComposer/);
    expect(src('src/components/feedback/FeedbackButton.tsx')).toMatch(/FeedbackComposer/);
  });

  // G5 finding A (3 Dec 2026): with the keyboard up, the round-button sheet showed only Speak, the box and
  // Send, so a member could send without ever seeing the line. The line now sits right above Send on both
  // help screens: in the sheet's pinned footer (stays above the keyboard with Send) and just over Send in
  // Settings. The box itself no longer draws it, so it is never shown twice.
  it('the line sits right above Send on both help screens, so it is on screen whenever Send is', () => {
    const composer = src('src/components/feedback/FeedbackComposer.tsx');
    expect(composer).toMatch(/export function AiPrivacyLine\b/);
    const body = composer.slice(composer.indexOf('export function FeedbackComposer'), composer.indexOf('export function AiPrivacyLine'));
    expect(body.length).toBeGreaterThan(0);
    expect(body).not.toMatch(/FEEDBACK_WORDS\.aiPrivacy|<AiPrivacyLine/);

    // The round-button sheet: the footer (pinned below the scroll, above the keyboard) holds the line, then Send.
    const sheet = src('src/components/feedback/FeedbackButton.tsx');
    expect(sheet).toMatch(/footer=\{\s*<View[^>]*>\s*<AiPrivacyLine \/>\s*<PrimaryButton label="Send"/);

    // Settings: the line is the element straight above Send.
    const settings = src('src/app/settings/feedback.tsx');
    expect(settings).toMatch(/<AiPrivacyLine \/>\s*<PrimaryButton label="Send"/);
  });
});
