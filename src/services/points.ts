/** 积分服务：批量调整、规则启停、核对流水（真实后端接口） */
import {
  adjustPointsApi, checkLedgerApi, toggleRuleApi, saveRuleApi, deleteRuleApi,
  appealLedgerApi, getLedgerAppealsApi, reviewLedgerAppealApi,
  type PointRulePayload,
} from '@/api/points'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

/** 批量调整积分并写流水，返回实际调整人数 */
export async function adjustPoints(memberIds: string[], amount: number, reason: string, operator: string): Promise<number> {
  if (!can('points', useSession()) || amount === 0 || memberIds.length === 0) return 0
  try {
    const count = await adjustPointsApi({ memberIds, amount, reason, operator })
    await refreshDemo()
    return count
  } catch {
    return 0
  }
}

/** 追加一条 0 变动核对流水（后端权威记录） */
export async function checkLedger(): Promise<boolean> {
  if (!can('points', useSession())) return false
  try {
    await checkLedgerApi()
    await refreshDemo()
    return true
  } catch {
    return false
  }
}

/** 规则启停 */
export async function toggleRule(ruleId: string, currentEnabled: boolean): Promise<boolean> {
  if (!can('rules', useSession())) return false
  try {
    await toggleRuleApi(ruleId, !currentEnabled)
    await refreshDemo()
    return true
  } catch {
    return false
  }
}

/** 家族管理保存加减分规则 */
export async function saveRRule(payload: PointRulePayload): Promise<{ ok: boolean; message: string }> {
  if (!can('rules', useSession())) return { ok: false, message: '当前角色无权修改积分规则' }
  try {
    await saveRuleApi(payload)
    await refreshDemo()
    return { ok: true, message: payload.id ? '规则已更新' : '规则已创建' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '规则保存失败' }
  }
}

/** 成员对管理员手动减分发起申诉 */
export async function submitLedgerAppeal(ledgerId: string, reason: string, attachments: string[] = []): Promise<{ ok: boolean; message: string }> {
  try {
    await appealLedgerApi(ledgerId, reason, attachments)
    await refreshDemo()
    return { ok: true, message: '申诉已提交，等待家族管理审核' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '申诉提交失败' }
  }
}

/** 管理端：手动减分流水申诉列表 */
export async function loadLedgerAppeals(status = 'appealed') {
  if (!can('points', useSession())) return []
  try { return await getLedgerAppealsApi(status) } catch { return [] }
}

/** 管理端：审核手动减分流水申诉 */
export async function reviewLedgerAppeal(
  ledgerId: string, action: 'approve' | 'reject', note: string,
): Promise<{ ok: boolean; message: string }> {
  if (!can('points', useSession())) return { ok: false, message: '当前角色无权审核积分申诉' }
  try {
    await reviewLedgerAppealApi(ledgerId, action, note, useSession().account || '管理端')
    await refreshDemo()
    return { ok: true, message: action === 'approve' ? '申诉通过，积分已返还' : '申诉已驳回，扣分维持' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '申诉审核失败' }
  }
}

/** 家族管理删除规则 */
export async function removeRule(ruleId: string): Promise<{ ok: boolean; message: string }> {
  if (!can('rules', useSession())) return { ok: false, message: '当前角色无权删除积分规则' }
  try {
    await deleteRuleApi(ruleId)
    await refreshDemo()
    return { ok: true, message: '规则已删除' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '规则删除失败' }
  }
}
