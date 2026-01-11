const webpack = require('webpack');

const PLUGIN_NAME = 'TransformBeforeCompression';

class TransformBeforeCompressionPlugin {
  constructor(opt) {
    this.opt = opt;
  }
  apply(compiler) {
    compiler.hooks.compilation.tap(PLUGIN_NAME, (compilation) => {
      const stage = webpack.Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE; // 在压缩阶段前处理

      compilation.hooks.processAssets.tap({
        name: PLUGIN_NAME,
        stage
      }, (assets) => {
        const { test, transform } = this.opt;
        const assetNames = Object.keys(assets);

        assetNames.forEach((assetName) => {
          if (test && !test.test(assetName)) return;

          const source = assets[assetName].source();
          const transformResult = transform({
            assetName,
            source,
            assets
          });

          compilation.updateAsset(
            assetName,
            new webpack.sources.RawSource(transformResult)
          );
        });
      });
    });
  }
}

module.exports = {
  TransformBeforeCompressionPlugin,
  PLUGIN_NAME
};
