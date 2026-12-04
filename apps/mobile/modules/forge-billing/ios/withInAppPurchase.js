/**
 * R-899 (design section 2 item 12, section 13 O6): the In-App Purchase capability for the iPhone app, from app config.
 * apps/mobile/ios is never kept in the repo (`expo prebuild --platform ios --clean` makes it on every build), so the
 * capability cannot be a hand edit there. On iPhone, In-App Purchase has no entitlement key: Xcode records the
 * capability as SystemCapabilities "com.apple.InAppPurchase" on the app target, which this plugin writes.
 * Android is not touched.
 */
const { withXcodeProject } = require('expo/config-plugins');

function withInAppPurchase(config) {
  return withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const target = project.getFirstTarget();
    const root = project.getFirstProject();
    if (!target || !root) return cfg;
    const attributes = root.firstProject.attributes || (root.firstProject.attributes = {});
    const all = attributes.TargetAttributes || (attributes.TargetAttributes = {});
    const mine = all[target.uuid] || (all[target.uuid] = {});
    mine.SystemCapabilities = {
      ...(mine.SystemCapabilities || {}),
      'com.apple.InAppPurchase': { enabled: 1 },
    };
    return cfg;
  });
}

module.exports = withInAppPurchase;
