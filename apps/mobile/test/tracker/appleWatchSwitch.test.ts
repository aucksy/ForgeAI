/**
 * R-1166 (plan apple-watch-foundation, task 3.2): with the switch METTLEUP_WATCH off, an iPhone build is what it was
 * before the Apple Watch work. The built project itself is checked in .github/workflows/apple-watch.yml.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

const MOBILE = resolve(__dirname, '../..');
const ROOT = resolve(MOBILE, '../..');
const IOS = join(MOBILE, 'modules/forge-rest/ios');

type Config = Record<string, unknown>;
const require = createRequire(import.meta.url);
const withAppleWatch = require('../../plugins/apple-watch/withAppleWatch.js') as ((config: Config) => Config) & {
  copyWatchLink: (projectRoot: string) => void;
};

afterEach(() => vi.unstubAllEnvs());

describe('the Apple Watch switch', () => {
  it.each([undefined, '', '0', 'true'])('off (%s): the config goes back as the same object, unchanged', (value) => {
    vi.stubEnv('METTLEUP_WATCH', value);
    // This also passes without @bacons/apple-targets: the test robot never installs it.
    const config: Config = { name: 'MettleUp', ios: { infoPlist: {} } };
    const before = JSON.stringify(config);
    expect(withAppleWatch(config)).toBe(config);
    expect(JSON.stringify(config)).toBe(before);
  });

  it('no package.json names the package: Expo would link its iPhone part into every build', () => {
    for (const file of [join(ROOT, 'package.json'), join(MOBILE, 'package.json')]) {
      expect(readFileSync(file, 'utf8')).not.toContain('@bacons/apple-targets');
    }
  });

  it('no iPhone part is named ForgeRest: the gym alert ring must go on finding none there', () => {
    const names = readdirSync(IOS, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.(swift|podspec)$/.test(f))
      .flatMap((f) => [...readFileSync(join(IOS, f), 'utf8').matchAll(/(?:\bName\(|s\.name\s*=\s*)\s*["']([^"']+)["']/g)])
      .map((m) => m[1]);
    expect(names).toContain('ForgeAppleWatch');
    expect(names).toContain('ForgeRestWatch');
    expect(names).not.toContain('ForgeRest');
  });

  it('on: the watch app gets a fresh copy of the shared files, and the copy is not in git', () => {
    const app = mkdtempSync(join(tmpdir(), 'aw-switch-'));
    try {
      const shared = join(app, 'modules/forge-rest/ios/Link/Sources/WatchLink');
      const copy = join(app, 'targets/watch/WatchLink');
      mkdirSync(shared, { recursive: true });
      mkdirSync(copy, { recursive: true });
      writeFileSync(join(shared, 'New.swift'), 'new');
      writeFileSync(join(copy, 'Old.swift'), 'old');
      withAppleWatch.copyWatchLink(app);
      expect(readFileSync(join(copy, 'New.swift'), 'utf8')).toBe('new');
      expect(existsSync(join(copy, 'Old.swift'))).toBe(false);
    } finally {
      rmSync(app, { recursive: true, force: true });
    }
    const git = (...args: string[]) => execFileSync('git', args, { cwd: MOBILE, encoding: 'utf8' }).trim();
    expect(git('ls-files', 'targets/watch/WatchLink')).toBe('');
    expect(git('check-ignore', 'targets/watch/WatchLink/Outbox.swift')).toBe('targets/watch/WatchLink/Outbox.swift');
  });
});
