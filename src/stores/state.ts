/** DemoState 类型（独立文件，避免 loader 与 stores/demo 的循环依赖） */
import type {
  AbyssReport, Announcement, AuditRecord, ChangeRecord, ImportRecord,
  Member, Moment, PointLedger, RewardItem, Redemption, Tenant,
} from '@/types'
import type { MeOverview } from '@/api/dashboard'

export interface DemoState {
  tenant: Tenant
  tenants: Tenant[]
  /** 成员端地区分布聚合（member 无权读取成员明细，用此替代） */
  meOverview: MeOverview | null
  members: Member[]
  abyssReport: AbyssReport
  ledger: PointLedger[]
  items: RewardItem[]
  redemptions: Redemption[]
  announcements: Announcement[]
  moments: Moment[]
  changes: ChangeRecord[]
  imports: ImportRecord[]
  audit: AuditRecord[]
  settledWeeks: string[]
}
