const transformAppStylesheet  = (code, opts) => {
  const { dynamicModuleStyleCssFile, assets, env = 'weapp' } = opts;
  
  // 根据环境确定样式文件扩展名
  const styleExtension = env === 'tt' ? '.ttss' : '.wxss';

  const newStyleFiles = Object.keys(assets).filter(assetName => {
    return new RegExp(`^${dynamicModuleStyleCssFile}/.*\\${styleExtension}$`).test(assetName);
  });

  if (newStyleFiles.length === 0) return code;

  const importStatements = newStyleFiles.map(file => {
    return `@import "./${file}";`;
  }).join('\n');

  return `${importStatements}\n${code}`;
};

module.exports = {
  transformAppStylesheet,
};
