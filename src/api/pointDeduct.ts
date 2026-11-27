/** 减分项配置 + 管理员扣分 + 成员申诉接口 */
import { request } from './http'
import type { PointDeductItem, PointDeduction } from '@/types'
import type { PageResult } from './members'

export function getDeductItems(enabledOnly = false): Promise<PointDeductItem[]> {
  return request<PointDeductItem[]>({ url: '/point-deduct-items', method: 'GET', params: { enabledOnly } })
}

export function saveDeductItem(payload: {
  name: string; description: string; points: number; status: string; sortOrder: number
}, itemId?: string): Promise<PointDeductItem> {
  return request<PointDeductItem>({
    url: itemId ? `/point-deduct-items/${encodeURIComponent(itemId)}` : '/point-deduct-items',
    method: itemId ? 'PUT' : 'POST',
    data: payload,
  })
}

export function deleteDeductItem(itemId: string): Promise<boolean> {
  return request<boolean>({ url: `/point-deduct-items/${encodeURIComponent(itemId)}`, method: 'DELETE' })
}

export function deductPoints(payload: {
  memberId: string; itemId: string; reason: string; operator: string
}): Promise<PointDeduction> {
  return request<PointDeduction>({ url: '/point-deductions', method: 'POST', data: payload })
}

export function getDeductions(params: { status?: string; page?: number; size?: number } = {}): Promise<PageResult<PointDeduction>> {
  return request<PageResult<PointDeduction>>({ url: '/point-deductions', method: 'GET', params })
}

export function reviewAppeal(id: string, payload: {
  action: 'approve' | 'reject'; note: string; operator: string
}): Promise<PointDeduction> {
  return request<PointDeduction>({
    url: `/point-deductions/${encodeURIComponent(id)}/review`,
    method: 'POST', data: payload,
  })
}

export function getMyDeductions(status?: string): Promise<PageResult<PointDeduction>> {
  return request<PageResult<PointDeduction>>({
    url: '/me/point-deductions', method: 'GET', params: status ? { status, page: 1, size: 200 } : { page: 1, size: 200 },
  })
}

export function submitAppeal(id: string, reason: string): Promise<PointDeduction> {
  return request<PointDeduction>({
    url: `/me/point-deductions/${encodeURIComponent(id)}/appeal`,
    method: 'POST', data: { reason },
  })
}
