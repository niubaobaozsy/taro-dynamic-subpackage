const {  template } = require('@babel/core');
const generator = require('@babel/generator').default;
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const types = require('@babel/types');

const webpackLoadDynamicModuleTemplateDep = `
  var loadedDynamicModules = {};
  var loadDynamicModule = function (dynamicModulePath) {
    var loadDynamicModuleFn = loadDynamicModuleFnMap[dynamicModulePath];
    return loadDynamicModuleFn ? loadDynamicModuleFn() : Promise.reject();
  };
  var promiseRetry = function (apply,retries = 6,delay = 500) {
    return apply().catch(function (error) {
      if (retries <= 0) return Promise.reject(error);
      return new Promise(function (resolve) {
          setTimeout(resolve, delay);
       })
       .then(function () {
          return promiseRetry(apply, retries - 1, delay)
       });
    })
  }
`;

const webpackLoadDynamicModuleTemplate = `
  __webpack_require__.l = function (dynamicModulePath, done, key, chunkId) {
    if (inProgress[dynamicModulePath]) {
      inProgress[dynamicModulePath].push(done);
      return;
    }

    const target = { src: dynamicModulePath };

    if (loadedDynamicModules[dynamicModulePath]) return done({ type: 'loaded', target });

    promiseRetry(function () {
      return loadDynamicModule(dynamicModulePath)
    })
    .then(function () {
      return done({ type: 'loaded', target })
    }).catch(function () {
      console.log('loadDynamicModule dynamicModulePath error', dynamicModulePath)
      return done({ type:'error', target })
    });
  };
`;

function replaceWebpackLoadScriptFn(assignmentExpressionNodePath, opts) {
  const { left, right } = assignmentExpressionNodePath.node || {};

  if (!types.isMemberExpression(left)) return;
  if (!types.isFunctionExpression(right)) return;
  if (!types.isIdentifier(left.object, { name: '__webpack_require__' })) return;
  if (!types.isIdentifier(left.property, { name: 'l' })) return;
  const isProcessed = right.params.some((item) => {
    return types.isIdentifier(item, { name: 'dynamicModulePath' });
  });

  if (isProcessed) return;

  const { assets, dynamicModulesOpt } = opts;
  // 获取所有动态模块的目录名
  const moduleDirs = Object.keys(dynamicModulesOpt).map(key => dynamicModulesOpt[key].name.split('/')[0]);

  // 收集所有动态模块目录下的资源
  const dynamicAssets = Object.keys(assets).filter((assetName) => {
    return moduleDirs.some(dir => new RegExp(`^${dir}/`).test(assetName));
  });


  const loadDynamicModuleFnMapCode = (() => {
  // 根据环境确定样式文件扩展名
  const styleExtension = opts.env === 'tt' ? '.ttss' : '.wxss';
  
  const jsCode = dynamicAssets
    .filter(asset => !asset.endsWith(styleExtension))
    .map((dynamicAsset) => {
      return `'/${dynamicAsset}':function (){ return require.async('${dynamicAsset}'); }`;
    });

  return `
    var loadDynamicModuleFnMap = {${jsCode.join(',')}};
  `;
  })();

  const templateCodeAst = template.ast(webpackLoadDynamicModuleTemplate);
  const templateCodeDepAst = template.ast(webpackLoadDynamicModuleTemplateDep);
  const loadDynamicModuleFnMapAst = template.ast(loadDynamicModuleFnMapCode);

  assignmentExpressionNodePath.replaceWith(templateCodeAst);
  assignmentExpressionNodePath.insertBefore(templateCodeDepAst);
  assignmentExpressionNodePath.insertBefore(loadDynamicModuleFnMapAst);
}

const webpackLoadDynamicModuleStylesheetTemplate = `
loadStylesheet = function () {
  return Promise.resolve();
}
`;

function replaceLoadStylesheetFn(nodePath) {
  const { id, init } = nodePath.node || {};
  if (!types.isIdentifier(id, { name: 'loadStylesheet' })) return;
  if (!types.isFunctionExpression(init)) return;
  const isProcessed = !init.params.length;
  if (isProcessed) return;
  const templateCodeAst = template.expression(webpackLoadDynamicModuleStylesheetTemplate)();
  nodePath.replaceWith(templateCodeAst);
}

function removeCreateStylesheetFn(nodePath) {
  const { id } = nodePath.node || {};
  if (!types.isIdentifier(id, { name: 'createStylesheet' })) return;
  nodePath.remove();
}

function removeFindStylesheetFn(nodePath) {
  const { id } = nodePath.node || {};
  if (!types.isIdentifier(id, { name: 'findStylesheet' })) return;
  nodePath.remove();
}

function transformWebpackRuntime(code, opts) {
  const ast = parser.parse(code);
  traverse(ast, {
    AssignmentExpression: (nodePath) => {
      replaceWebpackLoadScriptFn(nodePath, opts);
    },
    VariableDeclarator(nodePath) {
      replaceLoadStylesheetFn(nodePath);
      removeCreateStylesheetFn(nodePath);
      removeFindStylesheetFn(nodePath);
    },
  });
  return generator(ast).code;
}

module.exports = {
  transformWebpackRuntime
};
