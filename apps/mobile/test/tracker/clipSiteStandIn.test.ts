/**
 * R-1295: the test link mettleup://qa-clips?site=1 changes the address of the exercise clips only on a test build. A store
 * build, a GitHub build and a Preview build always take them from our own site.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({ expoConfig: { extra: {} as Record<string, unknown> } }));
vi.mock('expo-constants', () => ({ default: app }));

import { CLIP_BASE_URL, clipFor, setClipBase } from '@/tracker/clips/clipManifest';
import { QA_CLIP_SITE, qaClipSite } from '@/tracker/clips/clipSiteStandIn';

describe('the test link of the clips site', () => {
  beforeEach(() => {
    app.expoConfig.extra = {};
    setClipBase(CLIP_BASE_URL);
  });

  it('does nothing on a build without the stand-in', () => {
    expect(qaClipSite('1', 'android')).toBeNull();
    app.expoConfig.extra = { qaStandIns: ['helpVideos'] };
    expect(qaClipSite('1', 'ios')).toBeNull();
    expect(clipFor('lateral_raise')?.clipUrl.startsWith('https://clips.mettleup.fit/')).toBe(true);
  });

  it('names the test machine on a test build, and only for site=1', () => {
    app.expoConfig.extra = { qaStandIns: ['clipSite'] };
    expect(qaClipSite('1', 'android')).toBe(QA_CLIP_SITE.android);
    expect(qaClipSite('1', 'ios')).toBe(QA_CLIP_SITE.ios);
    expect(qaClipSite('0', 'android')).toBeNull();
    expect(qaClipSite(undefined, 'android')).toBeNull();
  });

  it('both files of a clip come from the new address', () => {
    setClipBase(QA_CLIP_SITE.android);
    expect(clipFor('lateral_raise')?.clipUrl.startsWith(QA_CLIP_SITE.android)).toBe(true);
    expect(clipFor('lateral_raise')?.posterUrl.startsWith(QA_CLIP_SITE.android)).toBe(true);
    setClipBase(CLIP_BASE_URL);
  });
});
