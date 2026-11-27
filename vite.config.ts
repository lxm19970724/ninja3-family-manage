import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

// @ → src；SCSS 自动注入令牌与 mixin
export default defineConfig({
  plugins: [vue()],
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
