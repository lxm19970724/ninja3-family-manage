/** 鉴权与权限守卫：未登录 → /login；无权限 → /lock/:pageId；地区未录入 → 全局弹窗接管 */
import type { Router } from 'vue-router'
import type { PageId } from '@/types'
import { can, isRegionRequired, refreshRegionStatus, useSession } from '@/stores/session'

export function installGuard(router: Router): void {
  // 并发跳转共用一次 /auth/me 校准，避免重复请求；失败不阻断路由，由后端硬拦截兜底
  let regionCheck: Promise<void> | null = null
  function ensureRegionStatus(): Promise<void> {
    if (!regionCheck) {
      regionCheck = refreshRegionStatus()
        .catch(() => undefined)
        .finally(() => { regionCheck = null })
    }
    return regionCheck
  }

  router.beforeEach(async (to) => {
    if (to.meta.public === true) return true
    const session = useSession()
    if (!session.authed) return { name: 'Login' }

    // /auth/me 是后端地区拦截白名单接口：每次跳转前以它校准地区完成态，
    // 保证手输 URL / 刷新 / 跨页跳转都无法绕过强制录入弹窗。
    await ensureRegionStatus()
    if (!session.authed) return { name: 'Login' }

    const pageId = to.meta.pageId as PageId | undefined
    if (pageId && !can(pageId, session) && !isRegionRequired()) {
      return { name: 'Lock', params: { pageId } }
    }
    return true
  })
}
