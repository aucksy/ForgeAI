/**
 * R-1159: a button that was loading stayed "busy" for a screen reader on Android, because React Native writes nothing
 * when the state goes back to undefined. After a loading the button now says its name and "not busy" each time.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { busyName } from '@/components/ui/busyName';

describe('busyName', () => {
  it('a button that never loaded keeps the name it was given, and no state', () => {
    const plain = busyName({ loading: false, wasLoading: false, label: 'Save' });
    expect(plain.accessibilityLabel).toBe(undefined);
    expect(plain.accessibilityState).toBe(undefined);
    const named = busyName({ loading: false, wasLoading: false, label: 'Save', given: 'Save your weight' });
    expect(named.accessibilityLabel).toBe('Save your weight');
    expect(named.accessibilityState).toBe(undefined);
  });

  it('while it loads it is busy', () => {
    expect(busyName({ loading: true, wasLoading: true, label: 'Save' })).toEqual({ accessibilityLabel: 'Save', accessibilityState: { busy: true } });
  });

  it('after a loading it says "not busy", with its name', () => {
    expect(busyName({ loading: false, wasLoading: true, label: 'Save' })).toEqual({ accessibilityLabel: 'Save', accessibilityState: { busy: false } });
  });

  it('a given name wins over the visible one', () => {
    expect(busyName({ loading: false, wasLoading: true, label: 'Save', given: 'Save your weight' }).accessibilityLabel).toBe('Save your weight');
  });
});

describe('every button that can load uses it', () => {
  const FILES = [
    'components/ui/PrimaryButton.tsx',
    'components/ui/GhostButton.tsx',
    'onboarding/components/WelcomeParts.tsx',
    'onboarding/components/SignFirst.tsx',
    'components/WatchOfferCard.tsx',
  ];
  for (const file of FILES) {
    it(file, () => {
      const src = readFileSync(join(__dirname, '..', '..', '..', 'src', file), 'utf8');
      expect(src).toContain('useBusyName(');
      expect(src).not.toContain('loading ? { busy: true } : undefined');
      expect(src).not.toContain('accessibilityState={{ busy }}');
    });
  }
});
