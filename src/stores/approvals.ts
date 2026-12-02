/**
 * 审批消息中心：聚合加分申请、扣分申诉、兑换申请，供侧栏与顶栏消息入口展示。
 * 条目携带审批管理页路由与 type，点击后自动定位到对应条目。
 */
import { computed, ref } from 'vue'
import { can, useSession } from './session'
import { useDemo } from './demo'
import { loadManageApplications } from '@/services/pointApply'
import { loadDeductions } from '@/services/pointDeduct'
import { loadLedgerAppeals } from '@/services/points'
import type { PointDeduction, PointLedger } from '@/types'

export interface ApprovalItem {
  id: string
  kind: 'point' | 'deduct' | 'adjust' | 'redemption'
  kindLabel: string
  title: string
  applicant: string
  detail: string
  time: string
  /** 审批管理页路由（含 type/focus 用于定位条目） */
  path: string
}

const pointApplications = ref<Awaited<ReturnType<typeof loadManageApplications>>>([])
const deductAppeals = ref<PointDeduction[]>([])
const ledgerAppeals = ref<PointLedger[]>([])

/** 可访问积分管理时拉取待审事项；其他角色保持空列表，避免无效请求 */
export async function refreshApprovals(): Promise<void> {
  if (!can('points', useSession())) {
    pointApplications.value = []
    deductAppeals.value = []
    ledgerAppeals.value = []
    return
  }
  const [apps, appeals, ledger] = await Promise.all([
    loadManageApplications('pending'),
    loadDeductions('appealed'),
    loadLedgerAppeals('appealed'),
  ])
  pointApplications.value = apps
  deductAppeals.value = appeals
  ledgerAppeals.value = ledger
}

export function clearApprovals(): void {
  pointApplications.value = []
  deductAppeals.value = []
  ledgerAppeals.value = []
}

export const approvalItems = computed<ApprovalItem[]>(() => {
  const demo = useDemo()
  const session = useSession()
  const items: ApprovalItem[] = []

  if (can('points', session)) {
    pointApplications.value.filter((app) => app.status === 'pending').forEach((app) => {
      items.push({
        id: app.id,
        kind: 'point',
        kindLabel: '加分申请',
        title: `${app.itemName} · +${app.points} 分`,
        applicant: demo.members.find((m) => m.id === app.memberId)?.nameDisplay ?? app.memberId,
        detail: app.reason || '未填写理由',
        time: app.appliedAt,
        path: `/approvals?type=point&focus=${encodeURIComponent(app.id)}`,
      })
    })
    deductAppeals.value.filter((d) => d.status === 'appealed').forEach((d) => {
      items.push({
        id: d.id,
        kind: 'deduct',
        kindLabel: '积分申诉',
        title: `${d.itemName} · -${d.points} 分`,
        applicant: demo.members.find((m) => m.id === d.memberId)?.nameDisplay ?? d.memberId,
        detail: d.appealReason || d.reason || '成员已发起申诉',
        time: d.appealedAt || d.createdAt,
        path: `/approvals?type=deduct&focus=${encodeURIComponent(d.id)}`,
      })
    })
    ledgerAppeals.value.filter((a) => a.appealStatus === 'appealed').forEach((a) => {
      items.push({
        id: a.id,
        kind: 'adjust',
        kindLabel: '调整申诉',
        title: `管理员减分 · ${a.amount} 分`,
        applicant: a.memberName || demo.members.find((m) => m.id === a.memberId)?.nameDisplay || a.memberId,
        detail: a.appealReason || a.reason || '成员已发起申诉',
        time: a.appealedAt || a.time,
        path: `/approvals?type=adjust&focus=${encodeURIComponent(a.id)}`,
      })
    })
  }

  if (can('redemptions', session)) {
    demo.redemptions.filter((item) => item.status === 'pending').forEach((item) => {
      items.push({
        id: item.id,
        kind: 'redemption',
        kindLabel: '兑换申请',
        title: item.itemName,
        applicant: demo.members.find((m) => m.id === item.memberId)?.nameDisplay ?? item.memberId,
        detail: item.contact || item.note || '兑换待审核',
        time: item.applied,
        path: `/approvals?type=redemption&focus=${encodeURIComponent(item.id)}`,
      })
    })
  }

  return items.sort((a, b) => String(b.time).localeCompare(String(a.time)))
})
