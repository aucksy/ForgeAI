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

import { FEEDBACK_WORDS } from '@/lib/feedback';
import { MATE_WORDS, mateProfileFrom, mateShareFrom } from '@/shop/mateProfile';
import { QA_MATE_ANSWER, QA_MATE_ID, QA_MATE_SECRETS, hasMateStandIn, qaMateProfile } from '@/shop/mateQaSample';

const TODAY = '2026-12-03';
const src = (p: string): string => readFileSync(join(__dirname, '..', p), 'utf8');

describe('R-862 gym mates never see a bio', () => {
  it('the phone never sends its bio', () => {
    expect(mateShareFrom('Leg day lover', [], [], new Map(), TODAY).bio).toBeNull();
  });

  it('the mate page never shows a bio, even when an older phone or the server still has one', () => {
    const p = mateProfileFrom([{ ok: true, name: 'Asha R.', bio: 'Leg day lover', workouts: [] }]);
    expect(p).not.toBeNull();
    expect(p && 'bio' in p ? p.bio : null).toBeNull();
  });

  it('the share caption no longer promises the bio, and says it stays private', () => {
    expect(MATE_WORDS.shareCaption).not.toMatch(/see your bio/i);
    expect(MATE_WORDS.shareCaption).toMatch(/Never your bio/);
  });

  it('the QA mate (device picture of the mate page) carries every private field, and none survives the live parser', () => {
    const sent = JSON.stringify(QA_MATE_ANSWER);
    for (const m of Object.values(QA_MATE_SECRETS)) expect(sent).toContain(m);
    const shown = JSON.stringify(qaMateProfile());
    expect(qaMateProfile()?.workouts).toHaveLength(3);
    for (const m of Object.values(QA_MATE_SECRETS)) expect(shown).not.toContain(m);
    expect(shown).not.toContain('example.invalid');
  });

  it('the QA mate answers only on a QA build with the stand-in, and only its own id', () => {
    expect(hasMateStandIn({ qaStandIns: ['mateSample'] })).toBe(true);
    expect(hasMateStandIn({ qaStandIns: ['gymTalk'] })).toBe(false);
    expect(hasMateStandIn(undefined)).toBe(false);
    expect(src('src/shop/mateSync.ts')).toMatch(/profile === QA_MATE_ID && hasMateStandIn\(/);
    expect(QA_MATE_ID).toMatch(/^[0-9a-f-]{36}$/);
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
