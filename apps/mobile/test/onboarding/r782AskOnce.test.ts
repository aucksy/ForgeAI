/**
 * R-782 item 4 (owner, 2 Dec 2026: "asking their name and phone ... just too many"): after the WhatsApp sign-in gave
 * the name, the welcome does not show step 1 (name and phone) and counts only the steps it shows. The gym join
 * screen shows "Joining as <name>" with "Change" when the app knows the name. The phone is never kept (R-587).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { firstStep, previousStep, stepCount, stepLabel } from '@/onboarding/welcomeSteps';
import { JOIN_NAME, showJoiningAs } from '@/shop/joinName';

describe('R-782 welcome: name and phone asked once', () => {
  it('a name from the sign-in starts on the units step, counted as step 1 of 2', () => {
    expect(firstStep(true)).toBe(1);
    expect(stepCount(true)).toBe(2);
    expect(stepLabel(1, true)).toBe('Step 1 of 2');
    expect(stepLabel(2, true)).toBe('Step 2 of 2');
  });
  it('Back on the first step shown leaves the steps', () => {
    expect(previousStep(1, true)).toBeNull();
    expect(previousStep(2, true)).toBe(1);
  });
  it('with no name from the sign-in, all 3 steps as before', () => {
    expect(firstStep()).toBe(0);
    expect(stepCount()).toBe(3);
    expect(stepLabel(0)).toBe('Step 1 of 3');
    expect(previousStep(1)).toBe(0);
  });
  it('the welcome skips only for a sign-in name; a tap never skips', () => {
    const t = readFileSync(join(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8');
    expect(t).toContain('beginSteps(signedName.length > 0)');
    expect(t).toMatch(/function startSteps\(\): void \{\s*beginSteps\(false\);/);
    expect(t).not.toMatch(/onPress=\{beginSteps\}|onContinue=\{beginSteps\}/);
  });
});

describe('R-782 join screen: "Joining as <name>"', () => {
  it('shows the known name with "Change"; the box opens after Change or with no name', () => {
    expect(JOIN_NAME.joiningAs('Priya')).toBe('Joining as Priya');
    expect(JOIN_NAME.change).toBe('Change');
    expect(showJoiningAs({ name: 'Priya', editing: false })).toBe(true);
    expect(showJoiningAs({ name: 'Priya', editing: true })).toBe(false);
    expect(showJoiningAs({ name: '  ', editing: false })).toBe(false);
  });
  it('the join screen uses it', () => {
    const t = readFileSync(join(__dirname, '../../src/shop/InviteScreen.tsx'), 'utf8');
    expect(t).toContain('showJoiningAs({ name, editing: editingName })');
    expect(t).toContain('setEditingName(true)');
  });
});
