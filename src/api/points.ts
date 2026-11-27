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

export function getLedger(params: { keyword?: string; page?: number; size?: number } = {}): Promise<PageResult<PointLedger>> {
  return request<PageResult<PointLedger>>({ url: '/points/ledger', method: 'GET', params })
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
