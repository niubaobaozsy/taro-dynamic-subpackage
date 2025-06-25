const webpack = require('webpack');

const PLUGIN_NAME = 'TransformBeforeCompression';

class TransformBeforeCompressionPlugin {
  constructor(opt) {
    this.opt = opt;
  }
  apply(compiler) {
    compiler.hooks.compilation.tap(PLUGIN_NAME, (compilation) => {
      compilation.hooks.afterOptimizeChunks.tap("taro-async-initlal-chunk-merge", (chunks) => {
        const chunkGraph = compilation.chunkGraph;

        const syncChunks = chunks.filter(c => c.isOnlyInitial() && ['vendors','common'].includes(c.name));

        console.log('Sync chunks info:',
          syncChunks.map(c => ({
            name: c.name,
            modules: Array.from(chunkGraph.getChunkModulesIterable(c)).map(m => m.resource)
          }))
        );

        chunks.forEach(chunk => {
          if (chunk.isOnlyInitial()) return;

          const modules = Array.from(chunkGraph.getChunkModulesIterable(chunk));

          if (chunk.getNumberOfModules() === 0) {
              compilation.chunks.delete(chunk);
              console.log(`Removed empty chunk: ${chunk.name}`);
              return;
          }
          modules.forEach(module => {
              const existingInSync = syncChunks.some(c =>
                  chunkGraph.isModuleInChunk(module, c)
              );
              if (existingInSync) {
                  chunkGraph.disconnectChunkAndModule(chunk, module);
                  syncChunks.forEach(syncChunk => {
                    if (chunkGraph.isModuleInChunk(module, syncChunk)) {
                      const asyncChunkGroup = chunk.groups?.[0];
                      const syncChunkGroup = syncChunk.groups?.[0];
                      if (asyncChunkGroup && syncChunkGroup) {
                          if (!asyncChunkGroup.getParents().includes(syncChunkGroup)) {
                              asyncChunkGroup.addParent(syncChunkGroup);
                              syncChunkGroup.addChild(asyncChunkGroup);
                          }
                      }
                    }
                  });
              }
          });
        });
      });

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
