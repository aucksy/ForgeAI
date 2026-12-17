/**
 * F408: the "MettleUp Preview" marker (app.json extra.preview, set only in preview.yml's runner). The real app never
 * has it, so its update card and Drive backup folder stay as they are. Design: openspec/changes/preview-phone-builds.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { isPreviewBuild } from '@/lib/installSource';

const MOBILE = join(__dirname, '..', '..');
const read = (p: string): string => readFileSync(join(MOBILE, p), 'utf8');

describe('F408: isPreviewBuild', () => {
  it('is true only for { preview: true }', () => {
    expect(isPreviewBuild({ preview: true })).toBe(true);
    for (const v of [undefined, null, {}, { preview: 'true' }, { preview: 1 }]) {
      expect(isPreviewBuild(v)).toBe(false);
    }
  });

  it('the real app.json has no preview marker', () => {
    const app = JSON.parse(read('app.json')) as { expo: { extra: Record<string, unknown> } };
    expect('preview' in app.expo.extra).toBe(false);
  });

  it('the update card and the Drive folder read the marker', () => {
    expect(read('src/lib/updateStore.ts')).toContain('} else if (!isPreviewBuild(Constants.expoConfig?.extra)) {');
    const d = read('src/cloud/drive.ts');
    expect(d).toContain("const PREVIEW_FOLDER_NAME = 'MettleUp Preview';");
    expect(d).toContain('inPreview() ? PREVIEW_FOLDER_NAME : FOLDER_NAME');
  });
});
