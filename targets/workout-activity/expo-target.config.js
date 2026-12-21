/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  // Live Activities need 16.1; ActivityContent (used by the app side) needs 16.2.
  deploymentTarget: '16.2',
  frameworks: ['SwiftUI', 'ActivityKit', 'AppIntents'],
});
