const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('glb');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // Fiber's native entry calls require('three'). Three's CommonJS shim calls
  // Node's process.emitWarning, which isn't available on Hermes.
  const resolution = moduleName === 'three' ? { ...context, isESMImport: true } : context;
  return context.resolveRequest(resolution, moduleName, platform);
};
module.exports = config;
