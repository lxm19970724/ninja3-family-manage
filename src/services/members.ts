/** 成员服务：任命、称号授予、导入差异确认（画板 03/14） */
import type { FamilyRole } from '@/types'
import { MEMBER_LIMIT } from '@/mock/members'
import { padId } from '@/mock/utils'
import { useDemo } from '@/stores/demo'
import { appointableRoles, can, useSession } from '@/stores/session'
import { autoAnnounce } from './content'

export interface ServiceResult { ok: boolean; message: string }

/** 任命：角色必须在 appointableRoles() 白名单内 */
export function appointMember(memberId: string, role: FamilyRole, operator: string): ServiceResult {
  const session = useSession()
  if (!can('members', session)) return { ok: false, message: '当前角色无权任命' }
  if (!appointableRoles(session.role).includes(role)) return { ok: false, message: '无权任命该职位' }
  const demo = useDemo()
  const member = demo.members.find((item) => item.id === memberId)
  if (!member) return { ok: false, message: '成员不存在' }
  const previous = member.role
  member.role = role
  demo.changes.unshift({
    id: padId('C', demo.changes.length + 1, 4),
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toISOString().slice(0, 16).replace('T', ' '),
    memberId: member.id,
    name: member.name,
    type: 'role',
    desc: `${previous} → ${role}`,
    source: 'manual',
    operator,
  })
  autoAnnounce('家族职位变更', `${member.name} 的职位由 ${previous} 调整为 ${role}`)
  return { ok: true, message: `${member.name} 已任命为 ${role}` }
}

/** 称号授予 */
export function grantTitle(memberId: string, title: string, operator: string): ServiceResult {
  if (!can('members', useSession())) return { ok: false, message: '当前角色无权授予称号' }
  const demo = useDemo()
  const member = demo.members.find((item) => item.id === memberId)
  if (!member) return { ok: false, message: '成员不存在' }
  member.title = title
  demo.changes.unshift({
    id: padId('C', demo.changes.length + 1, 4),
    date: new Date().toISOString().slice(0, 10),
    time: new Date().toISOString().slice(0, 16).replace('T', ' '),
    memberId: member.id,
    name: member.name,
    type: 'role',
    desc: `授予称号「${title}」`,
    source: 'manual',
    operator,
  })
  return { ok: true, message: `已授予 ${member.name} 称号「${title}」` }
}

/** 导入差异确认：新增名额不足时拦截，保证上限 100 人 */
export function importMembersDiff(addNames: string[], removeIds: string[]): ServiceResult {
  if (!can('members', useSession())) return { ok: false, message: '当前角色无权导入成员' }
  const demo = useDemo()
  // 纯计算变更后人数，校验fail时零副作用（不提前 splice）
  const actualRemoveCount = removeIds.filter((id) => demo.members.some((item) => item.id === id)).length
  const capacity = MEMBER_LIMIT - (demo.members.length - actualRemoveCount)
  if (addNames.length > capacity) {
    return { ok: false, message: `新增 ${addNames.length} 人将超出 100 人上限（剩余 ${capacity} 席），导入已拦截` }
  }
  // 校验通过后再一次性提交增删
  removeIds.forEach((id) => {
    const index = demo.members.findIndex((item) => item.id === id)
    if (index >= 0) demo.members.splice(index, 1)
  })
  addNames.forEach((name, index) => {
    const uid = String(9_0000_0000 + demo.members.length + index + 1)
    demo.members.push({
      id: padId('M', demo.members.length + 1),
      account: uid,
      name,
      role: 'member',
      job: null,
      level: null,
      title: '新锐',
      points: 0,
      frozen: 0,
      status: 'active',
      join: new Date().toISOString().slice(0, 10),
      lastActive: '',
      team: null,
      captain: false,
      province: '',
      city: '',
      district: '',
      accountStatus: 'active',
      lastLogin: '',
      challengeCount: 0,
      source: { account: 'synthetic', name: 'excel', join: 'synthetic', role: 'synthetic' },
    })
  })
  demo.imports.unshift({
    id: padId('IP', demo.imports.length + 1, 2),
    type: 'user',
    file: '箱庭·潇湘雨轩家族成员.xlsx',
    rows: addNames.length + removeIds.length,
    ok: addNames.length,
    warn: 0,
    err: 0,
    time: new Date().toISOString().slice(0, 16).replace('T', ' '),
    status: 'success',
  })
  return { ok: true, message: `导入完成：新增 ${addNames.length} 人 / 退出 ${removeIds.length} 人，当前 ${demo.members.length} 人` }
}
