/** 加分申请服务：配置加分项 / 成员申请 / 管理端审批 */
import type { PointApplyItem, PointApplication } from '@/types'
import {
  getApplyItems, getMyApplyItems, saveApplyItem, deleteApplyItem,
  submitApply, getMyApplications, getApplications, reviewApplication,
} from '@/api/pointApply'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

export interface ServiceResult { ok: boolean; message: string }

function fail(e: unknown, fallback: string): ServiceResult {
  return { ok: false, message: (e as Error).message || fallback }
}

export async function loadManageItems(enabledOnly = false): Promise<PointApplyItem[]> {
  try { return await getApplyItems(enabledOnly) } catch { return [] }
}
export async function loadMemberItems(): Promise<PointApplyItem[]> {
  try { return await getMyApplyItems() } catch { return [] }
}
export async function loadManageApplications(status?: string): Promise<PointApplication[]> {
  try { return (await getApplications({ status, page: 1, size: 500 })).list ?? [] } catch { return [] }
}
export async function loadMyApplications(status?: string): Promise<PointApplication[]> {
  try { return (await getMyApplications(status)).list ?? [] } catch { return [] }
}

export async function saveItem(item: {
  id?: string; name: string; description: string; points: number; status: string; sortOrder: number
}): Promise<ServiceResult> {
  if (!can('rules', useSession())) return { ok: false, message: '当前角色无权管理加分项' }
  try {
    await saveApplyItem(item, item.id)
    return { ok: true, message: item.id ? '加分项已更新' : '加分项已创建' }
  } catch (e) { return fail(e, '保存失败') }
}

export async function removeItem(id: string): Promise<ServiceResult> {
  if (!can('rules', useSession())) return { ok: false, message: '当前角色无权管理加分项' }
  try {
    await deleteApplyItem(id)
    return { ok: true, message: '加分项已删除' }
  } catch (e) { return fail(e, '删除失败') }
}

export async function apply(itemId: string, reason: string, attachments: string[] = []): Promise<ServiceResult> {
  try {
    await submitApply(itemId, reason, attachments)
    return { ok: true, message: '加分申请已提交，等待审核' }
  } catch (e) { return fail(e, '提交失败') }
}

export async function review(id: string, action: 'approve' | 'reject', reviewNote = ''): Promise<ServiceResult> {
  if (!can('points', useSession())) return { ok: false, message: '当前角色无权审核加分申请' }
  try {
    const operator = useSession().account || '管理端'
    await reviewApplication(id, action, operator, reviewNote)
    await refreshDemo()
    return { ok: true, message: action === 'approve' ? '已通过，积分已发放' : '已驳回' }
  } catch (e) { return fail(e, '审核失败') }
}
