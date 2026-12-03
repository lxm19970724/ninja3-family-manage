/**
 * 会话与权限（规范源 · 家族端）。
 * ACCESS 表是权限的唯一事实源：路由守卫、侧栏菜单、lockView、写操作共用 can()。
 * 登录、角色、租户 ID 均以后端返回为准；JWT 由 api/token 管理。
 */
import { reactive } from 'vue'
import type { AppMode, AppSession, FamilyRole, MenuGroup, PageId, Role } from '@/types'
import { ACCOUNT_ROLE_MAP, TENANT_PLATFORM_ACCOUNT } from '@/constants'
import { login as apiLogin, fetchMe, logout as apiLogout } from '@/api/auth'
import type { MeResult } from '@/api/auth'
import { API_EVENT } from '@/api/http'
import { getToken, parseToken, clearToken, hasToken } from '@/api/token'
import { useDemo, refreshDemo, clearDemo, setDataScopeRole } from './demo'

const APP_MODE: AppMode = 'family'

export const TOKEN_KEY = 'family_jwt_token'
export const REMEMBER_KEY = 'family_remember'

/** 角色—页面权限矩阵（PRD 3.4） */
export const ACCESS: Record<Role, PageId[]> = {
  dev: ['dev-overview', 'dev-tenants', 'dev-new', 'dev-billing', 'dev-accounts', 'dev-log', 'dev-settings'],
  // 租户管理员：家族管理（成员建档 + 家族身份任命）
  admin: ['leader-appoint'],
  leader: ['dashboard', 'members', 'changes', 'abyss', 'records', 'points', 'rules', 'rewards', 'redemptions', 'approvals', 'content', 'subscription', 'settings', 'audit', 'my-moments', 'my-profile', 'mobile'],
  vice: ['dashboard', 'members', 'changes', 'abyss', 'records', 'points', 'rules', 'rewards', 'redemptions', 'approvals', 'content', 'subscription', 'settings', 'audit', 'my-moments', 'my-profile', 'mobile'],
  elder: ['dashboard', 'members', 'changes', 'abyss', 'records', 'points', 'rules', 'rewards', 'redemptions', 'approvals', 'content', 'my-moments', 'my-profile', 'mobile'],
  member: ['my-overview', 'my-records', 'my-points', 'my-shop', 'my-requests', 'my-notices', 'my-moments', 'my-profile', 'my-team', 'mobile'],
}

export const ALL_ROLES: Role[] = ['dev', 'admin', 'leader', 'vice', 'elder', 'member']
export const FAMILY_ROLES: Role[] = ['admin', 'leader', 'vice', 'elder', 'member']
export const ROLE_LABEL: Record<Role, string> = {
  dev: '平台管理员', admin: '租户管理员', leader: '族长', vice: '副族长', elder: '长老', member: '成员',
}

/** 积分管理页：族长/副族长/长老默认可用（手动加减分、积分变更记录），仅分发账号拦截 */
const POINTS_PAGE = 'points' as PageId
/** 其余积分类页面：受「开放兑换权限的角色」开关约束 */
const POINT_PAGES = new Set<PageId>(['rewards', 'redemptions', 'my-points', 'my-shop', 'my-requests'])
const POINT_RELATED_PAGES = new Set<PageId>([POINTS_PAGE, 'approvals', ...POINT_PAGES])
export const POINT_CONFIG_ROLES: FamilyRole[] = ['leader', 'vice', 'elder']

/** 统一权限判断：角色矩阵 + 分发账号拦截 + 家族自定义兑换权限 */
export function can(pageId: PageId, session: AppSession = useSession()): boolean {
  if (!session.authed) return false
  // 先按角色矩阵判定：族长/副族长/长老的 ACCESS 不含「我的积分/兑换商城/我的申请」，
  // 他们是积分分发方，不能出现成员侧自兑入口；这一步与后端 PermissionService 顺序一致。
  if (!ACCESS[session.role]?.includes(pageId)) return false
  if (POINT_RELATED_PAGES.has(pageId)) {
    const permissions = useDemo().tenant.permissions
    // 平台分发账号权限不变：一律不碰积分/兑换
    if (permissions.distributedAccounts.includes(session.account)) return false
    // 兑换/成员侧页面仍需家族显式授权；积分管理页默认开放
    if (POINT_PAGES.has(pageId) && POINT_CONFIG_ROLES.includes(session.role as FamilyRole)) {
      return permissions.pointRoles.includes(session.role as FamilyRole)
    }
  }
  return true
}

/** 任命权限：租户管理员可设置任意家族身份；家族内部按管理层级逐级授权 */
export function appointableRoles(role: Role): Role[] {
  if (role === 'admin') return ['leader', 'vice', 'elder', 'member']
  if (role === 'leader') return ['vice', 'elder', 'member']
  if (role === 'vice') return ['elder', 'member']
  if (role === 'elder') return ['member']
  return []
}

