/**
 * R-1165 (Apple Watch): the switch for the watch app. Off (METTLEUP_WATCH is not "1"), the config goes back as it came.
 * On, @bacons/apple-targets makes the watch target from targets/watch. That package is never in package.json: the
 * watch workflow installs it for its own run only.
 */
const { withPlugins } = require('expo/config-plugins');

function withAppleWatch(config) {
  if (process.env.METTLEUP_WATCH !== '1') return config;
  return withPlugins(config, ['@bacons/apple-targets']);
}

module.exports = withAppleWatch;
