/**
 * layout store —— 布局相关状态（侧栏折叠 + 顶栏搜索词）。
 * 家族端菜单依赖角色，仍由 session.getMenu 提供；此处只承载外壳状态。
 */
import { reactive } from 'vue'

export interface LayoutState {
  collapsed: boolean
  searchKeyword: string
}

const COLLAPSE_KEY = 'family_sidebar_collapsed'

const state = reactive<LayoutState>({
  collapsed: localStorage.getItem(COLLAPSE_KEY) === '1',
  searchKeyword: '',
})

export function useLayout(): LayoutState {
  return state
}

export function toggleSidebar(): void {
  state.collapsed = !state.collapsed
  try {
    localStorage.setItem(COLLAPSE_KEY, state.collapsed ? '1' : '0')
  } catch {
    // 隐私模式下忽略持久化失败
  }
}
