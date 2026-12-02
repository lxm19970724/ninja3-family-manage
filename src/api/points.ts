/** 积分接口：规则、流水、批量调整、核对 */
import { request } from './http'
import type { PointRule, PointLedger } from '@/types'

export interface PointRulePayload {
  id?: string
  name: string
  description: string
  type: string
  cond: string
  formula: string
  points: number
  cap: number
  priority: number
  enabled: boolean
  threshold?: number
  tiers?: PointRule['tiers']
  over?: PointRule['over']
}
import type { PageResult } from './members'

export function getRules(): Promise<PointRule[]> {
  return request<PointRule[]>({ url: '/point-rules', method: 'GET' })
}

export function toggleRuleApi(ruleId: string, enabled: boolean): Promise<boolean> {
  return request<boolean>({
    url: `/point-rules/${encodeURIComponent(ruleId)}`,
    method: 'PATCH',
    data: { enabled },
  })
}

/** 家族管理保存加减分规则（id 为空即新建） */
export function saveRuleApi(payload: PointRulePayload): Promise<PointRule> {
  return request<PointRule>({ url: '/point-rules', method: 'POST', data: payload })
}

export function deleteRuleApi(ruleId: string): Promise<boolean> {
  return request<boolean>({ url: `/point-rules/${encodeURIComponent(ruleId)}`, method: 'DELETE' })
}

export interface DryRunResult {
  ruleId: string
  ruleName: string
  totalPoints: number
  hits: { uid: string; name: string; rank: number; points: number }[]
}

export function dryRunRuleApi(ruleId: string): Promise<DryRunResult> {
  return request<DryRunResult>({ url: `/point-rules/${encodeURIComponent(ruleId)}/dry-run`, method: 'POST' })
}

export function getLedger(params: { keyword?: string; page?: number; size?: number } = {}): Promise<PageResult<PointLedger>> {
  return request<PageResult<PointLedger>>({ url: '/points/ledger', method: 'GET', params })
}

/** 成员本人积分流水（无需 points 权限） */
export function getMyLedger(params: { keyword?: string; page?: number; size?: number } = {}): Promise<PageResult<PointLedger>> {
  return request<PageResult<PointLedger>>({ url: '/me/point-ledger', method: 'GET', params })
}

export function adjustPointsApi(payload: {
  memberIds: string[]
  amount: number
  reason: string
  operator: string
}): Promise<number> {
  return request<{ count: number }>({ url: '/points/adjust', method: 'POST', data: payload })
    .then((res) => res.count)
}

export function checkLedgerApi(): Promise<PointLedger> {
  return request<PointLedger>({ url: '/points/ledger/check', method: 'POST' })
}

/** 成员本人：对手动减分流水提交申诉（理由 + 凭证图片） */
export function appealLedgerApi(ledgerId: string, reason: string, attachments: string[] = []): Promise<PointLedger> {
  return request<PointLedger>({
    url: `/me/point-ledger/${encodeURIComponent(ledgerId)}/appeal`,
    method: 'POST', data: { reason, attachments },
  })
}

/** 管理端：手动减分流水申诉列表 */
export function getLedgerAppealsApi(status = 'appealed'): Promise<PointLedger[]> {
  return request<PointLedger[]>({ url: '/point-ledger/appeals', method: 'GET', params: { status } })
}

/** 管理端：审核手动减分流水申诉 */
export function reviewLedgerAppealApi(ledgerId: string, action: 'approve' | 'reject', note: string, operator: string): Promise<PointLedger> {
  return request<PointLedger>({
    url: `/point-ledger/appeals/${encodeURIComponent(ledgerId)}/review`,
    method: 'POST', data: { action, note, operator },
  })
}
