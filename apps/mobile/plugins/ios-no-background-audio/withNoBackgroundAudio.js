/**
 * R-716 (Apple basics): iPhone only. Takes 'audio' out of UIBackgroundModes in the iPhone Info.plist.
 *
 * expo-audio's own plugin lists 'audio' by default, but MettleUp never plays sound in the background
 * (workoutSounds.audioModeFor: shouldPlayInBackground false). The rest-over sound when the app is away comes from
 * a scheduled notification (R-720, proven on the iPhone simulator), not from background audio. Apple's review
 * (guideline 2.5.4) refuses a background mode the app does not use.
 *
 * Listed FIRST in app.json's plugins: config mods run last-listed first, so this runs after expo-audio.
 * Android is not touched (its manifest keeps the expo-audio defaults).
 */
const { withInfoPlist } = require('expo/config-plugins');

function withNoBackgroundAudio(config) {
  return withInfoPlist(config, (cfg) => {
    const modes = cfg.modResults.UIBackgroundModes;
    if (Array.isArray(modes)) {
      const kept = modes.filter((m) => m !== 'audio');
      if (kept.length > 0) cfg.modResults.UIBackgroundModes = kept;
      else delete cfg.modResults.UIBackgroundModes;
    }
    return cfg;
  });
}

module.exports = withNoBackgroundAudio;
