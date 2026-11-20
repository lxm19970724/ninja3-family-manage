/** 兑换服务：审核通过冻结 / 发放扣减 / 驳回退回，以及成员提交申请 */
import type { RedeemInput, Redemption } from '@/types'
import { padId } from '@/mock/utils'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { releaseFrozen, transferToFrozen } from './points'

export interface ServiceResult { ok: boolean; message: string }

/** 管理端审核：approve 冻结积分；reject 无扣减；fulfill 从冻结中扣减 */
export function reviewRedemption(id: string, action: 'approve' | 'reject' | 'fulfill', operator: string): ServiceResult {
  const demo = useDemo()
  if (!can('redemptions', useSession())) return { ok: false, message: '当前角色无权审核兑换' }
  const order = demo.redemptions.find((item) => item.id === id)
  if (!order) return { ok: false, message: '兑换单不存在' }

  const now = new Date().toISOString().slice(0, 16).replace('T', ' ')
  if (action === 'approve') {
    // 状态守卫：仅待审核单可通过，避免重复 approve 二次冻结积分
    if (order.status !== 'pending') return { ok: false, message: `兑换单当前状态为 ${order.status}，仅待审核订单可通过` }
    if (!transferToFrozen(order.memberId, order.cost)) return { ok: false, message: '成员可用积分不足，无法冻结' }
    order.status = 'approved'
    order.reviewer = operator
    order.timeline.push({ t: now, text: `审核通过，冻结 ${order.cost} 积分`, who: operator })
  } else if (action === 'reject') {
    // 状态守卫：仅待审核单可驳回，避免重复 reject 追加时间线
    if (order.status !== 'pending') return { ok: false, message: `兑换单当前状态为 ${order.status}，仅待审核订单可驳回` }
    order.status = 'rejected'
    order.reviewer = operator
    order.timeline.push({ t: now, text: '申请已驳回，积分未变动', who: operator })
  } else {
    if (order.status !== 'approved') return { ok: false, message: '仅已通过订单可发放' }
    if (!releaseFrozen(order.memberId, order.cost)) return { ok: false, message: '冻结积分不足，无法发放' }
    order.status = 'fulfilled'
    order.timeline.push({ t: now, text: '已发放，冻结积分扣减完成', who: operator })
  }
  return { ok: true, message: `兑换单 ${id} 已${action === 'approve' ? '通过（积分冻结）' : action === 'reject' ? '驳回' : '发放'}` }
}

/** 成员端提交兑换申请（T04 复用；此处随 T03 服务层一并就绪） */
export function submitRedemption(input: RedeemInput): ServiceResult {
  const demo = useDemo()
  const item = demo.items.find((entry) => entry.id === input.itemId)
  if (!item) return { ok: false, message: '兑换商品不存在' }
  if (item.status !== 'on' || item.stock <= 0) return { ok: false, message: '商品已下架或库存不足' }
  const member = demo.members.find((entry) => entry.id === input.memberId)
  if (!member) return { ok: false, message: '成员身份未登记' }
  if (member.points < item.cost) return { ok: false, message: '可用积分不足' }

  const now = new Date().toISOString().slice(0, 16).replace('T', ' ')
  const order: Redemption = {
    id: padId('R', demo.redemptions.length + 1, 4),
    memberId: input.memberId,
    itemId: item.id,
    itemName: item.name,
    cost: item.cost,
    status: 'pending',
    applied: now,
    contact: input.contact,
    note: input.note,
    reviewer: '',
    timeline: [{ t: now, text: '提交兑换申请', who: member.name }],
  }
  demo.redemptions.unshift(order)
  return { ok: true, message: '兑换申请已提交，等待审核' }
}
