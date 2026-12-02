/**
 * 数据加载器：按角色只拉取该角色页面真正用到的接口，适配后写入 reactive state。
 *
 * 设计要点：
 * - 后端对租户管理员有接口白名单，越界接口一律 403；这里从源头不发起无效请求。
 * - 成员端只用 9 个接口，不加载规则/变动/导入/审计等管理端数据。
 * - 单个接口失败不影响其他数据加载，跳过或失败的任务一律保持空集合。
 */
import type { Role } from '@/types'
import type { DemoState } from '@/stores/state'
import * as membersApi from './members'
import * as abyssApi from './abyss'
import * as pointsApi from './points'
import * as redemptionsApi from './redemptions'
import * as contentApi from './content'
import * as tenantApi from './tenant'
import { getMeOverview } from './dashboard'
import type { MeOverview } from './dashboard'
import {
  adaptMember,
  adaptChangeRecord,
  adaptImportRecord,
  adaptAuditRecord,
  adaptAbyssReport,
  adaptPointRule,
  adaptPointLedger,
  adaptRewardItem,
  adaptRedemption,
  adaptAnnouncement,
  adaptMoment,
  adaptTenant,
} from './adapters'

/** 单个数据任务 */
type TaskKey = 'tenant' | 'config' | 'members' | 'report' | 'rules' | 'ledger'
  | 'items' | 'redemptions' | 'announcements' | 'moments' | 'changes' | 'imports' | 'audit'
  | 'meOverview'

const ALL_TASKS: TaskKey[] = [
  'tenant', 'config', 'members', 'report', 'rules', 'ledger',
  'items', 'redemptions', 'announcements', 'moments', 'changes', 'imports', 'audit',
  'meOverview',
]

/**
 * 角色 → 需要加载的数据集合。
 * - admin：家族管理页自行加载候选人，这里不发任何业务请求（后端白名单也只放行该页接口）。
 * - member：成员端页面所需数据；config 必须加载，否则积分页的分发账号拦截会失效。
 *   members/ledger 属于管理端接口（后端校验 members/points 页），成员调用必 403，直接跳过；
 *   兑换记录改走 /me/redemptions，只取本人数据。
 * - leader/vice/elder/dev：管理端全量。
 */
const TASKS_BY_ROLE: Record<Role, TaskKey[]> = {
  dev: ALL_TASKS,
  admin: [],
  leader: ALL_TASKS,
  vice: ALL_TASKS,
  elder: ALL_TASKS,
  member: ['tenant', 'config', 'report', 'items', 'redemptions', 'announcements', 'moments', 'meOverview'],
}

/** 安全调用：失败返回 undefined，避免单点失败中断整体加载 */
async function safe<T>(promise: Promise<T>): Promise<T | undefined> {
  try {
    return await promise
  } catch {
    return undefined
  }
}

export interface LoadResult {
  ok: boolean
  errors: string[]
}

/**
 * 加载当前角色所需的后端数据到 reactive state（原地修改，保持引用）。
 * @param state useDemo() 返回的 reactive 对象
 * @param role 当前登录角色，决定加载范围
 */
