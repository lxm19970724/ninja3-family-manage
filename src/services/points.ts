/** 积分服务：批量调整与规则启停（写 useDemo() 统一内存态） */
import { padId } from '@/mock/utils'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

/** 批量调整积分并写流水，返回实际调整人数 */
export function adjustPoints(memberIds: string[], amount: number, reason: string, operator: string): number {
  const demo = useDemo()
  if (!can('points', useSession()) || amount === 0 || memberIds.length === 0) return 0
  let count = 0
  memberIds.forEach((id) => {
    const member = demo.members.find((item) => item.id === id)
    if (!member) return
    member.points += amount
    demo.ledger.unshift({
      id: padId('L', demo.ledger.length + 1, 4),
      memberId: member.id,
      time: new Date().toISOString().slice(0, 16).replace('T', ' '),
      amount,
      type: 'manual',
      reason,
      operator,
    })
    count += 1
  })
  return count
}

/** 冻结 / 解冻积分（兑换审核使用） */
export function transferToFrozen(memberId: string, amount: number): boolean {
  const member = useDemo().members.find((item) => item.id === memberId)
  if (!member || member.points < amount) return false
  member.points -= amount
  member.frozen += amount
  return true
}

export function releaseFrozen(memberId: string, amount: number): boolean {
  const member = useDemo().members.find((item) => item.id === memberId)
  if (!member || member.frozen < amount) return false
  member.frozen -= amount
  return true
}

/** 规则启停 */
export function toggleRule(ruleId: string): boolean {
  const demo = useDemo()
  if (!can('rules', useSession())) return false
  const rule = demo.tenant.rules.find((item) => item.id === ruleId)
  if (!rule) return false
  rule.enabled = !rule.enabled
  return true
}
