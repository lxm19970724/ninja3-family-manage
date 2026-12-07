/**
 * 三端共享类型定义（规范源 · 三端同步）
 * 约定：UID 一律 string；日期 YYYY-MM-DD；时间 YYYY-MM-DD HH:mm。
 */

/** ===== 基础联合类型 ===== */
export type AppMode = 'dev' | 'family'
export type Role = 'dev' | 'admin' | 'leader' | 'vice' | 'elder' | 'member'
export type FamilyRole = Exclude<Role, 'dev'>
export type MemberStatus = 'active' | 'left' | 'removed'
export type TenantStatus = 'active' | 'expiring' | 'expired' | 'locked'
export type LedgerType = 'rule' | 'manual' | 'redeem' | 'refund' | 'init' | 'apply' | 'deduct' | 'appeal'
export type RuleType = 'tier' | 'rank' | 'damage' | 'abyss' | 'manual'
export type ChangeType = 'join' | 'left' | 'removed' | 'role' | 'info' | 'redeem' | 'init'
export type SourceType = 'import-user' | 'import-abyss' | 'import-points' | 'manual' | 'system' | 'member'
export type RedeemStatus = 'pending' | 'approved' | 'fulfilled' | 'rejected'
export type ItemStatus = 'on' | 'off'

/** 字段来源标注（PRD v1.3 §0.1.2）：真实 Excel 值 vs 前端演示合成 */
export type FieldSource = 'excel' | 'synthetic'
/** 逐字段来源元数据，供 UI 展示「来源：…」与审计说明 */
export type FieldSourceMap<T> = Partial<Record<keyof T, FieldSource>>

/** 所有页面 ID（与路由 path / PRD 页面 ID 一一对应） */
export type PageId =
  | 'dev-overview' | 'dev-tenants' | 'dev-new' | 'dev-billing' | 'dev-accounts' | 'dev-log' | 'dev-settings'
  | 'dashboard' | 'members' | 'changes' | 'abyss' | 'records' | 'points' | 'rules'
  | 'rewards' | 'redemptions' | 'approvals' | 'content' | 'subscription' | 'settings' | 'audit'
  | 'admin-home' | 'admin-settings' | 'leader-appoint'
  | 'my-overview' | 'my-records' | 'my-points' | 'my-shop'
  | 'my-requests' | 'my-notices' | 'my-moments' | 'my-profile' | 'my-team' | 'mobile'
  | 'home' | 'shop' | 'requests' | 'profile' | 'manage' | 'moments'

/** ===== 核心实体 ===== */
export interface Member {
  /** M001...（前端演示合成） */
  id: string
  /** Excel「UID」，字符串，防精度丢失（真实 Excel） */
  account: string
  /** Excel「昵称」真值，可含 emoji / 组合字符（真实 Excel，不改写） */
  name: string
  /** 展示名：剥离 Excel 昵称中的组合字符（花体装饰符）后的可读文本，供 UI 渲染 */
  nameDisplay: string
  /** 前端演示合成；种子账号除外 */
  role: FamilyRole
  /** 原 Excel 缺失 → null，UI 显示「—」 */
  job: string | null
  level: number | null
  /** 家族身份（族长/副族长/长老/豪杰/精英/新锐/成员） */
  title: string
  /** 可用积分（前端演示合成） */
  points: number
  /** 冻结积分（保留兼容旧数据；兑换已改为提交即扣，不再产生冻结） */
  frozen: number
  status: MemberStatus
  /** YYYY-MM-DD，截取自 Excel「成员加入时间」 */
  join: string
  lastActive: string
  /** T1..T10（前端演示合成） */
  team: string | null
  captain: boolean
  province: string
  city: string
  district: string
  /** 所在区县 6 位行政区划码，用于地区下钻聚合 */
  regionCode?: string
  accountStatus: 'active' | 'disabled'
  lastLogin: string
  /** 来自深渊战报「挑战次数」（真实 Excel） */
  challengeCount: number
  /** 成员头像：preset:N（内置预设）/api/files/avatars/...（上传），空=默认渐变头像 */
  avatar?: string
  /** 逐字段来源标注；渲染层可据此显示「来源：前端演示合成」 */
  source?: FieldSourceMap<Member>
}

