/** 兑换接口：商品 CRUD、兑换单分页/审核、成员申请 */
import { request } from './http'
import type { RewardItem, Redemption, RedeemInput } from '@/types'
import type { PageResult } from './members'
import type { BizResult } from './members'

export function getRewardItems(status?: string): Promise<RewardItem[]> {
  return request<RewardItem[]>({ url: '/reward-items', method: 'GET', params: status ? { status } : {} })
}

export function saveRewardItem(payload: {
  name: string
  description: string
  cost: number
  stock: number
  limitCount: number
  status: string
  glyph: string
  g1: string
  g2: string
}, itemId?: string): Promise<RewardItem> {
  return request<RewardItem>({
    url: itemId ? `/reward-items/${encodeURIComponent(itemId)}` : '/reward-items',
    method: itemId ? 'PUT' : 'POST',
    data: payload,
  })
}

export function toggleRewardItem(itemId: string, status: string): Promise<boolean> {
  return request<boolean>({
    url: `/reward-items/${encodeURIComponent(itemId)}/status`,
    method: 'PATCH',
    data: { status },
  })
}

export function deleteRewardItem(itemId: string): Promise<boolean> {
  return request<boolean>({ url: `/reward-items/${encodeURIComponent(itemId)}`, method: 'DELETE' })
}

export function getRedemptions(params: {
  status?: string
  keyword?: string
  page?: number
  size?: number
} = {}): Promise<PageResult<Redemption>> {
  return request<PageResult<Redemption>>({ url: '/redemptions', method: 'GET', params })
}

export function reviewRedemptionApi(id: string, action: string, operator: string, reviewNote?: string): Promise<BizResult> {
  return request<BizResult>({
    url: `/redemptions/${encodeURIComponent(id)}/review`,
    method: 'POST',
    data: { action, operator, reviewNote },
  })
}

export function submitRedemptionApi(input: RedeemInput): Promise<BizResult> {
  return request<BizResult>({ url: '/redeem', method: 'POST', data: input })
}

export function getMyRedemptions(status?: string): Promise<PageResult<Redemption>> {
  return request<PageResult<Redemption>>({
    url: '/me/redemptions',
    method: 'GET',
    params: status ? { status } : {},
  })
}
