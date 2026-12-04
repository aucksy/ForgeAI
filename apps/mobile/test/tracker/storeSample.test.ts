/**
 * R-902: the App Store pictures' sample switch is off unless the simulator test build bundles exactly '1', and the
 * sample file sits in the app's own Documents folder.
 */
import { describe, expect, it } from 'vitest';

import { STORE_SAMPLE_NAME, storeSampleOn, storeSampleUri } from '../../src/tracker/services/storeSample';

describe('storeSampleOn', () => {
  it('is on only for the exact value 1', () => {
    expect(storeSampleOn('1')).toBe(true);
  });
  it('is off when the flag is missing, as in every store, TestFlight and Android build', () => {
    expect(storeSampleOn(undefined)).toBe(false);
  });
  it('is off for any other value', () => {
    for (const v of ['', '0', 'true', 'yes', ' 1', '1 ']) expect(storeSampleOn(v)).toBe(false);
  });
});

describe('storeSampleUri', () => {
  it('puts the file in the Documents folder, with or without the trailing slash', () => {
    expect(storeSampleUri('file:///docs/')).toBe(`file:///docs/${STORE_SAMPLE_NAME}`);
    expect(storeSampleUri('file:///docs')).toBe(`file:///docs/${STORE_SAMPLE_NAME}`);
  });
  it('gives no file when there is no Documents folder', () => {
    expect(storeSampleUri(null)).toBeNull();
    expect(storeSampleUri(undefined)).toBeNull();
    expect(storeSampleUri('')).toBeNull();
  });
});
