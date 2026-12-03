/**
 * 业务数据内存态（唯一出口）。
 *
 * 数据不再来自本地 mock，而是登录成功后由 src/api/loader 从后端拉取并填充。
 * 页面继续通过 useDemo() 读取同一 reactive 单例，保持组件零改动。
 */
import { reactive } from 'vue'
import { DEFAULT_THRESHOLDS, type AbyssReport, type FamilyRole, type Role, type Tenant } from '@/types'
import { loadAllData } from '@/api/loader'
import type { BackendTenantConfig } from '@/api/tenant'
import type { DemoState } from './state'

export type { DemoState } from './state'

function emptyReport(): AbyssReport {
  return { title: '', file: '', week: '', date: '', uploadedAt: '', uploadedBy: '', rows: [] }
}

/** 空壳初始态：仅提供结构，所有真实数据由后端填充 */
function emptyTenant(): Tenant {
  return {
    id: '', name: '', short: '', server: '', level: 0, leader: '', avatar: '', cap: 0,
    registrationRegion: '', founded: '', motto: '', createdAt: '',
    plan: '标准版', seats: 0, expireAt: '', status: 'active',
    admin: { account: '', name: '', status: 'active', createdAt: '', lastLogin: '', issuer: '' },
    permissions: { pointRoles: ['leader', 'vice', 'elder'], distributedAccounts: [] },
    thresholds: { ...DEFAULT_THRESHOLDS },
    teams: [], members: [],
    abyssReport: emptyReport(),
    announcements: [], moments: [], items: [], redemptions: [], rules: [], ledger: [], changes: [], imports: [], audit: [],
  }
}

function createEmptyState(): DemoState {
  const tenant = emptyTenant()
  return {
    tenant,
    tenants: [tenant],
    meOverview: null,
    members: [],
    abyssReport: tenant.abyssReport,
    ledger: [],
    items: [],
    redemptions: [],
    announcements: [],
    moments: [],
    changes: [],
    imports: [],
    audit: [],
    settledWeeks: [],
  }
}

const state = reactive<DemoState>(createEmptyState())

/** 数据是否已从后端加载 */
let loaded = false

/** 当前角色：服务层手动刷新时沿用该角色的数据范围，避免重复传参 */
let scopeRole: Role = 'leader'

export function useDemo(): DemoState {
  return state
}

export function isDataLoaded(): boolean {
  return loaded
}

/** 设置数据加载范围对应的角色（登录 / 会话恢复时调用） */
export function setDataScopeRole(role: Role): void {
  scopeRole = role
}

/** 按当前角色从后端重新加载所需业务数据（登录后 / 手动刷新调用） */
export async function refreshDemo(role: Role = scopeRole): Promise<{ ok: boolean; errors: string[] }> {
  scopeRole = role
  const result = await loadAllData(state, role)
  loaded = result.ok
  return result
}

/** 重新加载后端数据（替代原「重置演示数据」，真值始终在后端） */
export async function resetDemo(): Promise<void> {
  await refreshDemo()
}

/**
 * 用配置接口的返回值原地更新当前租户配置。
 * 权限等写操作直接回显最新配置，避免依赖整页刷新。
 */
export function applyTenantConfig(config: BackendTenantConfig): void {
  const tenant = state.tenant
  tenant.teams = (config.teams ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    note: t.note || '',
  }))
  tenant.permissions.pointRoles = (config.pointRoles ?? []) as FamilyRole[]
  tenant.permissions.distributedAccounts = config.distributedAccounts ?? []
  tenant.thresholds = { ...DEFAULT_THRESHOLDS, ...(config.thresholds ?? {}) }
  state.tenants = [tenant]
}

/** 清空数据（退出登录时调用，避免残留上一租户信息） */
export function clearDemo(): void {
  Object.assign(state, createEmptyState())
  loaded = false
}

export default useDemo