export async function loadAllData(state: DemoState, role: Role): Promise<LoadResult> {
  const errors: string[] = []
  const enabled = new Set(TASKS_BY_ROLE[role] ?? ALL_TASKS)

  /** 角色不需要的任务直接返回 undefined，不产生网络请求与 403 报错 */
  const task = <T>(key: TaskKey, call: () => Promise<T>): Promise<T | undefined> =>
    enabled.has(key) ? safe(call()) : Promise.resolve(undefined)

  // 第一层：租户基础信息 + 配置 + 成员（后续构造 tenant 需要）
  const [tenantRaw, configRaw, membersPage, reportRaw, rulesRaw, ledgerPage,
    itemsRaw, redemptionsPage, announcementsPage, momentsPage, changesRaw, importsRaw, auditRaw, meOverviewRaw] =
    await Promise.all([
      task('tenant', () => tenantApi.getTenant()),
      task('config', () => tenantApi.getTenantConfig()),
      task('members', () => membersApi.pageMembers({ page: 1, size: 500 })),
      task('report', () => abyssApi.getLatestReport()),
      task('rules', () => pointsApi.getRules()),
      task('ledger', () => pointsApi.getLedger({ page: 1, size: 500 })),
      task('items', () => redemptionsApi.getRewardItems()),
      task('redemptions', () => role === 'member'
        ? redemptionsApi.getMyRedemptions()
        : redemptionsApi.getRedemptions({ page: 1, size: 500 })),
      task('announcements', () => contentApi.getAnnouncements({ page: 1, size: 500 })),
      task('moments', () => contentApi.getMoments({ page: 1, size: 500 })),
      task('changes', () => tenantApi.getChanges()),
      task('imports', () => tenantApi.getImports()),
      task('audit', () => tenantApi.getAudit()),
      task('meOverview', () => getMeOverview()),
    ])

  const members = (membersPage?.list ?? []).map((m) => adaptMember(m as unknown as Record<string, unknown>))
  const newTenant = tenantRaw
    ? adaptTenant(tenantRaw, configRaw ?? null, members)
    : state.tenant

  // 记录主要失败项，便于排查（不阻断页面渲染）；被角色裁剪掉的任务不算失败
  if (enabled.has('tenant') && !tenantRaw) errors.push('tenant')
  if (enabled.has('members') && !membersPage) errors.push('members')
  if (enabled.has('report') && !reportRaw) errors.push('abyss-report')
  if (enabled.has('rules') && !rulesRaw) errors.push('point-rules')
  if (enabled.has('items') && !itemsRaw) errors.push('reward-items')

  // 组装完整 tenant 对象图
  newTenant.members = members
  newTenant.abyssReport = reportRaw ? adaptAbyssReport(reportRaw as unknown as Record<string, unknown>) : newTenant.abyssReport
  // 昵称列缺失时（Excel 只有「昵称（UID）」混合列），按 UID 回填成员表昵称
  const memberByUid = new Map<string, (typeof members)[number]>()
  members.forEach((m) => { if (m.account) memberByUid.set(m.account, m) })
  newTenant.abyssReport.rows = newTenant.abyssReport.rows.map((row) => {
    const name = row.name || ''
    if (row.uid && (!name || name === '战报成员' || name.startsWith('战报成员 '))) {
      const member = memberByUid.get(row.uid)
      if (member) {
        const display = member.nameDisplay || member.name || name
        return { ...row, name: display, nameDisplay: display }
      }
    }
    return row
  })
  newTenant.ledger = (ledgerPage?.list ?? []).map((x) => adaptPointLedger(x as unknown as Record<string, unknown>))
  newTenant.items = (itemsRaw ?? []).map((x) => adaptRewardItem(x as unknown as Record<string, unknown>))
  newTenant.redemptions = (redemptionsPage?.list ?? []).map((x) => adaptRedemption(x as unknown as Record<string, unknown>))
  newTenant.announcements = (announcementsPage?.list ?? []).map((x) => adaptAnnouncement(x as unknown as Record<string, unknown>))
  newTenant.moments = (momentsPage?.list ?? []).map((x) => adaptMoment(x as unknown as Record<string, unknown>))
  newTenant.rules = (rulesRaw ?? []).map((x) => adaptPointRule(x as unknown as Record<string, unknown>))
  newTenant.changes = (changesRaw ?? []).map((x) => adaptChangeRecord(x as unknown as Record<string, unknown>))
  newTenant.imports = (importsRaw ?? []).map((x) => adaptImportRecord(x as unknown as Record<string, unknown>))
  newTenant.audit = (auditRaw ?? []).map((x) => adaptAuditRecord(x as unknown as Record<string, unknown>))

  // 原地替换 state 各字段（保持 reactive 引用）
  state.tenant = newTenant
  state.tenants = [newTenant]
  state.meOverview = (meOverviewRaw as MeOverview | undefined) ?? null
  state.members = members
  state.abyssReport = newTenant.abyssReport
  state.ledger = newTenant.ledger
  state.items = newTenant.items
  state.redemptions = newTenant.redemptions
  state.announcements = newTenant.announcements
  state.moments = newTenant.moments
  state.changes = newTenant.changes
  state.imports = newTenant.imports
  state.audit = newTenant.audit

  // 已结算周次由接口按周次查询，这里先清空（页面调用时按周刷新）
  state.settledWeeks = []

  return { ok: errors.length === 0, errors }
}
