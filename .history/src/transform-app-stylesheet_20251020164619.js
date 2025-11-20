const transformAppStylesheet  = (code, opts) => {
  const { dynamicModuleStyleCssFile, assets, suffix } = opts;
  

  const newStyleFiles = Object.keys(assets).filter(assetName => {
    return new RegExp(`^${dynamicModuleStyleCssFile}/.*\\${suffix}$`).test(assetName);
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
