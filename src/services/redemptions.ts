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

/**
 * 按商品名推断图标标识（与小程序端 RewardIcon / 后端 DataSeeder 约定一致）。
 * 覆盖《忍者必须死3》常见道具；未命中返回 'coin' 兜底，不再写死「新」字。
 */
function inferGlyph(name: string): string {
  const n = name.toLowerCase()
  if (n.includes('神龙') || n.includes('月卡')) return n.includes('大') ? 'monthcard' : 'dragon'
  if (n.includes('露月') || n.includes('大月卡')) return 'monthcard'
  if (n.includes('战令') || n.includes('通行证') || n.includes('契约') && n.includes('忍界')) return 'pass'
  if (n.includes('帧位') || n.includes('头像框') || n.includes('名片')) return 'frame'
  if (n.includes('称号')) return 'title'
  if (n.includes('礼包') || n.includes('宝箱')) return 'gift'
  return 'coin'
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
      glyph: inferGlyph(item.name),
      g1: '#3A4A72',
      g2: '#2F3A5E',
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
