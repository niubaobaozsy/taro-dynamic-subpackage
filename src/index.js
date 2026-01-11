const { RawSource } = require('webpack-sources');
const { transformAppStylesheet } = require('./transform-app-stylesheet');
const { TransformBeforeCompressionPlugin, PLUGIN_NAME} = require('./transform-before-compression-plugin');
const { AsyncInitialChunkMergePlugin } = require('./async-initlal-chunk-merge');
const { transformWebpackRuntime } = require('./transform-webpack-runtime');

// 根据环境获取文件扩展名
function getFileExtensions(env) {
    if (env === 'tt') {
        return {
            style: '.ttss',
            template: '.ttml',
            config: '.json'
        };
    }
    // 默认 weapp
    return {
        style: '.wxss',
        template: '.wxml',
        config: '.json'
    };
}

// 默认配置
const dynamicPackOptsDefaultOpt = {
    dynamicModuleJsDir: 'dynamic-common',
    dynamicModuleStyleCssFile: 'dynamic-style',
    env: 'weapp', // 支持 weapp 和 tt
};

function initOpts(opts){
  const { dynamicModules, dynamicStyleInApp } = opts || {}

  const dynamicModulesOpt = dynamicModules.reduce((acc, curr) => {
    acc[curr.packageName] = {
      name: `${curr.packageName}/index`,
      chunks: 'async',
      test: (module) => {
        if(!module.resource) return false
        const resourcePath = module.resource.split('?')[0];
        return  curr.test.some(regex => regex.test(resourcePath));
      },
      priority: 20,
      enforce: true,
      reuseExistingChunk: true
    };
    return acc;
  }, {});
  dynamicModulesOpt['dynamic-common'] = {
    name: `dynamic-common/index`,
    chunks: 'async',
    test: (module) => {
      const isCss = module.type === 'css/mini-extract';
      if(isCss) return false;
      if(!module.resource) return true;
      const resourcePath = module.resource.split('?')[0];
      const isOtherDynamicModule = dynamicModules.some(m =>
        m.test.some(regex => regex.test(resourcePath))
      );
      return !isOtherDynamicModule
    },
    enforce: true,
    priority: 15,
    reuseExistingChunk: true
  };
  const cssCacheGroups = dynamicModules.reduce((groups, module) => {
    groups[`${module.packageName}-css`] = {
      name:  dynamicStyleInApp?.includes(module.packageName) ? `dynamic-style/${module.packageName}` : `${module.packageName}/style`, // 输出路径：dynamic-vip/style.css
      chunks: 'async',
      test: (m) => {
        const isCss = m.type === 'css/mini-extract';
        return module.test.some(regex => regex.test(m.identifier())) && isCss;
      },
      enforce: true,
      priority: 30,
      reuseExistingChunk: true
    };
    return groups;
  }, {});
  cssCacheGroups['dynamic-common-css'] = {
    name: dynamicStyleInApp?.includes('dynamic-common') ? `dynamic-style/dynamic-common` : `dynamic-common/style`,
    chunks: 'async',
    test: (module) => {
      const isCss = module.type === 'css/mini-extract';
      const isOtherDynamicModule = dynamicModules.some(m =>
        m.test.some(regex => regex.test(module.identifier()))
      );
      return !isOtherDynamicModule && isCss
    },
    enforce: true,
    priority: 25,
    reuseExistingChunk: true
  };

  return {
    dynamicModulesOpt,
    cssCacheGroups
  };
}

