/** R-1165 probe: read by @bacons/apple-targets 5.0.0 (its build/config.d.ts lists the keys). */
module.exports = {
  type: 'watch',
  name: 'MettleUpWatch',
  bundleIdentifier: '.watchkitapp',
  deploymentTarget: '11.0',
  entitlements: { 'com.apple.developer.healthkit': true },
};