export interface AbyssReportRow {
  rank: number
  name: string
  /** 展示名：剥离组合字符后的可读文本 */
  nameDisplay: string
  uid: string
  damage: number
  challenges: number
  /** 由桥接计算，不来自 Excel */
  qualified?: boolean
  points?: number
  /** 伤害=0 且 挑战=0 的真实未参与记录（第 93–100 名），UI 灰显保留、不得过滤 */
  absent?: boolean
  /** 家族管理的出勤报备标记：leave=已请假 / unexcused=未请假；缺省=未标记。
   *  仅用于出勤预警展示拆分，不改变缺勤次数与预警等级 */
  leaveMark?: 'leave' | 'unexcused'
}

export interface AbyssReport {
  id?: string
  title: string
  file: string
  week: string
  date: string
  uploadedAt: string
  uploadedBy: string
  rows: AbyssReportRow[]
}

export interface Tier { from: number; to: number; points: number }
export interface OverRule {
  rank: number
  minChallenges: number
  points: number
  /** 自动触发方式：upload=每次上传战报按优先级匹配；monthEnd=本月最后周五按达标次数奖励；monthEndAbsent=本月最后周五按未参与次数扣分 */
  trigger?: 'upload' | 'monthEnd' | 'monthEndAbsent'
  /** monthEnd：单次伤害达标线 */
  damageFloor?: number
  /** monthEnd：本月需达标次数（默认 4） */
  qualifiedTimes?: number
  /** monthEnd：达标奖励分（负数为减分） */
  bonus?: number
  /** monthEndAbsent：本月请假（未参与 + 混三）次数达到该值即扣分（x） */
  missedTimes?: number
  /** monthEndAbsent：请假达标时扣除的分值（-xx，填正数） */
  missedPenalty?: number
  /** monthEndAbsent：混三判定——单次挑战次数低于该值算请假（<=0 不启用） */
  lowChallenge?: number
  /** upload：伤害门槛匹配方向。true=伤害低于门槛时命中（低伤害扣分）；默认 false=伤害≥门槛时命中 */
  damageBelow?: boolean

  // ---- v2 结构化模型 ----
  /** 模型版本：2=结构化；空=旧版 */
  specVersion?: number
  /** MANUAL_BATCH / MANUAL_MEMBER / ON_UPLOAD / ON_MONTH_END */
  triggerType?: TriggerType
  /** ABYSS_ROW / ALL_MEMBERS / SPECIFIED_MEMBERS */
  scope?: RuleScope
  /** AND（默认）/ OR */
  conditionJoin?: 'AND' | 'OR'
  conditions?: RuleCondition[]
  action?: RuleAction
  /** PER_REPORT / PER_MONTH / NONE */
  idempotency?: 'PER_REPORT' | 'PER_MONTH' | 'NONE'
  memberIds?: string[]
  validFrom?: string
  validUntil?: string
  /** qualifiedMonth 条件的单次伤害达标线 */
  qualifiedFloor?: number
}

export type TriggerType = 'MANUAL_BATCH' | 'MANUAL_MEMBER' | 'ON_UPLOAD' | 'ON_MONTH_END'
export type RuleScope = 'ABYSS_ROW' | 'ALL_MEMBERS' | 'SPECIFIED_MEMBERS'
export type ConditionField = 'rank' | 'damage' | 'challenges' | 'attendanceMonth' | 'leaveMonth' | 'qualifiedMonth' | 'points' | 'role' | 'status'
export type ConditionOp = 'gte' | 'lte' | 'gt' | 'lt' | 'eq' | 'ne' | 'between' | 'in'

export interface RuleCondition {
  field: ConditionField
  op: ConditionOp
  value: number | string | number[]
  value2?: number
}

export interface RuleAction {
  mode: 'FIXED' | 'TIER' | 'FORMULA'
  points?: number
  tiers?: Tier[]
  formula?: string
  cap?: number
}

export interface PointRule {
  id: string
  name: string
  desc: string
  type: RuleType
  cond: string
  formula: string
  points: number
  cap: number
  priority: number
  enabled: boolean
  tiers?: Tier[]
  over?: OverRule
  threshold?: number
}

export interface PointLedger {
  id: string
  memberId: string
  time: string
  amount: number
  type: LedgerType
  reason: string
  operator: string
  /** 后端按账号回填的展示昵称；未重启后端时为空，由前端兜底 */
  operatorName?: string
  /** 后端回填的操作人家族角色，如族长/副族长/长老 */
  operatorRole?: string
  /** 管理端申诉列表用：流水所属成员昵称 */
  memberName?: string
  /** 手动减分申诉：none / appealed / approved / rejected */
  appealStatus?: string
  appealReason?: string
  appealAttachments?: string[]
  appealedAt?: string
  appealReviewer?: string
  appealReviewedAt?: string
  appealReviewNote?: string
}

