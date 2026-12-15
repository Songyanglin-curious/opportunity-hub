import { defineConfig } from 'vite'

export default defineConfig({
  publicDir: '静态',
  build: {
    target: 'es2022',
    rolldownOptions: {
      // 文档保留中文图名，构建产物沿用本地服务的 ASCII 静态资源路径。
      output: {
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith('.svg'))
            ? 'assets/guide-[hash][extname]'
            : 'assets/[name]-[hash][extname]',
      },
      onLog(level, log, forward) {
        // 页面只在浏览器渲染，仅降低这两个图标模块的客户端边界提示。
        const clientIcon =
          log.code === 'MODULE_LEVEL_DIRECTIVE' &&
          log.message.includes('"use client"') &&
          /\/node_modules\/lucide-react\/dist\/esm\/(Icon|context)\.mjs$/.test(log.id?.replaceAll('\\', '/') ?? '')
        forward(clientIcon ? 'debug' : level, log)
      },
    },
  },
})
