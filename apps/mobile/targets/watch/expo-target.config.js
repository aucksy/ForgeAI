/**
 * R-1166: the Apple Watch app, read by @bacons/apple-targets 5.0.0. Only a build with METTLEUP_WATCH=1 reads this file
 * (plugins/apple-watch/withAppleWatch.js). The version and the build number come from app.json.
 */
module.exports = {
  type: 'watch',
  name: 'MettleUpWatch',
  bundleIdentifier: '.watchkitapp',
  deploymentTarget: '11.0',
};