export interface RewardItem {
  id: string
  name: string
  desc: string
  cost: number
  stock: number
  limit: number
  status: ItemStatus
  glyph: string
  g1: string
  g2: string
}

export interface TimelineEntry { t: string; text: string; who: string }

export interface Redemption {
  id: string
  memberId: string
  itemId: string
  itemName: string
  cost: number
  status: RedeemStatus
  applied: string
  contact: string
  note: string
  reviewer: string
  /** 审核说明/驳回原因 */
  reviewNote?: string
  timeline: TimelineEntry[]
}

export interface Announcement {
  id: string
  kind: '公告' | '通知'
  title: string
  content: string
  image: string | null
  pinned: boolean
  status: 'published' | 'draft'
  publishedAt: string
  publisher: string
  auto?: boolean
  tag?: string
  /** 可见队伍ID：空=全家族；非空=仅该队成员与管理端可见 */
  teamId?: string | null
}

export interface Comment { name: string; text: string }

export interface Moment {
  id: string
  memberId: string
  /** 作者昵称 / 头像：后端从成员表填充，避免只拿到 M 开头的内部 ID */
  memberName?: string
  memberAvatar?: string
  content: string
  images: string[]
  time: string
  likes: number
  comments: Comment[]
}

export interface ChangeRecord {
  id: string
  date: string
  time: string
  memberId: string | null
  name: string
  type: ChangeType
  desc: string
  source: SourceType
  operator: string
}

export interface ImportRecord {
  id: string
  type: 'user' | 'abyss' | 'points'
  file: string
  rows: number
  ok: number
  warn: number
  err: number
  time: string
  status: 'success' | 'partial' | 'failed'
}

export interface AuditRecord {
  id: string
  time: string
  who: string
  role: string
  action: string
  target: string
  ip: string
}

export interface Team { id: string; name: string; note: string }
export interface AdminAccount {
  account: string
  name: string
  status: 'active' | 'disabled'
  createdAt: string
  lastLogin: string
  issuer: string
}

/**
 * 家族级权限配置（每租户独立，可在「家族设置」中调整）。
 * - pointRoles：允许接触兑换商城/兑换审批的管理角色；积分管理页（手动加减分、流水）默认对家族管理角色开放。
 * - distributedAccounts：租户端分发的管理账号，一律不授予积分/兑换权限（权限不变）。
 * 成员角色的个人积分页始终可用，不受 pointRoles 影响。
 */
export interface TenantPermissions {
  pointRoles: FamilyRole[]
  distributedAccounts: string[]
}

/** 家族统一阈值：出勤请假 / 战报统计 / 成员队伍 / 积分奖励 */
export interface FamilyThresholds {
  /** 每周最多请假次数，超过即预警；0 = 不允许请假 */
  weeklyLeaveLimit: number
  /** 月度请假自动扣分线 */
  monthlyLeaveLimit: number
  /** 混三挑战次数上限，低于该值计为请假；0 = 不启用 */
  lowChallenge: number
  /** 混三挑战次数下限，低于该值视为未参与 */
  mixed3MinChallenges: number
  /** danger 预警追加次数（扣分线 + 该值） */
  dangerExtraLeaves: number
  /** 最低伤害：战报达标判定线 */
  damageFloor: number
  /** 每队人数上限（含队长） */
  teamSizeLimit: number
  /** 家族成员上限（仍受套餐席位限制） */
  memberLimit: number
  /** 副族长名额，0 = 不限 */
  viceLimit: number
  /** 长老名额，0 = 不限 */
  elderLimit: number
  /** 请假达标扣除分值 */
  missedPenalty: number
  /** 全勤加分要求本月达标次数 */
  qualifiedTimes: number
  /** 全勤达标奖励分 */
  qualifiedBonus: number
}

export const DEFAULT_THRESHOLDS: FamilyThresholds = {
  weeklyLeaveLimit: 1,
  monthlyLeaveLimit: 2,
  lowChallenge: 15,
  mixed3MinChallenges: 3,
  dangerExtraLeaves: 2,
  damageFloor: 50_000_000,
  teamSizeLimit: 10,
  memberLimit: 100,
  viceLimit: 2,
  elderLimit: 4,
  missedPenalty: 20,
  qualifiedTimes: 4,
  qualifiedBonus: 15,
}

