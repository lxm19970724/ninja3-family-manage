/*
 * @Author: lixuming
 * @Date: 2026-11-18 09:16:58
 * @LastEditors: lixuming 1493311067@qq.com
 * @LastEditTime: 2026-11-18 11:15:32
 * @Description: 
 * @FilePath: \dream-center-family-manage\src\main.ts
 */
import { createApp } from 'vue'
import '@/assets/scss/index.scss'
import App from './App.vue'
import router from './router'
import { installApiEventHandlers, restoreSession } from '@/stores/session'

// 使用antd
import useAntd from './ant-design-vue'

/** 套餐到期统一提示：跳订阅页由登录页/路由守卫处理，这里只清除会话 */
installApiEventHandlers()

// 刷新页面后用后端 /auth/me 校准会话并加载业务数据（不阻塞首屏挂载）
void restoreSession()

const app = createApp(App)
useAntd(app)
app.use(router)
app.mount('#app')
