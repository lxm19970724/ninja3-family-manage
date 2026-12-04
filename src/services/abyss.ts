/** 深渊结算服务（真实后端接口）：结算幂等与积分发放由后端事务保证 */
import type { AbyssReport, SettleInput, SettleResult } from '@/types'
import {
  importReportApi, isWeekSettledApi, setReportLeaveMarkApi, settleWeekApi,
  type AbyssImportPayload, type LeaveMark,
} from '@/api/abyss'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

export interface SettleOutcome {
  ok: boolean
  message: string
  result: SettleResult
}

function emptyResult(): SettleResult {
  return { ok: false, issues: [], details: [], granted: [], ledger: [] }
}

/** 查询周次是否已结算（后端为幂等事实源） */
export async function isWeekSettled(week: string): Promise<boolean> {
  try {
    return await isWeekSettledApi(week)
  } catch {
    return false
  }
}

/** 导入深渊挑战战绩表：后端保存战报并为表中 UID 自动开号/退出锁定 */
export async function importAbyssReport(payload: AbyssImportPayload): Promise<{ ok: boolean; message: string }> {
  if (!can('records', useSession())) return { ok: false, message: '当前角色无权导入战报' }
  try {
    const result = await importReportApi(payload)
    if (result.ok) await refreshDemo()
    return { ok: result.ok, message: result.message || (result.ok ? '战报导入完成' : '战报导入失败') }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '战报导入失败' }
  }
}

/** 设置战报行出勤标记：请假 / 未请假 / 清除；只影响预警展示拆分，不改积分 */
export async function updateReportLeaveMark(
  reportId: string,
  uid: string,
  mark: LeaveMark,
): Promise<{ ok: boolean; message: string; report?: AbyssReport }> {
  if (!can('records', useSession())) return { ok: false, message: '当前角色无权标记出勤' }
  try {
    const report = await setReportLeaveMarkApi(reportId, {
      uid, mark, operator: useSession().account || '系统',
    })
    return { ok: true, message: mark === 'leave' ? '已标记为请假' : mark === 'unexcused' ? '已标记为未请假' : '已清除出勤标记', report }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '出勤标记保存失败' }
  }
}

/**
 * 战报结算：后端负责自动开号、积分发放、流水写入与幂等。
 */
export async function settleWeek(input: SettleInput): Promise<SettleOutcome> {
  if (!can('records', useSession())) {
    return { ok: false, message: '当前角色无权结算战报', result: emptyResult() }
  }
  try {
    const result = await settleWeekApi(input)
    if (result.ok) await refreshDemo()
    const grantedCount = result.granted?.length ?? 0
    const ledgerCount = result.ledger?.length ?? 0
    return {
      ok: result.ok,
      message: result.ok
        ? `${input.week} 结算完成：${grantedCount} 人获得积分，新增 ${ledgerCount} 条流水`
        : (result as unknown as { message?: string }).message || result.issues?.[0]?.message || '结算校验未通过',
      result: result as unknown as SettleResult,
    }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '结算失败', result: emptyResult() }
  }
}
