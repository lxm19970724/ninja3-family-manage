import { createRouter, createWebHistory } from 'vue-router'
import routes from './routes'
import { installGuard } from './guard'

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

installGuard(router)

/** 导航兜底：懒加载页面失败时显式报错，避免静默停留在登录页 */
router.onError((error) => {
  console.error('[router] 页面加载失败', error)
})

export default router
