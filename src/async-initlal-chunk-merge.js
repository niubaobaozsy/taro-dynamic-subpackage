const PLUGIN_NAME = 'AsyncInitialChunkMergePlugin';

/**
 * 异步 chunk 和 initial chunk 合并插件
 * 用于处理 webpack5 中异步 chunk 和同步 chunk 之间的模块关系
 */
class AsyncInitialChunkMergePlugin {
  constructor(opt) {
    this.opt = opt || {};
  }

  apply(compiler) {
    compiler.hooks.compilation.tap(PLUGIN_NAME, (compilation) => {
      compilation.hooks.afterOptimizeChunks.tap("taro-async-initlal-chunk-merge", (chunks) => {
        const chunkGraph = compilation.chunkGraph;

        // 获取同步 chunks（vendors 和 common）
        const syncChunks = chunks.filter(c => c.isOnlyInitial() && ['vendors','common'].includes(c.name));

        chunks.forEach(chunk => {
          // 跳过同步 chunk
          if (chunk.isOnlyInitial()) return;

          const modules = Array.from(chunkGraph.getChunkModulesIterable(chunk));

          // 删除空 chunk
          if (chunk.getNumberOfModules() === 0) {
              compilation.chunks.delete(chunk);
              console.log(`Removed empty chunk: ${chunk.name}`);
              return;
          }

          // 处理异步 chunk 中的模块
          modules.forEach(module => {
              // 检查模块是否已存在于同步 chunk 中
              const existingInSync = syncChunks.some(c =>
                  chunkGraph.isModuleInChunk(module, c)
              );

              if (existingInSync) {
                  // 从异步 chunk 中移除该模块
                  chunkGraph.disconnectChunkAndModule(chunk, module);

                  // 建立异步 chunk 与同步 chunk 之间的依赖关系
                  syncChunks.forEach(syncChunk => {
                    if (chunkGraph.isModuleInChunk(module, syncChunk)) {
                      const asyncChunkGroup = chunk.groups?.[0];
                      const syncChunkGroup = syncChunk.groups?.[0];

                      if (asyncChunkGroup && syncChunkGroup) {
                          // 确保不重复添加父子关系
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
    });
  }
}

module.exports = {
  AsyncInitialChunkMergePlugin,
  PLUGIN_NAME
};

