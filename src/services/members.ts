/** 成员服务：任命、身份设置、导入差异确认（真实后端接口） */
import {
  appointMemberApi, getAttendanceHistory, getAttendanceWarnings, getRoleLimits, grantTitleApi,
  importMembersDiffApi, transferLeaderApi, type AttendanceHistory, type AttendanceWarning, type RoleLimitItem,
} from '@/api/members'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

export interface ServiceResult { ok: boolean; message: string }

/** 统一身份设置：族长/副族长/长老/豪杰/精英/新锐/成员，前端预校验权限，后端权威判定 */
export async function appointMember(memberId: string, identity: string, operator: string): Promise<ServiceResult> {
  if (!can('members', useSession())) return { ok: false, message: '当前角色无权设置身份' }
  try {
    const result = await appointMemberApi(memberId, identity, operator)
    await refreshDemo()
    return { ok: result.ok, message: result.message || `已任命为${identity}` }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '任命失败' }
  }
}

/**
 * 族长转让：前端仅做展示层预校验（当前角色须为 leader），后端会强制二次校验。
 * 转让成功后双方角色均变化且旧 token 失效，刷新数据后需引导重新登录。
 */
export async function transferLeader(memberId: string): Promise<ServiceResult> {
  const session = useSession()
  if (session.role !== 'leader') return { ok: false, message: '只有族长可以转让族长位置' }
  try {
    const result = await transferLeaderApi(memberId)
    await refreshDemo()
    return { ok: result.ok, message: result.message || '族长已转让' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '转让失败' }
  }
}

/** 读取管理职位名额（副族长/长老），供任命弹窗展示与禁用已达上限的选项 */
export async function fetchRoleLimits(): Promise<Record<string, RoleLimitItem>> {
  try {
    return await getRoleLimits()
  } catch {
    return {}
  }
}

/** 出勤预警：接口失败时降级为空 Map，成员列表照常展示 */
export async function fetchAttendanceWarnings(): Promise<Map<string, AttendanceWarning>> {
  try {
    const list = await getAttendanceWarnings()
    return new Map(list.map((item) => [item.uid, item]))
  } catch {
    return new Map()
  }
}

/** 累计出勤档案：只读，接口失败返回 null，抽屉内展示降级提示 */
export async function fetchAttendanceHistory(memberId: string): Promise<AttendanceHistory | null> {
  try {
    return await getAttendanceHistory(memberId)
  } catch {
    return null
  }
}

/** 兼容旧称号接口：与统一身份设置完全等价 */
export async function grantTitle(memberId: string, title: string, operator: string): Promise<ServiceResult> {
  if (!can('members', useSession())) return { ok: false, message: '当前角色无权设置身份' }
  try {
    const result = await grantTitleApi(memberId, title, operator)
    await refreshDemo()
    return { ok: result.ok, message: result.message || `已设置为「${title}」` }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '授予失败' }
  }
}

/** 导入差异确认：100 人上限由后端强校验。adds 可为纯名字或 Excel 解析出的成员对象 */
export async function importMembersDiff(adds: unknown[], removeIds: string[], allUids: string[], fileName?: string): Promise<ServiceResult> {
  if (!can('members', useSession())) return { ok: false, message: '当前角色无权导入成员' }
  try {
    const result = await importMembersDiffApi(adds, removeIds, allUids, useSession().account || 'system', fileName)
    await refreshDemo()
    return { ok: result.ok, message: (result as { message?: string }).message || '导入完成' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '导入失败' }
  }
}
