/**
 * R-1166: the Apple Watch app, read by @bacons/apple-targets 5.0.0. Only a build with METTLEUP_WATCH=1 reads this file
 * (plugins/apple-watch/withAppleWatch.js). The version and the build number come from app.json.
 * `icon` is the picture of the phone app (app.json), its path from this folder. When the package cannot make the icon it
 * only warns, so apple-watch.yml looks into the built app.
 */
module.exports = {
  type: 'watch',
  name: 'MettleUpWatch',
  icon: '../../assets/images/icon.png',
  bundleIdentifier: '.watchkitapp',
  deploymentTarget: '11.0',
};
