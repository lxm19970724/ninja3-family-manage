/** 深渊接口：最新战报、结算状态、结算 */
import { request } from './http'
import type { AbyssReport } from '@/types'

export function getLatestReport(): Promise<AbyssReport> {
  return request<AbyssReport>({ url: '/abyss/reports/latest', method: 'GET' })
}

/** 战报历史列表（家族管理员可切换查看，普通成员无 records 权限） */
export function getReportsApi(): Promise<AbyssReport[]> {
  return request<AbyssReport[]>({ url: '/abyss/reports', method: 'GET' })
}

/** 成员端：本人各期深渊战报（每期仅含本人一行，无需 records 权限） */
export function getMyAbyssReports(): Promise<AbyssReport[]> {
  return request<AbyssReport[]>({ url: '/me/abyss-reports', method: 'GET' })
}

/** ===== 深渊排班（队伍 / 成员 / 队长） ===== */
export interface TeamMemberBrief {
  id: string
  account: string
  name: string
  captain: boolean
  challengeCount: number
  /** 成员头像：preset:N 或上传路径 */
  avatar?: string
}
export interface TeamView {
  id: string
  name: string
  note: string
  members: TeamMemberBrief[]
  captain: TeamMemberBrief | null
  me?: TeamMemberBrief
  count: number
  attendance: number
}

/** 管理端：全部队伍（需 abyss 权限） */
export function getTeamsApi(): Promise<TeamView[]> {
  return request<TeamView[]>({ url: '/abyss/teams', method: 'GET' })
}

/** 成员端：仅自己所在队伍（无需 abyss 权限） */
export function getMyTeamApi(): Promise<TeamView | null> {
  return request<TeamView | null>({ url: '/abyss/my-team', method: 'GET' })
}

export function addTeamApi(payload: { name: string; note: string }): Promise<{ id: string; name: string; note: string }> {
  return request({ url: '/abyss/teams', method: 'POST', data: payload })
}

export function updateTeamApi(teamId: string, payload: { name: string; note: string }): Promise<unknown> {
  return request({ url: `/abyss/teams/${encodeURIComponent(teamId)}`, method: 'PATCH', data: payload })
}

export function deleteTeamApi(teamId: string): Promise<BizResult> {
  return request<BizResult>({ url: `/abyss/teams/${encodeURIComponent(teamId)}`, method: 'DELETE' })
}

export function assignTeamMembersApi(teamId: string, memberIds: string[]): Promise<BizResult> {
  return request<BizResult>({ url: `/abyss/teams/${encodeURIComponent(teamId)}/members`, method: 'POST', data: { memberIds } })
}

export interface CaptainChangePayload {
  memberId: string
  /** 队长变动公告（前端预填默认文案、可修改）；不传则用后端默认文案 */
  noticeTitle?: string
  noticeContent?: string
}

export function setTeamCaptainApi(teamId: string, payload: string | CaptainChangePayload): Promise<BizResult> {
  const data = typeof payload === 'string' ? { memberId: payload } : payload
  return request<BizResult>({ url: `/abyss/teams/${encodeURIComponent(teamId)}/captain`, method: 'POST', data })
}

export function isWeekSettledApi(week: string): Promise<boolean> {
  return request<{ settled: boolean }>({ url: `/abyss/settlements/${encodeURIComponent(week)}`, method: 'GET' })
    .then((res) => res.settled)
}

export interface AbyssImportPayload {
  title: string
  week: string
  date: string
  file: string
  uploadedBy: string
  rows: AbyssReport['rows']
}

export interface BizResult {
  ok: boolean
  message: string
  data?: unknown
}

export function importReportApi(payload: AbyssImportPayload): Promise<BizResult> {
  return request<BizResult>({ url: '/abyss/reports/import', method: 'POST', data: payload })
}

/** 出勤标记：leave=已请假 / unexcused=未请假 / null=清除（仅管理端 records 权限） */
export type LeaveMark = 'leave' | 'unexcused' | null

export function setReportLeaveMarkApi(
  reportId: string,
  payload: { uid: string; mark: LeaveMark; operator?: string },
): Promise<AbyssReport> {
  return request<AbyssReport>({
    url: `/abyss/reports/${encodeURIComponent(reportId)}/leave-mark`,
    method: 'PATCH',
    data: payload,
  })
}

export interface SettlePayload {
  week: string
  operator: string
  createMissing: boolean
  /** 指定结算的战报；为空则结算最近一期 */
  reportId?: string
}

export interface SettleOutcome {
  ok: boolean
  issues: { kind: string; uid?: string; message: string }[]
  details: unknown[]
  granted: { memberId: string; points: number }[]
  ledger: unknown[]
  message?: string
}

export function settleWeekApi(payload: SettlePayload): Promise<SettleOutcome> {
  return request<SettleOutcome>({ url: '/abyss/settle', method: 'POST', data: payload })
}
