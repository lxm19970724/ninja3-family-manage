/** 兑换服务：审核、成员申请（真实后端接口，提交即扣减事务在后端） */
import type { RedeemInput } from '@/types'
import { reviewRedemptionApi, submitRedemptionApi, saveRewardItem, toggleRewardItem, deleteRewardItem } from '@/api/redemptions'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

export interface ServiceResult { ok: boolean; message: string }

/** 管理端审核：提交时已扣减 / approve 待发放 / reject 返还积分 / fulfill 仅发放商品（后端状态机守卫） */
export async function reviewRedemption(id: string, action: 'approve' | 'reject' | 'fulfill', operator: string, reviewNote = ''): Promise<ServiceResult> {
  if (!can('redemptions', useSession())) return { ok: false, message: '当前角色无权审核兑换' }
  try {
    const result = await reviewRedemptionApi(id, action, operator, reviewNote)
    await refreshDemo()
    return { ok: result.ok, message: result.message || `兑换单已${action === 'approve' ? '通过' : action === 'reject' ? '驳回' : '发放'}` }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '审核失败' }
  }
}

/** 成员端提交兑换申请 */
export async function submitRedemption(input: RedeemInput): Promise<ServiceResult> {
  try {
    const result = await submitRedemptionApi(input)
    await refreshDemo()
    return { ok: result.ok, message: result.message || '兑换申请已提交，等待审核' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '提交失败' }
  }
}

/** 商品保存（新增/编辑） */
export async function saveItem(item: {
  id?: string; name: string; desc: string; cost: number; stock: number; limit: number
}): Promise<ServiceResult> {
  if (!can('rewards', useSession())) return { ok: false, message: '当前角色无权管理商品' }
  try {
    await saveRewardItem({
      name: item.name,
      description: item.desc,
      cost: item.cost,
      stock: item.stock,
      limitCount: item.limit,
      status: 'on',
      glyph: '新',
      g1: 'var(--brand-purple)',
      g2: 'var(--color-info)',
    }, item.id)
    await refreshDemo()
    return { ok: true, message: item.id ? '商品已更新' : '商品已上架' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '保存失败' }
  }
}

/** 商品上下架 */
export async function toggleItem(id: string, status: string): Promise<ServiceResult> {
  if (!can('rewards', useSession())) return { ok: false, message: '当前角色无权管理商品' }
  try {
    await toggleRewardItem(id, status)
    await refreshDemo()
    return { ok: true, message: status === 'on' ? '商品已上架' : '商品已下架' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '操作失败' }
  }
}

/** 商品删除 */
export async function removeItem(id: string): Promise<ServiceResult> {
  if (!can('rewards', useSession())) return { ok: false, message: '当前角色无权管理商品' }
  try {
    await deleteRewardItem(id)
    await refreshDemo()
    return { ok: true, message: '商品已删除' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '删除失败' }
  }
}
