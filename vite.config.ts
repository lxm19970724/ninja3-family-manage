import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

// 三端统一：@ → src；SCSS 自动注入令牌与 mixin。
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        charset: false,
        additionalData: `
          @import "@/assets/scss/_tokens.scss";
          @import "@/assets/scss/_mixins.scss";
        `,
      },
    },
  },
})