/** 账号 → 角色（仅展示兜底；登录后以后端返回为准） */
export function resolveRole(account: string): Role {
  if (APP_MODE === 'dev') return 'dev'
  if (account === TENANT_PLATFORM_ACCOUNT) return 'admin'
  return ACCOUNT_ROLE_MAP[account] ?? 'member'
}

export function homePathOf(role: Role): string {
  if (APP_MODE === 'dev') return '/dev-overview'
  if (role === 'admin') return '/leader-appoint'
  if (role === 'leader' || role === 'vice' || role === 'elder') return '/dashboard'
  if (role === 'member') return '/my-overview'
  return '/login'
}

export function saveRemember(account: string, password: string): void {
  try { localStorage.setItem(REMEMBER_KEY, JSON.stringify({ account, password })) } catch { /* 忽略 */ }
}

export function loadRemember(): { account: string; password: string } | null {
  try {
    const raw = localStorage.getItem(REMEMBER_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { account?: string; password?: string }
    return { account: parsed.account ?? '', password: parsed.password ?? '' }
  } catch {
    return null
  }
}

export function clearRemember(): void {
  try { localStorage.removeItem(REMEMBER_KEY) } catch { /* 忽略 */ }
}

/** 从 JWT 恢复会话（刷新页面时，权威信息随后由 /auth/me 校准） */
function restoreFromToken(): Partial<AppSession> | null {
  if (!hasToken()) return null
  const payload = parseToken(getToken())
  if (!payload?.sub) return null
  return {
    authed: true,
    account: payload.sub,
    role: (payload.role as Role) ?? resolveRole(payload.sub),
    identity: typeof payload.identity === 'string' ? payload.identity : undefined,
    familyName: typeof payload.familyName === 'string' ? payload.familyName : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
    avatar: typeof payload.avatar === 'string' ? payload.avatar : undefined,
    tenantId: payload.tenantId ?? 'T001',
  }
}

const restored = restoreFromToken()
const session = reactive<AppSession>({
  authed: restored?.authed ?? false,
  role: restored?.role ?? 'member',
  identity: restored?.identity,
  familyName: restored?.familyName,
  name: restored?.name,
  avatar: restored?.avatar,
  tenantId: restored?.tenantId ?? 'T001',
  account: restored?.account ?? '',
  // JWT 不含地区信息：刷新后由 /auth/me 权威覆盖，默认未完成以防绕过
  regionCompleted: false,
  distributedAccount: false,
  regionRequired: false,
})

export function useSession(): AppSession {
  return session
}

/** 后端权威地区状态 → 会话（登录响应与 /auth/me 都会带这三个字段） */
export function applyRegionStatus(status: {
  regionCompleted?: boolean
  distributedAccount?: boolean
  regionRequired?: boolean
}): void {
  session.regionCompleted = status.regionCompleted === true
  session.distributedAccount = status.distributedAccount === true
  // 后端未下发该字段时保持原值，兼容旧后端；一旦明确返回 true 即强制
  if (typeof status.regionRequired === 'boolean') {
    session.regionRequired = status.regionRequired
  }
}

/** 地区录入是否强制：以后端权威判定为准，防止前端名单不一致造成绕过 */
export function isRegionRequired(): boolean {
  return session.authed && session.regionRequired === true
}

/** 头像保存后立即同步顶栏头像（无需重新登录） */
export function applyMyAvatar(avatar?: string): void {
  session.avatar = avatar || undefined
}

/** 地区录入成功后立即解除拦截（无需重新登录） */
export function markRegionCompleted(): void {
  session.regionCompleted = true
  session.regionRequired = false
}

/** 刷新后以 /auth/me 为准同步地区状态（路由守卫调用，保证弹窗不漏） */
export async function refreshRegionStatus(): Promise<void> {
  if (!hasToken()) return
  const me = await fetchMe()
  applyRegionStatus(me)
}

/** 把 /auth/me 的权威信息写入会话（登录恢复与地区状态同步共用） */
function applyMe(me: MeResult): void {
  session.authed = true
  session.account = me.account
  session.role = me.role
  session.identity = me.identity || undefined
  session.familyName = me.familyName || undefined
  session.name = me.name || undefined
  session.avatar = me.avatar || undefined
  session.tenantId = me.tenantId
  setDataScopeRole(me.role)
  applyRegionStatus(me)
}

/** 真实登录：调后端 → 写入会话 → 拉取业务数据 */
export async function login(account: string, password: string): Promise<{ role: Role; homePath: string; message?: string }> {
  const result = await apiLogin(account, password)
  session.authed = true
  session.account = result.account
  session.role = result.role
  session.identity = result.identity || undefined
  session.familyName = result.familyName || undefined
  session.name = result.name || undefined
  session.avatar = result.avatar || undefined
  session.tenantId = result.tenantId
  setDataScopeRole(result.role)
  applyRegionStatus(result)
  // 未录入地区时业务接口会被后端拦截：不预加载，录入完成后由全局弹窗触发加载
  if (!isRegionRequired()) await refreshDemo(result.role)
  return {
    role: result.role,
    homePath: result.homePath || homePathOf(result.role),
    message: isRegionRequired() ? '请先录入所在地区后再使用系统' : undefined,
  }
}

/** 刷新后异步校准会话（用 /auth/me 覆盖 token 快照并加载数据） */
export async function restoreSession(): Promise<boolean> {
  if (!hasToken()) return false
  try {
    const me = await fetchMe()
    applyMe(me)
    if (!isRegionRequired()) await refreshDemo(me.role)
    return true
  } catch {
    clearToken()
    session.authed = false
    return false
  }
}

/** 演示专用角色切换（仅本地覆盖，用于预览不同角色菜单；不改动后端数据） */
export function switchRole(role: Role): void {
  session.role = role
  session.identity = ROLE_LABEL[role]
}

/** 退出登录 */
export async function logout(): Promise<void> {
  try {
    await apiLogout()
  } catch {
    // 忽略后端退出失败
  }
  clearToken()
  clearDemo()
  session.authed = false
  session.account = ''
  session.role = 'member'
  session.identity = undefined
  session.familyName = undefined
  session.name = undefined
  session.avatar = undefined
  session.tenantId = 'T001'
  session.regionCompleted = false
  session.distributedAccount = false
  session.regionRequired = false
  setDataScopeRole('leader')
}

/** 安装全局响应事件监听（套餐到期 / 401），由 main.ts 调用一次 */
export function installApiEventHandlers(onExpired?: (message: string) => void): void {
  window.addEventListener(API_EVENT.EXPIRED, (event) => {
    const message = (event as CustomEvent<string>).detail || '套餐已到期，请联系家族续费后登录'
    onExpired?.(message)
    clearToken()
    clearDemo()
    session.authed = false
  })
  window.addEventListener(API_EVENT.UNAUTHORIZED, () => {
    clearToken()
    clearDemo()
    session.authed = false
  })
  // 后端业务接口返回 4282 时强制接管，避免任何路径绕过地区录入
  window.addEventListener(API_EVENT.REGION_REQUIRED, () => {
    session.regionRequired = true
  })
}

/** 顶层菜单 */
export function getMenu(role: Role): MenuGroup[] {
  const groups: MenuGroup[] = [
    {
      label: '平台运营',
      items: [
        { id: 'dev-overview', name: '运营总览', icon: 'dashboard' },
        { id: 'dev-tenants', name: '租户列表', icon: 'team' },
        { id: 'dev-new', name: '新建租户', icon: 'plus' },
        { id: 'dev-billing', name: '套餐与续费', icon: 'wallet' },
        { id: 'dev-accounts', name: '账号分发', icon: 'user' },
        { id: 'dev-log', name: '登录审计', icon: 'file' },
        { id: 'dev-settings', name: '平台设置', icon: 'setting' },
      ],
    },
    {
      label: '家族运营',
      items: [
        { id: 'dashboard', name: '数据总览', icon: 'dashboard' },
        { id: 'members', name: '成员管理', icon: 'team' },
        { id: 'changes', name: '成员变动', icon: 'swap' },
        { id: 'abyss', name: '深渊排班', icon: 'calendar' },
        { id: 'records', name: '深渊战报', icon: 'file' },
        { id: 'points', name: '积分管理', icon: 'star' },
        { id: 'rules', name: '积分规则', icon: 'setting' },
        { id: 'rewards', name: '兑换物品', icon: 'gift' },
        { id: 'approvals', name: '审批管理', icon: 'audit', badge: 'approval' },
        { id: 'content', name: '公告与动态', icon: 'notice', badge: 'content' },
        { id: 'subscription', name: '订阅与续费', icon: 'wallet' },
        { id: 'settings', name: '家族设置', icon: 'setting' },
        { id: 'audit', name: '权限与审计', icon: 'audit' },
      ],
    },
    {
      label: '管理员',
      items: [
        { id: 'leader-appoint', name: '家族管理', icon: 'user' },
        { id: 'admin-home', name: '管理员工作台', icon: 'dashboard' },
        { id: 'admin-settings', name: '管理员设置', icon: 'setting' },
      ],
    },
    {
      label: '我的空间',
      items: [
        { id: 'my-overview', name: '数据总览', icon: 'dashboard' },
        { id: 'my-records', name: '我的战报', icon: 'file' },
        { id: 'my-points', name: '我的积分', icon: 'star' },
        { id: 'my-shop', name: '兑换商城', icon: 'gift' },
        { id: 'my-requests', name: '我的申请', icon: 'audit', badge: 'myPending' },
        { id: 'my-notices', name: '家族公告', icon: 'notice' },
        { id: 'my-moments', name: '家族动态', icon: 'team' },
        // 个人中心只从顶栏头像下拉进入，不在左侧导航展示
        { id: 'my-team', name: '我的队伍', icon: 'team' },
      ],
    },
  ]

  return groups
    .map((group) => ({ label: group.label, items: group.items.filter((item) => can(item.id, { ...session, role })) }))
    .filter((group) => group.items.length > 0)
}
