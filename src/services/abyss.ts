/**
 * 深渊结算服务（画板 16）：补建未登记 UID → 调用纯函数 → 合并流水 → 写幂等周次。
 * 所有写操作只改 useDemo() 内存态，刷新恢复初始态。
 */
import type { Member, SettleInput, SettleResult } from '@/types'
import { ABYSS_DATE } from '@/mock/bridges/excelAbyss'
import { buildMemberFrom } from '@/mock/bridges/excelMembers'
import { settleAbyss } from '@/mock/points'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { padId } from '@/mock/utils'

export interface SettleOutcome {
  ok: boolean
  message: string
  result: SettleResult
}

function emptyResult(): SettleResult {
  return { ok: false, issues: [], details: [], granted: [], ledger: [] }
}

/** 查询周次是否已结算（settledWeeks 为幂等事实源之一） */
export function isWeekSettled(week: string): boolean {
  return useDemo().settledWeeks.includes(week)
}

/** 结算前补建未登记 UID：账号与昵称来自战报真值，加入时间以战报日期兜底 */
export function createMissingAccounts(): number {
  const demo = useDemo()
  let created = 0
  demo.abyssReport.rows
    .filter((row) => row.unregistered === true)
    .forEach((row) => {
      if (demo.members.some((member) => member.account === row.uid)) return
      const member = buildMemberFrom([row.uid, row.name, `${ABYSS_DATE} 00:00`], demo.members.length + 1, row.challenges)
      const createdMember: Member = {
        ...member,
        role: 'member',
        status: 'active',
        accountStatus: 'active',
        source: {
          ...member.source,
          join: 'synthetic',
          account: 'excel',
          name: 'excel',
          challengeCount: 'excel',
        },
      }
      demo.members.push(createdMember)
      demo.changes.unshift({
        id: padId('C', demo.changes.length + 1, 4),
        date: ABYSS_DATE,
        time: `${ABYSS_DATE} 10:00`,
        memberId: createdMember.id,
        name: createdMember.name,
        type: 'join',
        desc: `战报结算补建未登记 UID ${row.uid}`,
        source: 'import-abyss',
        operator: '系统',
      })
      created += 1
    })
  return created
}

/**
 * 战报结算：createMissing=true 时先补建；结算成功后合并流水/积分并写 settledWeeks。
 */
export function settleWeek(input: SettleInput): SettleOutcome {
  const demo = useDemo()
  if (!can('records', useSession())) {
    return { ok: false, message: '当前角色无权结算战报', result: emptyResult() }
  }
  if (input.createMissing) createMissingAccounts()

  const result = settleAbyss(demo.abyssReport, demo.members, demo.ledger, input)
  if (!result.ok) {
    const first = result.issues[0]
    return {
      ok: false,
      message: first?.message ?? '结算校验未通过',
      result,
    }
  }

  demo.ledger.push(...result.ledger)
  result.granted.forEach((grant) => {
    const member = demo.members.find((item) => item.id === grant.memberId)
    if (member) member.points += grant.points
  })
  if (!demo.settledWeeks.includes(input.week)) demo.settledWeeks.push(input.week)

  return {
    ok: true,
    message: `${input.week} 结算完成：${result.granted.length} 人获得积分，新增 ${result.ledger.length} 条流水`,
    result,
  }
}
