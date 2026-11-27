/** 加分项配置 + 成员加分申请接口 */
import { request } from './http'
import type { PointApplyItem, PointApplication } from '@/types'
import type { PageResult } from './members'

export function getApplyItems(enabledOnly = false): Promise<PointApplyItem[]> {
  return request<PointApplyItem[]>({ url: '/point-apply-items', method: 'GET', params: { enabledOnly } })
}

export function getMyApplyItems(): Promise<PointApplyItem[]> {
  return request<PointApplyItem[]>({ url: '/me/point-apply-items', method: 'GET' })
}

export function saveApplyItem(payload: {
  name: string; description: string; points: number; status: string; sortOrder: number
}, itemId?: string): Promise<PointApplyItem> {
  return request<PointApplyItem>({
    url: itemId ? `/point-apply-items/${encodeURIComponent(itemId)}` : '/point-apply-items',
    method: itemId ? 'PUT' : 'POST',
    data: payload,
  })
}

export function deleteApplyItem(itemId: string): Promise<boolean> {
  return request<boolean>({ url: `/point-apply-items/${encodeURIComponent(itemId)}`, method: 'DELETE' })
}

export function submitApply(itemId: string, reason: string): Promise<PointApplication> {
  return request<PointApplication>({ url: '/me/point-applications', method: 'POST', data: { itemId, reason } })
}

export function getMyApplications(status?: string): Promise<PageResult<PointApplication>> {
  return request<PageResult<PointApplication>>({
    url: '/me/point-applications', method: 'GET', params: status ? { status } : {},
  })
}

export function getApplications(params: { status?: string; page?: number; size?: number } = {}): Promise<PageResult<PointApplication>> {
  return request<PageResult<PointApplication>>({ url: '/point-applications', method: 'GET', params })
}

export function reviewApplication(id: string, action: 'approve' | 'reject', operator: string): Promise<PointApplication> {
  return request<PointApplication>({
    url: `/point-applications/${encodeURIComponent(id)}/review`,
    method: 'POST', data: { action, operator },
  })
}
