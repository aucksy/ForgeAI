/** R-1202 (openspec desk-small-truths, D1): what "Reload" asks about (ui/unsavedWork.ts). On the screens: e2e/desk-small-truths.spec.mjs. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetTyped, holdWork, noteTyped, workRuns, workWaits } from '../../src/crm/ui/unsavedWork';

const location = { hash: '#/settings' };
const typed = (over: Record<string, unknown> = {}) => noteTyped({ target: { type: 'text', closest: () => null, ...over } } as unknown as Event);

beforeEach(() => {
  location.hash = '#/settings';
  vi.stubGlobal('window', { location });
  forgetTyped();
});
afterEach(() => vi.unstubAllGlobals());

describe('work that a reload would lose', () => {
  it('a screen holds it without a key typed, until the last screen lets go', () => {
    expect(workWaits()).toBe(false);
    const one = holdWork();
    const two = holdWork();
    one();
    one(); // twice is the same as once
    expect(workWaits()).toBe(true);
    expect(workRuns()).toBe(false);
    two();
    expect(workWaits()).toBe(false);
  });

  it('while it is being saved, the button is grey', () => {
    const end = holdWork(true);
    expect([workWaits(), workRuns()]).toEqual([true, true]);
    end();
    expect([workWaits(), workRuns()]).toEqual([false, false]);
  });

  it('typed words count on their own page, until they are saved', () => {
    typed();
    expect(workWaits()).toBe(true);
    location.hash = '#/plans';
    expect(workWaits()).toBe(false);
    location.hash = '#/settings';
    forgetTyped();
    expect(workWaits()).toBe(false);
  });

  it('a picked file, a search and a pop-up form are not typed words of the page', () => {
    typed({ type: 'file' });
    typed({ type: 'search' });
    typed({ closest: () => ({}) });
    expect(workWaits()).toBe(false);
  });
});

/**
 * "Something on this page is not saved. Reload now? It will be lost." must be true, and must come for taps too. So every
 * editor of the gym's settings says what it holds, and forgets the typed words after a good save.
 */
describe('the editors of the settings', () => {
  const files = ['ui/screens/Settings.tsx', 'ui/screens/WebPage.tsx', 'ui/screens/BusyMachines.tsx', 'ui/screens/GymTimings.tsx', 'shop/AutoRemindersSection.tsx', 'brand/BrandingScreen.tsx'];
  it.each(files)('%s holds unsaved work and lets go after "Saved."', (file) => {
    const text = readFileSync(fileURLToPath(new URL(`../../src/crm/${file}`, import.meta.url)), 'utf8');
    expect(text).toMatch(/useUnsavedWork\(|<UnsavedWork on=/);
    expect(text).toContain('forgetTyped();');
  });
});
