/** 成员接口：分页查询、详情、当前成员、任命、身份设置、差异导入 */
import { request } from './http'
import type { FamilyRole, Member } from '@/types'

export interface PageResult<T> {
  list: T[]
  total: number
  page: number
  size: number
}

export interface MemberQuery {
  q?: string
  role?: string
  status?: string
  pointsDesc?: boolean
  page?: number
  size?: number
}

export function pageMembers(params: MemberQuery = {}): Promise<PageResult<Member>> {
  return request<PageResult<Member>>({ url: '/members', method: 'GET', params })
}

export function getMember(memberId: string): Promise<Member> {
  return request<Member>({ url: `/members/${encodeURIComponent(memberId)}`, method: 'GET' })
}

/** 出勤预警：按请假自动扣分规则口径统计本月请假次数（未参与 / 混三） */
export interface AttendanceWarning {
  memberId: string
  uid: string
  name: string
  leaveCount: number
  /** 其中：已标记请假 / 未请假 / 未标记的缺勤次数（三者之和 = leaveCount） */
  approvedLeaveCount: number
  unexcusedLeaveCount: number
  unmarkedLeaveCount: number
  totalSessions: number
  /** 单周最多请假次数（月内各周最大值） */
  weeklyLeaveCount: number
  /** 每周请假上限，0 = 不允许请假 */
  weeklyThreshold: number
  threshold: number
  ruleName: string
  level: 'normal' | 'warning' | 'danger'
}
export function getAttendanceWarnings(): Promise<AttendanceWarning[]> {
  return request<AttendanceWarning[]>({ url: '/members/attendance-warnings', method: 'GET' })
}

/** 累计出勤档案：跨月只读统计，不参与扣分 / 预警等级 */
export interface AttendanceHistory {
  memberId: string
  uid: string
  name: string
  /** 系统内最早战报归属周五，作为统计起点 */
  since: string | null
  summary: {
    absences: number
    approvedLeave: number
    unexcusedLeave: number
    unmarkedLeave: number
    /** 系统内战报总期数（按归属周五去重） */
    totalSessions: number
  }
  /** 按月份倒序 */
  byMonth: Array<{
    month: string
    absences: number
    totalSessions: number
    approvedLeave: number
    unexcusedLeave: number
    unmarkedLeave: number
  }>
  /** 按战报日期倒序 */
  records: Array<{
    reportId: string
    friday: string
    /** 未参与 / 混三 / 未达标 / 手动标记 */
    reason: string
    /** leave / unexcused / none */
    mark: 'leave' | 'unexcused' | 'none'
    challenges: number
    damage: number
  }>
}
export function getAttendanceHistory(memberId: string): Promise<AttendanceHistory> {
  return request<AttendanceHistory>({ url: `/members/${encodeURIComponent(memberId)}/attendance-history`, method: 'GET' })
}

/** 当前登录成员完整档案（替代前端 find(account)） */
export function getMyProfile(): Promise<Member> {
  return request<Member>({ url: '/me', method: 'GET' })
}

export function appointMemberApi(memberId: string, role: FamilyRole | string, operator: string): Promise<BizResult> {
  return request<BizResult>({
    url: `/members/${encodeURIComponent(memberId)}/appoint`,
    method: 'POST',
    data: { role, operator },
  })
}

/** 族长转让：把族长位置转给接任人，原族长降为普通成员（仅后端校验 leader 角色） */
export function transferLeaderApi(memberId: string): Promise<BizResult> {
  return request<BizResult>({
    url: `/members/${encodeURIComponent(memberId)}/transfer-leader`,
    method: 'POST',
  })
}

/** 管理职位名额使用情况（副族长/长老当前人数与可配置上限） */
export interface RoleLimitItem {
  role: string
  name: string
  current: number
  limit: number
  full: boolean
}
export function getRoleLimits(): Promise<Record<string, RoleLimitItem>> {
  return request<Record<string, RoleLimitItem>>({ url: '/members/role-limits', method: 'GET' })
}

export function grantTitleApi(memberId: string, title: string, operator: string): Promise<BizResult> {
  return request<BizResult>({
    url: `/members/${encodeURIComponent(memberId)}/title`,
    method: 'POST',
    data: { title, operator },
  })
}

export function importMembersDiffApi(adds: unknown[], removeIds: string[], allUids: string[], operator: string, fileName?: string): Promise<BizResult> {
  return request<BizResult>({
    url: '/members/import-diff',
    method: 'POST',
    data: { addNames: adds, removeIds, allUids, operator, fileName },
  })
}

export interface BizResult {
  ok: boolean
  message: string
  data?: unknown
}
