# Taro 支持组件/npm包按需导入，动态放置分包

使用方式

```JSON
      [
        '@tencent/taro-dynamic-subpackage',
        {
          dynamicModules: [
            {
              packageName: 'dynamic-home',
              test: [/[\\/]components[\\/]home[\\/]/],
            },
            {
              packageName: 'dynamic-thumbplayer',
              test: [/[\\/]@tencent[\\/]thumbplayer-miniprogram-taro[\\/]/],
            },
          ],
          // 哪些分包样式需要放入主包
          dynamicStyleInApp: 'dynamic-thumbplayer',
          // 环境配置，支持 'weapp'（微信小程序）和 'tt'（字节跳动小程序）
          // 默认为 'weapp'
          env: 'weapp',
        },
      ],
```

组件分包使用：

```Vue
const PayAuthBlock = defineAsyncComponent(import('@/components/common/player/vip/pay-auth-block.weapp.vue'));
```

npm分包使用：

```js
let txvContext: any;
const getTxvContext = async () => {
  const module = await import('@tencent/thumbplayer-miniprogram-taro');
  txvContext = module.default || module;
};
getTxvContext();
```
