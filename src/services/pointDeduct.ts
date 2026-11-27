/** 扣分服务：减分项配置 / 管理员扣分 / 成员申诉 / 审批申诉 */
import type { PointDeductItem, PointDeduction } from '@/types'
import {
  getDeductItems, saveDeductItem as saveDeductItemApi, deleteDeductItem,
  deductPoints, getDeductions, reviewAppeal, getMyDeductions, submitAppeal,
} from '@/api/pointDeduct'
import type { ServiceResult } from './pointApply'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

function fail(e: unknown, fallback: string): ServiceResult {
  return { ok: false, message: (e as Error).message || fallback }
}

export async function loadDeductItems(enabledOnly = false): Promise<PointDeductItem[]> {
  try { return await getDeductItems(enabledOnly) } catch { return [] }
}

export async function saveDeductItem(item: {
  id?: string; name: string; description: string; points: number; status: string; sortOrder: number
}): Promise<ServiceResult> {
  if (!can('rules', useSession())) return { ok: false, message: '当前角色无权管理减分项' }
  try {
    await saveDeductItemApi(item, item.id)
    return { ok: true, message: item.id ? '减分项已更新' : '减分项已创建' }
  } catch (e) { return fail(e, '保存失败') }
}

export async function removeDeductItem(id: string): Promise<ServiceResult> {
  if (!can('rules', useSession())) return { ok: false, message: '当前角色无权管理减分项' }
  try {
    await deleteDeductItem(id)
    return { ok: true, message: '减分项已删除' }
  } catch (e) { return fail(e, '删除失败') }
}

export async function loadDeductions(status?: string): Promise<PointDeduction[]> {
  if (!can('points', useSession())) return []
  try { return (await getDeductions({ status, page: 1, size: 500 })).list ?? [] } catch { return [] }
}

export async function registerDeduction(payload: {
  memberId: string; itemId: string; reason: string
}): Promise<ServiceResult> {
  if (!can('points', useSession())) return { ok: false, message: '当前角色无权登记扣分' }
  try {
    await deductPoints({ ...payload, operator: useSession().account || '管理端' })
    await refreshDemo()
    return { ok: true, message: '扣分已登记并即时生效' }
  } catch (e) { return fail(e, '扣分登记失败') }
}

export async function reviewDeductAppeal(
  id: string, action: 'approve' | 'reject', note: string,
): Promise<ServiceResult> {
  if (!can('points', useSession())) return { ok: false, message: '当前角色无权审核扣分申诉' }
  try {
    await reviewAppeal(id, { action, note, operator: useSession().account || '管理端' })
    await refreshDemo()
    return {
      ok: true,
      message: action === 'approve' ? '申诉通过，积分已返还' : '申诉已驳回，扣分维持',
    }
  } catch (e) { return fail(e, '申诉审核失败') }
}

export async function loadMyDeductions(): Promise<PointDeduction[]> {
  try { return (await getMyDeductions()).list ?? [] } catch { return [] }
}

export async function appealDeduction(id: string, reason: string): Promise<ServiceResult> {
  try {
    await submitAppeal(id, reason)
    return { ok: true, message: '申诉已提交，等待管理员审核' }
  } catch (e) { return fail(e, '申诉提交失败') }
}
