/**
 * F408 (owner, 17 Dec 2026): "MettleUp Preview" (com.mettleup.app.preview) is a separate Android test app for the
 * owner's test phones, built only by .github/workflows/preview.yml. These checks pin that the real app's build,
 * name, backup, icon and Firebase entry stay as they are, and that only preview.yml turns the preview on.
 * Design: openspec/changes/preview-phone-builds.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const MOBILE = join(__dirname, '..', '..');
const REPO = join(MOBILE, '..', '..');
const read = (p: string): string => readFileSync(join(MOBILE, p), 'utf8');
const readRepo = (p: string): string => readFileSync(join(REPO, p), 'utf8');

const PREVIEW_APP_ID = '1:301992813103:android:ef4559a547b4a438091cda';

type Client = {
  client_info: { mobilesdk_app_id: string; android_client_info: { package_name: string } };
  oauth_client: { client_id: string; client_type: number }[];
  api_key: { current_key: string }[];
};

describe('F408: the MettleUp Preview test app', () => {
  it('(a) build.gradle keeps the real id and adds the suffix only behind the preview switch', () => {
    const g = read('android/app/build.gradle');
    expect(g).toContain("applicationId 'com.mettleup.app'");
    expect(g).toContain("def mettleupPreview = (findProperty('mettleupPreview') ?: 'false').toBoolean()");
    const lines = g.split('\n');
    const at = lines.map((l, i) => (l.includes('applicationIdSuffix') ? i : -1)).filter((i) => i >= 0);
    expect(at).toHaveLength(1);
    expect(lines[at[0] - 1].trim()).toBe('if (mettleupPreview) {');
  });

  it('(b) the real app is "MettleUp" and the preview is "MettleUp Preview"', () => {
    expect(read('android/app/src/main/res/values/strings.xml')).toContain('<string name="app_name">MettleUp</string>');
    expect(read('android/app/src/preview/res/values/strings.xml')).toContain(
      '<string name="app_name">MettleUp Preview</string>',
    );
  });

  it('(c) the real app keeps Android backup; the preview turns it off', () => {
    expect(read('android/app/src/main/AndroidManifest.xml')).toContain('android:allowBackup="true"');
    const p = read('android/app/src/preview/AndroidManifest.xml');
    expect(p).toContain('android:allowBackup="false"');
    expect(p).toContain('tools:replace="android:allowBackup"');
  });

  it('(d) the preview icon is blue with no themed layer; the real icon keeps its themed layer', () => {
    expect(read('android/app/src/preview/res/values/colors.xml')).toContain('#1D4ED8');
    for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
      const x = read(`android/app/src/preview/res/mipmap-anydpi-v26/${f}`);
      expect(x).toContain('@color/mettleup_preview_icon_background');
      expect(x).not.toContain('<monochrome');
    }
    expect(read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml')).toContain('<monochrome');
  });

  it('(e) both google-services.json copies are equal, keep the real app and add the preview', () => {
    const ja = JSON.parse(read('android/app/google-services.json')) as { client: Client[] };
    expect(JSON.parse(read('google-services.json'))).toEqual(ja);
    const byPkg = (p: string) => ja.client.find((c) => c.client_info.android_client_info.package_name === p);
    const real = byPkg('com.mettleup.app');
    expect(real?.client_info.mobilesdk_app_id).toBe('1:301992813103:android:81598cb259caec49091cda');
    expect(real?.api_key.map((k) => k.current_key)).toContain('AIzaSyAqikr3bvwYrukZMTkBWK8GsT-grvgQGHw');
    expect(real?.oauth_client.map((o) => o.client_id)).toContain(
      '301992813103-a5m1pqvut8oobo5b6lpljn7al3o4u2be.apps.googleusercontent.com',
    );
    // TF-118: Firebase's file lists only the web client (type 3) for both apps, the real one too; the Android
    // OAuth client for (id, SHA-1) lives in the Google project, not in this file. So pin the preview app's own id.
    const preview = byPkg('com.mettleup.app.preview');
    expect(preview?.client_info.mobilesdk_app_id).toBe(PREVIEW_APP_ID);
    expect(preview?.oauth_client.map((o) => o.client_id)).toContain(
      '301992813103-a5m1pqvut8oobo5b6lpljn7al3o4u2be.apps.googleusercontent.com',
    );
  });

  it('(f) preview.yml builds only from preview/ branches, marked first, with the preview key only', () => {
    const y = readRepo('.github/workflows/preview.yml');
    expect(y).toContain("branches: ['preview/**']");
    expect(y).toContain('-PmettleupPreview=true');
    expect(y).toContain('--prerelease');
    const mark = y.indexOf('preview_build.py mark');
    expect(mark).toBeGreaterThan(0);
    expect(mark).toBeLessThan(y.indexOf('./gradlew assembleRelease'));
    const secrets = [...new Set([...y.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]))].sort();
    expect(secrets).toEqual(['PREVIEW_KEYSTORE_B64', 'PREVIEW_KEY_PASSWORD']);
  });

  it('(g) no other workflow turns on the preview or reads the preview key', () => {
    const dir = join(REPO, '.github', 'workflows');
    for (const f of readdirSync(dir).filter((n) => n !== 'preview.yml' && /\.ya?ml$/.test(n))) {
      const t = readFileSync(join(dir, f), 'utf8');
      expect(t.includes('mettleupPreview'), f).toBe(false);
      expect(t.includes('PREVIEW_KEY'), f).toBe(false);
    }
  });
});
