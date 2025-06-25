const commonjs = require('@rollup/plugin-commonjs')
const { nodeResolve } = require('@rollup/plugin-node-resolve')
const terser = require('@rollup/plugin-terser')

module.exports = {
  input: 'src/index.js',
  output: [
    {
      file: 'dist/index.cjs.js',
      format: 'cjs',
      exports: 'auto'
    },
    {
      file: 'dist/index.esm.js',
      format: 'esm'
    }
  ],
  plugins: [
    nodeResolve({
      preferBuiltins: true, // 确保不会意外解析 node_modules
      exportConditions: ['node'] // 明确 Node.js 解析模式
    }),
    commonjs(),
    terser()
  ],
  external: [
    'webpack',
    'webpack-sources',
    '@babel/core',
    '@babel/generator',
    '@babel/traverse',
    '@babel/types',
    '@babel/parser'
  ]
}
