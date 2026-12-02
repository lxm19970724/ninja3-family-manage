import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createRequire } from 'node:module'
import { resolve } from 'path'

// vite-plugin-cesium 的 CJS 入口导出为 { default: fn }，用 createRequire 取默认函数
const require = createRequire(import.meta.url)
const cesiumModule = require('vite-plugin-cesium') as { default: (opts?: Record<string, unknown>) => import('vite').Plugin }
const cesium = cesiumModule.default

// @ → src；SCSS 自动注入令牌与 mixin
// cesium 插件：dev 下代理 Cesium 静态资源、注入 widgets.css；build 下 external 全局 Cesium 并拷贝资源
export default defineConfig({
  plugins: [vue(), cesium()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  // 开发环境把 /api 代理到家族后端（8081），生产由 Nginx 等网关转发
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8081',
        changeOrigin: true,
      },
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        charset: false,
        additionalData: `
          @use "@/assets/scss/_tokens.scss";
          @use "@/assets/scss/_mixins.scss";
        `,
      },
    },
  },
})
