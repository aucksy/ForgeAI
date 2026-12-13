/**
 * R-874 phase 2 (owner, 4 Dec 2026: "I just don't want time wasted in incorrect test cases"): the buttons tests
 * broke on most carry a hidden test name (testID), so a phone test finds them by id, never by words or place.
 * The iPhone reads testID as the accessibility identifier, so the same names work there.
 *
 * Source checks (this lane renders nothing): the shared buttons hand testID through unconditionally (no
 * Platform branch, so Android and iPhone get the same), the set tick and set boxes are named per row kind, the
 * named controls carry their fixed ids, and the words people and screen readers hear did not change (G3 7).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const src = (f: string): string => readFileSync(join(__dirname, '../src', f), 'utf8');

describe('R-874: the shared buttons take a hidden test name', () => {
  for (const f of ['components/ui/PrimaryButton.tsx', 'components/ui/IconButton.tsx']) {
    it(`${f} passes testID to its touchable`, () => {
      const t = src(f);
      expect(t).toMatch(/testID\?: string;/);
      expect(t).toMatch(/\btestID(?:, \w+(?: = \d+)?)* \}: \w+Props\)/); // R-1047: PrimaryButton also takes minHeight
      expect(t).toMatch(/<PressScale\s+testID=\{testID\}/);
      expect(t).not.toMatch(/Platform\./);
    });
  }
  it('PressScale puts it on the Pressable itself (the element tests tap)', () => {
    const t = src('components/ui/PressScale.tsx');
    expect(t).toMatch(/testID\?: string;/);
    expect(t).toMatch(/<Pressable\s+testID=\{testID\}/);
    expect(t).not.toMatch(/testID=\{Platform/);
  });
});

describe('R-874: the set tick and set boxes are named per row', () => {
  const t = src('tracker/components/SetRow.tsx');
  it('the tick is set-tick-<exercise>-<row>, beside its unchanged spoken label', () => {
    expect(t).toMatch(
      /testID=\{`set-tick-\$\{exName\}-\$\{which\}`\}\s+accessibilityState=\{\{ checked: done \}\}\s+accessibilityLabel=\{done \? `\$\{who\} complete\. Tap to undo` : `Mark \$\{who\} complete`\}/,
    );
  });
  it('the row word covers normal, warm-up, drop and failure rows (so ids are unique per row)', () => {
    expect(t).toContain("const typeName = set.isWarmup ? 'Warm-up' : set.setType === 'drop' ? 'Drop' : set.setType === 'failure' ? 'Failure' : 'Set';");
    expect(t).toContain('const which = spoken ?? `${typeName.toLowerCase()} ${label}`;');
    expect(t).toContain('const who = `${exName} ${which}`;');
  });
  it('each number box is set-<field>-<exercise>-<row>; its spoken label is unchanged', () => {
    expect(t).toMatch(/testID=\{`set-\$\{p\.field\}-\$\{exName\}-\$\{which\}`\}\s+accessibilityLabel=\{p\.a11y\}/);
  });
});

describe('R-874: the named controls keep their ids and words', () => {
  const cases: [string, RegExp][] = [
    ['onboarding/components/WelcomeScreen.tsx', /<PrimaryButton testID="onboard-next" label="Next" onPress=\{onNext\} \/>/g],
    ['onboarding/components/RadioList.tsx', /testID=\{`option-\$\{o\.id\}`\}\s+accessibilityLabel=\{o\.caption \? `\$\{o\.label\}, \$\{o\.caption\}` : o\.label\}/g],
    ['shop/CheckInScreen.tsx', /<PrimaryButton testID="join-this-gym" label="Join this gym" onPress=\{toJoin\} \/>/g],
    ['shop/CheckInScreen.tsx', /<PrimaryButton testID="check-in" label="Check in" /g],
    ['shop/CheckInScreen.tsx', /testID="checkin-phone"\s+accessibilityLabel="Your mobile number"/g],
    ['shop/InviteScreen.tsx', /testID="join-this-gym"\s+label=\{standing === 'other' \? GYM_FIRST_WORDS\.switchTo\(look\.gym\.gymName\) : GYM_FIRST_WORDS\.joinButton\}/g],
    ['app/session/active.tsx', /testID="finish-workout"\s+accessibilityLabel=\{primaryLong\}/g],
    ['tracker/components/FinishSheet.tsx', /testID="finish-save"\s+accessibilityLabel=\{finishLong\}/g],
    ['components/feedback/FeedbackButton.tsx', /testID="feedback-button"\s+accessibilityLabel=\{buttonLabel\(unread\)\}/g],
  ];
  for (const [f, rx] of cases) {
    it(`${f}: ${rx.source.slice(0, 60)}`, () => {
      expect(src(f).match(rx)?.length ?? 0).toBeGreaterThan(0);
    });
  }
  it('every "Check in" and "Next" button on those screens is named (one id, one way to find it)', () => {
    expect(src('shop/CheckInScreen.tsx')).not.toMatch(/<PrimaryButton label="Check in"/);
    expect(src('onboarding/components/WelcomeScreen.tsx')).not.toMatch(/<PrimaryButton label="Next"/);
    expect(src('shop/CheckInScreen.tsx').match(/testID="check-in"/g)?.length).toBe(6);
  });
  it('the words people hear are unchanged', () => {
    expect(src('app/session/active.tsx')).toContain(
      "const primaryLong = isEditing ? (pastLog ? 'Save workout' : 'Save changes') : 'Finish workout';",
    );
    expect(src('lib/feedbackButton.ts')).toContain("button: 'Send feedback about this screen',");
  });
});