module.exports = function(ctx, pluginOpts) {
    const finalOpts = {...dynamicPackOptsDefaultOpt, ...pluginOpts, ...initOpts(pluginOpts)};
    const { dynamicModulesOpt, cssCacheGroups, dynamicStyleInApp, env } = finalOpts;
    const fileExtensions = getFileExtensions(env);

    ctx.modifyWebpackChain(({ chain }) => {
        chain.optimization.set('moduleIds', 'deterministic').merge({
            splitChunks: {
                cacheGroups: {
                    common: {
                        name: 'common',
                        minChunks: 2,
                        chunks: 'initial',
                        priority: 25,
                        enforce: true,
                        reuseExistingChunk: true,
                    },
                    vendors: {
                        name: 'vendors',
                        minChunks: 2,
                        chunks: 'initial',
                        test: (module) =>{
                          return /[\\/]node_modules[\\/]/.test(module.resource);
                        },
                        priority: 30,
                        reuseExistingChunk: true,
                        enforce: true,
                    },
                    // ...cacheGroupsMerge,
                    ...dynamicModulesOpt, 
                    ...cssCacheGroups
                },
            },
        });

        // 添加异步 chunk 和 initial chunk 合并插件
        chain.plugin('AsyncInitialChunkMergePlugin').use(AsyncInitialChunkMergePlugin);

        const appStylePattern = env === 'tt' ? /^app\.ttss$/ : /^app\.wxss$/;
        chain.plugin(PLUGIN_NAME).use(TransformBeforeCompressionPlugin, [{
            test: new RegExp(`^(runtime\\.js|app\\.${env === 'tt' ? 'ttss' : 'wxss'})$`),
            transform: (opt) => {
                const { source, assetName, assets } = opt;
                const transformOpts = {...finalOpts, assets, suffix: fileExtensions.style};
                if (appStylePattern.test(assetName)) {
                    return transformAppStylesheet(source.toString(), transformOpts);
                }
                if (/^runtime\.js$/.test(assetName)) {
                    return transformWebpackRuntime(source.toString(), transformOpts);
                }
                return source;
            },
        }]);
    });

    ctx.modifyBuildAssets(({ assets }) => {
      Object.keys(dynamicModulesOpt).forEach(moduleName => {
        const dynamicBasePath = `${moduleName}/index/index`;
        
        // 只有在 weapp 环境下才生成空包文件
        if (env === 'weapp') {
          if (!assets[`${dynamicBasePath}.js`]) {
              assets[`${dynamicBasePath}.js`] = new RawSource("Page({});");
          }
          if (!assets[`${dynamicBasePath}.json`]) {
              assets[`${dynamicBasePath}.json`] = new RawSource("{}");
          }
          if (!assets[`${dynamicBasePath}${fileExtensions.template}`]) {
              assets[`${dynamicBasePath}${fileExtensions.template}`] = new RawSource("<view></view>");
          }
          if (!dynamicStyleInApp.includes(moduleName)) {
            const stylePath = `${moduleName}/style${fileExtensions.style}`;
            if (assets[stylePath]) {
              const componentBase = `${moduleName}/sub-component/sub-component`;
              assets[`${componentBase}.js`] = new RawSource(`Component({
                options: {
                  styleIsolation: 'shared'
                }
              });`);
              assets[`${componentBase}.json`] = new RawSource("{}");
              assets[`${componentBase}${fileExtensions.template}`] = new RawSource("<block></block>");
              assets[`${componentBase}${fileExtensions.style}`] = new RawSource(`@import '../style${fileExtensions.style}';`);
            }
          }
        }
      });

      const curAppJSON = assets['app.json'];
      if (!curAppJSON) return;

      const curAppJSONContent = JSON.parse(curAppJSON.source());
      const { resolveAlias = {}, subPackages = [] } = curAppJSONContent;

      const dynamicPackagesConfigs = Object.keys(dynamicModulesOpt).map(moduleName => {
        if (env === 'tt') {
          return {
            root: moduleName,
            pages: [],
            common: true  // 抖音小程序通用分包
          };
        }
        return {
          root: moduleName,
          pages: ["index/index"]
        };
      });


      const newResolveAlias = Object.keys(dynamicModulesOpt).reduce((acc, moduleName) => {
          acc[`${moduleName}/*`] = `/${moduleName}/*`;
          return acc;
      }, {...resolveAlias});

      const newAppJSONContent = {
          ...curAppJSONContent,
          subPackages: [...subPackages, ...dynamicPackagesConfigs],
          resolveAlias: newResolveAlias,
      };

      if (newAppJSONContent.preloadRule && env === 'weapp') {
        Object.entries(newAppJSONContent.preloadRule).forEach(([pagePath, rule]) => {
          (rule.packages || []).reverse().forEach(pkgName => {
            if (pkgName.startsWith('dynamic-') && assets[`${pkgName}/sub-component/sub-component.js`] && !dynamicStyleInApp.includes(pkgName)) {
              const pageJsonPath = `${pagePath}.json`;
              const pageTemplatePath = `${pagePath}${fileExtensions.template}`;

              // 处理页面JSON
              const pageJson = assets[pageJsonPath] ?
                JSON.parse(assets[pageJsonPath].source()) :
                { usingComponents: {}, componentPlaceholder: {} };

              // 添加组件引用
              pageJson.usingComponents = pageJson.usingComponents || {};
              pageJson.usingComponents[pkgName] = `/${pkgName}/sub-component/sub-component`;

              // 添加占位符
              pageJson.componentPlaceholder = pageJson.componentPlaceholder || {};
              pageJson.componentPlaceholder[pkgName] = "view";

              assets[pageJsonPath] = new RawSource(JSON.stringify(pageJson, null, 2));

              // 处理页面模板文件
              if (assets[pageTemplatePath]) {
                const templateContent = assets[pageTemplatePath].source();
                assets[pageTemplatePath] = new RawSource(`<${pkgName}></${pkgName}>\n${templateContent}`);
              }
            }
          });
        });
      }

      assets['app.json'] = new RawSource(JSON.stringify(newAppJSONContent, null, 2));
  });
};
