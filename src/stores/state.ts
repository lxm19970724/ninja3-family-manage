/** DemoState 类型（独立文件，避免 loader 与 stores/demo 的循环依赖） */
import type {
  AbyssReport, Announcement, AuditRecord, ChangeRecord, ImportRecord,
  Member, Moment, PointLedger, RewardItem, Redemption, Tenant,
} from '@/types'

export interface DemoState {
  tenant: Tenant
  tenants: Tenant[]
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