export interface Tenant {
  id: string
  name: string
  short: string
  server: string
  level: number
  leader: string
  /** 家族头像地址（http/https），为空时按首字生成渐变头像 */
  avatar: string
  cap: number
  /** 家族注册地（省/直辖市全称），成员分布飞线的汇聚终点 */
  registrationRegion: string
  founded: string
  motto: string
  createdAt: string
  plan: '旗舰版' | '标准版' | '基础版'
  seats: number
  expireAt: string
  status: TenantStatus
  admin: AdminAccount
  /** 家族自定义权限：积分/兑换按角色开放 + 分发账号拦截 */
  permissions: TenantPermissions
  /** 家族统一阈值配置 */
  thresholds: FamilyThresholds
  teams: Team[]
  members: Member[]
  abyssReport: AbyssReport
  announcements: Announcement[]
  moments: Moment[]
  items: RewardItem[]
  redemptions: Redemption[]
  rules: PointRule[]
  ledger: PointLedger[]
  changes: ChangeRecord[]
  imports: ImportRecord[]
  audit: AuditRecord[]
}

export interface RegionNode { code: string; name: string; children?: RegionNode[] }

/** ===== 会话 / 菜单 / 响应 ===== */
export interface AppSession {
  authed: boolean
  role: Role
  /** 统一身份展示值（族长/副族长/长老/豪杰/…），优先于 role 的中文名 */
  identity?: string
  /** 家族名称：由登录信息下发，用于侧栏/顶栏展示 */
  familyName?: string
  /** 账号显示名：平台分发账号即为家族名称 */
  name?: string
  /** 当前成员头像：preset:N 或上传路径，由 /auth/me 与登录响应下发 */
  avatar?: string
  tenantId: string
  account: string
  /** 地区资料补录提示是否显示（弱验证，可关闭） */
  regionPromptOpen: boolean
  /** 本次会话是否已关闭提示，避免重复弹出 */
  regionPromptDismissed: boolean
}

export interface MenuItem { id: PageId; name: string; icon: string; badge?: 'approval' | 'pending' | 'myPending' | 'content' }
export interface MenuGroup { label: string; items: MenuItem[] }

/** Mock 服务层统一响应，便于未来替换真实 API */
export interface MockResult<T> { code: 0 | 1; data: T; message: string }

/** ===== 关键操作入参 / 出参 ===== */
export interface SettleInput { week: string; operator: string; createMissing: boolean; reportId?: string }
export interface SettleIssue {
  kind: 'over-cap' | 'zero-damage' | 'duplicate'
  uid?: string
  message: string
}
export interface SettleDetail extends AbyssReportRow { memberId: string | null; ruleHit: string }
export interface SettleResult {
  ok: boolean
  issues: SettleIssue[]
  details: SettleDetail[]
  granted: { memberId: string; points: number }[]
  ledger: PointLedger[]
}
export interface RedeemInput { memberId: string; itemId: string; contact: string; note: string }

/** ===== 加分项配置与成员加分申请 ===== */
export interface PointApplyItem {
  id: string
  tenantId: string
  name: string
  description: string
  points: number
  status: 'on' | 'off'
  sortOrder: number
  createdAt: string
}
export interface PointApplication {
  id: string
  tenantId: string
  memberId: string
  itemId: string
  itemName: string
  points: number
  reason: string
  /** 申请附件图片 URL（最多 3 张） */
  attachments?: string[]
  status: 'pending' | 'approved' | 'rejected'
  appliedAt: string
  reviewer: string
  reviewedAt: string
  /** 审核说明/驳回原因 */
  reviewNote?: string
}

/** ===== 减分项配置、管理员扣分与成员申诉 ===== */
export interface PointDeductItem {
  id: string
  tenantId: string
  name: string
  description: string
  points: number
  status: 'on' | 'off'
  sortOrder: number
  createdAt: string
}

/** 扣分记录：active=扣分生效 / appealed=申诉待审核 / revoked=申诉通过返还 / rejected=申诉驳回 */
export interface PointDeduction {
  id: string
  tenantId: string
  memberId: string
  itemId: string
  itemName: string
  points: number
  reason: string
  status: 'active' | 'appealed' | 'revoked' | 'rejected'
  operator: string
  /** 后端按账号回填的登记人昵称；未重启后端时为空 */
  operatorName?: string
  createdAt: string
  appealReason: string
  appealedAt: string
  reviewer: string
  reviewedAt: string
  reviewNote: string
}
