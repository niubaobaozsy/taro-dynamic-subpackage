const transformAppStylesheet  = (code, opts) => {
  const { dynamicModuleStyleCssFile, assets } = opts;

  const newWxssFiles = Object.keys(assets).filter(assetName => {
    return new RegExp(`^${dynamicModuleStyleCssFile}/.*\\.wxss$`).test(assetName);
  });

  if (newWxssFiles.length === 0) return code;

  const importStatements = newWxssFiles.map(file => {
    return `@import "./${file}";`;
  }).join('\n');

  return `${importStatements}\n${code}`;
};

module.exports = {
  transformAppStylesheet,
};
