/**
 * R-1081 (onboarding-signup-fixes, found by the 1b lab run 50477761863, picture rel-1b-t5-after-sub-agree.png): the
 * phone sign-in view ("Continue with your phone number") drew TWO "I'm 18 or older ..." boxes: the phone form's own,
 * and the Google part's own under it (D11 shows Google there directly). A member who ticked the lower box and tapped
 * "Verify with WhatsApp" was told "Please tick the box ...", with a ticked box on screen.
 * Now the view makes ONE tick (OneTermsBox) and hands it to both parts: the phone form draws the one box, the Google
 * part draws none and reads the same tick. "Continue with Google" stays on the view (D11, R-587 G2).
 * Pure rule (joinTerms.signInAgreementWords) plus source reads (the phone test lane has no React Native render).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { signInAgreementWords } from '@/shop/joinTerms';

const read = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

/** The phone view's part of the welcome: from its key to the next view. */
function phoneView(): string {
  const screen = read('onboarding/components/WelcomeScreen.tsx');
  const start = screen.indexOf('<Animated.View key="phone"');
  const end = screen.indexOf('<Animated.View key="gym"');
  expect(start).toBeGreaterThan(0);
  expect(end).toBeGreaterThan(start);
  return screen.slice(start, end);
}

describe('the phone sign-in view has exactly one 18+ box', () => {
  it('one tick is made for the view and handed to the phone form and the Google part', () => {
    const view = phoneView();
    expect(view).toContain('<OneTermsBox>');
    expect(view.match(/agreement=\{terms\}/g)?.length).toBe(2);
    expect(view).toMatch(/<WelcomePhone\s+agreement=\{terms\}/);
    expect(view).toMatch(/<WelcomeGoogle\s+small\s+agreement=\{terms\}/);
    // The view itself draws no box of its own.
    expect(view).not.toContain('<JoinAgreement');
    const screen = read('onboarding/components/WelcomeScreen.tsx');
    expect(screen).toMatch(/function OneTermsBox\(.*\) \{\s*const terms = useTermsAgreement\('phone'\);/);
  });

  it('the Google part draws its box only when it has no shared tick; the phone form uses the shared tick', () => {
    const google = read('onboarding/components/WelcomeGoogle.tsx');
    expect(google).toContain('const agreement = sharedAgreement ?? ownAgreement;');
    expect(google).toContain('const ownBox = sharedAgreement == null;');
    expect(google.match(/<JoinAgreement/g)?.length).toBe(1);
    expect(google).toMatch(/\{ownBox && \(phase\.kind === 'idle' \|\| phase\.kind === 'looking'\) && agreement\.ask \? \(\s*<JoinAgreement/);

    const phone = read('onboarding/components/WelcomePhone.tsx');
    expect(phone).toContain('const agreement = sharedAgreement ?? ownAgreement;');
    // Verify reads the same tick the one box sets.
    expect(phone).toContain('await agreement.check()');
    expect(phone).toMatch(/<JoinAgreement\s+agreed=\{agreement\.ticked\}\s+onChange=\{\(v\) => \{\s*agreement\.tick\(v\);/);
  });

  it('release review, 22 Dec 2026: Verify with no tick shows the box and its line, not a line a screen below it', () => {
    const phone = read('onboarding/components/WelcomePhone.tsx');
    expect(phone).toMatch(/if \(notAgreed\) \{\s*setTickError\(notAgreed\);\s*onNeedTick\?\.\(\);\s*return;/);
    // The line is drawn right under the box, and a tick clears it.
    expect(phone).toMatch(/setTickError\(null\);\s*\}\}\s*\/>\s*\) : null\}\s*<InlineError message=\{tickError\} \/>/);
    expect(phoneView()).toContain('onNeedTick={() => scrollRef.current?.scrollTo({ y: 0, animated: false })}');
    // Negative: the other lines (number, name, WhatsApp) stay by the button.
    // verify-tap-answers: the shared button draws them right above itself.
    expect(phone).toMatch(/<VerifyTapButton label=\{SIGN_IN\.go\} busy=\{wait\} [^>]*error=\{error\}/);
  });

  it('ticking the one box lets Verify go on; no tick still stops it with the tick line', () => {
    expect(signInAgreementWords({ kept: false, ticked: true })).toBeNull();
    expect(signInAgreementWords({ kept: false, ticked: false })).toMatch(/^Please tick the box/);
  });
});

describe('still works', () => {
  it('"Continue with Google" stays on the phone view (D11), and the start view keeps its own box', () => {
    const view = phoneView();
    expect(view).toMatch(/\{googleShown && !phoneCameBack \? \(\s*<WelcomeGoogle/);
    const screen = read('onboarding/components/WelcomeScreen.tsx');
    // The other WelcomeGoogle (start view) gets no shared tick, so it keeps its own box.
    const uses = screen.match(/<WelcomeGoogle[\s\S]*?\/>/g) ?? [];
    expect(uses.length).toBe(2);
    expect(uses.filter((u) => u.includes('agreement={terms}')).length).toBe(1);
  });
});
