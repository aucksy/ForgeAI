/**
 * R-1166 (Apple Watch): the switch for the watch app.
 *
 * Off (METTLEUP_WATCH is not "1", so every normal build): the config goes back as it came. Nothing is added.
 * On (only .github/workflows/apple-watch.yml):
 *   1. The iPhone Info.plist gets MettleUpWatchLink = true, which wakes the native module ForgeAppleWatch.
 *   2. The shared Swift files are copied next to the watch app's own files; the copy is never committed.
 *   3. @bacons/apple-targets makes the watch target from targets/watch. That package is never in package.json, because
 *      Expo would link its iPhone part into every build: the workflow installs it for its own run only.
 */
const fs = require('node:fs');
const path = require('node:path');

const { withDangerousMod, withInfoPlist, withPlugins } = require('expo/config-plugins');

const SHARED = 'modules/forge-rest/ios/Link/Sources/WatchLink';
const COPY = 'targets/watch/WatchLink';

/** A fresh copy each time, so a file that was renamed or removed in the package does not stay behind. */
function copyWatchLink(projectRoot) {
  const to = path.join(projectRoot, COPY);
  fs.rmSync(to, { recursive: true, force: true });
  fs.cpSync(path.join(projectRoot, SHARED), to, { recursive: true });
}

function withAppleWatch(config) {
  if (process.env.METTLEUP_WATCH !== '1') return config;
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.MettleUpWatchLink = true;
    return cfg;
  });
  config = withDangerousMod(config, [
    'ios',
    (cfg) => {
      copyWatchLink(cfg.modRequest.projectRoot);
      return cfg;
    },
  ]);
  return withPlugins(config, ['@bacons/apple-targets']);
}

module.exports = withAppleWatch;
module.exports.copyWatchLink = copyWatchLink;
