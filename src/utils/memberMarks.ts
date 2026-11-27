/**
 * 成员变动标记（新加入 / 退出家族）的本地持久化。
 * 只存 UI 展示用的 UID→标记 映射，不存任何业务数据；按租户隔离，避免串号。
 * 后端成员状态仍以数据库为准，本标记仅用于导入后列表直观提示"本次导入判定"。
 */
import type { MemberChangeMark } from '@/api/excelMembers'

const KEY_PREFIX = 'ninja3_member_marks_'

function keyOf(tenantId: string): string {
  return `${KEY_PREFIX}${tenantId || 'default'}`
}

/** 读取该租户上次的导入标记（UID → new/left） */
export function loadMemberMarks(tenantId: string): Map<string, MemberChangeMark> {
  const map = new Map<string, MemberChangeMark>()
  try {
    const raw = localStorage.getItem(keyOf(tenantId))
    if (!raw) return map
    const obj = JSON.parse(raw) as Record<string, string>
    Object.entries(obj).forEach(([uid, mark]) => {
      if (mark === 'new' || mark === 'left') map.set(uid, mark)
    })
  } catch { /* 忽略损坏数据 */ }
  return map
}

/** 覆盖保存该租户的导入标记 */
export function saveMemberMarks(tenantId: string, marks: Map<string, MemberChangeMark>): void {
  try {
    const obj: Record<string, string> = {}
    marks.forEach((mark, uid) => { if (mark) obj[uid] = mark })
    localStorage.setItem(keyOf(tenantId), JSON.stringify(obj))
  } catch { /* 忽略存储异常 */ }
}

/** 清除该租户的导入标记 */
export function clearMemberMarks(tenantId: string): void {
  try { localStorage.removeItem(keyOf(tenantId)) } catch { /* 忽略 */ }
}
