/**
 * R-875 (QA builds only): mettleup://qa-update?behind=1&real=1 makes the made-up update carry the REAL lines of
 * the next version from whatsNew.ts, so the device UAT (qa/uat-rel-r867-real-news.yaml) can photograph the
 * owner's release lines before the version bump. The link parser, and the next entry the flow asserts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { qaRealNews, qaStandInBehind, standInVersion } from '@/lib/updatePrompt';
import { STABILITY_LINE, WHATS_NEW } from '@/lib/whatsNew';

describe('R-875 qaRealNews', () => {
  it('reads real=1 next to behind=N, in any order', () => {
    expect(qaRealNews('mettleup://qa-update?behind=1&real=1')).toBe(true);
    expect(qaRealNews('mettleup:///qa-update?real=1&behind=1')).toBe(true);
    expect(qaStandInBehind('mettleup://qa-update?behind=1&real=1')).toBe(1);
  });
  it('is off without real=1 and on other links', () => {
    expect(qaRealNews('mettleup://qa-update?behind=1')).toBe(false);
    expect(qaRealNews('mettleup://qa-update?behind=1&real=10')).toBe(false);
    expect(qaRealNews('mettleup://workout?real=1')).toBe(false);
    expect(qaRealNews(null)).toBe(false);
  });
});

describe('R-875 the stand-in one version ahead has real lines while it is the next release', () => {
  const app = JSON.parse(readFileSync(join(__dirname, '../../app.json'), 'utf8')) as { expo: { version: string } };
  const next = standInVersion(app.expo.version, 1);
  it('the next version is in whatsNew.ts with the stability line last, or the flow skips', () => {
    const lines = next ? WHATS_NEW[next] : undefined;
    if (!lines) return; // after the bump: no draft entry yet; the flow takes its SKIPPED picture
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines[lines.length - 1].text).toBe(STABILITY_LINE);
  });
});
