/**
 * 后端实体 → 前端类型的字段适配。
 * 后端 snake_case / 语义化命名与前端历史 mock 类型有差异，统一在此转换，
 * 让页面继续按原有字段名读取（desc / join / rows / limit ...）。
 */
import type {
  Announcement,
  AuditRecord,
  ChangeRecord,
  ImportRecord,
  Member,
  Moment,
  PointLedger,
  PointRule,
  Redemption,
  RewardItem,
  Tenant,
  AbyssReport,
  Team,
} from '@/types'
import { DEFAULT_THRESHOLDS } from '@/types'
import type { BackendTenant, BackendTenantConfig } from './tenant'
import { displayName, splitNameUid } from '@/utils/displayName'

/** LocalDateTime "2026-11-24T10:30:00" → "2026-11-24 10:30"；LocalDate 原样 */
export function fmtTime(value: unknown): string {
  if (!value) return ''
  if (typeof value === 'string') {
    return value.replace('T', ' ').slice(0, 16)
  }
  return String(value)
}

export function fmtDate(value: unknown): string {
  if (!value) return ''
  return String(value).slice(0, 10)
}

export function adaptMember(raw: Record<string, unknown>): Member {
  return {
    id: String(raw.id ?? ''),
    account: String(raw.account ?? ''),
    // 昵称里的 Unicode 组合装饰符（删除线/附加音标等）在中文语境显示异常，仅展示层剥离；后端真值不变
    name: displayName(String(raw.name ?? '')),
    nameDisplay: displayName(String(raw.nameDisplay ?? raw.name ?? '')),
    role: (raw.role ?? 'member') as Member['role'],
    job: (raw.job as string | null) ?? null,
    level: (raw.level as number | null) ?? null,
    title: String(raw.title ?? ''),
    points: Number(raw.points ?? 0),
    frozen: Number(raw.frozen ?? 0),
    status: (raw.status ?? 'active') as Member['status'],
    join: fmtDate(raw.joinDate ?? raw.join),
    lastActive: String(raw.lastActive ?? ''),
    team: (raw.team as string | null) ?? null,
    captain: Boolean(raw.captain),
    province: String(raw.province ?? ''),
    city: String(raw.city ?? ''),
    district: String(raw.district ?? ''),
    regionCode: raw.regionCode ? String(raw.regionCode) : undefined,
    accountStatus: (raw.accountStatus ?? 'active') as Member['accountStatus'],
    lastLogin: fmtTime(raw.lastLogin),
    challengeCount: Number(raw.challengeCount ?? 0),
    avatar: raw.avatar ? String(raw.avatar) : undefined,
    source: (raw.source ?? {}) as Member['source'],
  }
}

export function adaptChangeRecord(raw: Record<string, unknown>): ChangeRecord {
  const time = fmtTime(raw.time)
  return {
    id: String(raw.id ?? ''),
    date: time.slice(0, 10),
    time,
    memberId: (raw.memberId as string | null) ?? null,
    name: displayName(String(raw.name ?? '')),
    type: (raw.type ?? 'info') as ChangeRecord['type'],
    desc: String(raw.description ?? raw.desc ?? ''),
    source: (raw.source ?? 'manual') as ChangeRecord['source'],
    operator: String(raw.operator ?? ''),
  }
}

export function adaptImportRecord(raw: Record<string, unknown>): ImportRecord {
  return {
    id: String(raw.id ?? ''),
    type: (raw.type ?? 'user') as ImportRecord['type'],
    file: String(raw.file ?? ''),
    rows: Number(raw.rowCount ?? raw.rows ?? 0),
    ok: Number(raw.okCount ?? raw.ok ?? 0),
    warn: Number(raw.warnCount ?? raw.warn ?? 0),
    err: Number(raw.errCount ?? raw.err ?? 0),
    time: fmtTime(raw.time),
    status: (raw.status ?? 'success') as ImportRecord['status'],
  }
}

export function adaptAuditRecord(raw: Record<string, unknown>): AuditRecord {
  return {
    id: String(raw.id ?? ''),
    time: fmtTime(raw.time),
    who: String(raw.who ?? ''),
    role: String(raw.role ?? ''),
    action: String(raw.action ?? ''),
    target: String(raw.target ?? ''),
    ip: String(raw.ip ?? ''),
  }
}

export function adaptAbyssReport(raw: Record<string, unknown>): AbyssReport {
  const rows = (Array.isArray(raw.rows) ? raw.rows : []) as Record<string, unknown>[]
  return {
    id: raw.id === undefined ? undefined : String(raw.id),
    title: String(raw.title ?? ''),
    file: String(raw.file ?? ''),
    week: String(raw.week ?? ''),
    date: String(raw.date ?? ''),
    uploadedAt: fmtTime(raw.uploadedAt),
    uploadedBy: String(raw.uploadedBy ?? ''),
    rows: rows.map((row) => {
      // 兼容历史数据：UID 列可能存的是「昵称（UID）」整串，展示时强制拆开
      const parts = splitNameUid(row.uid)
      const uid = parts.uid || String(row.uid ?? '')
      const rawName = String(row.nameDisplay ?? row.name ?? '')
      let name = displayName(rawName)
      if (!name || name === '战报成员' || name.startsWith('战报成员 ')) {
        name = displayName(parts.name || '')
      }
      return {
        rank: Number(row.rank ?? 0),
        name,
        nameDisplay: name,
        uid,
        damage: Number(row.damage ?? 0),
        challenges: Number(row.challenges ?? 0),
        qualified: row.qualified as boolean | undefined,
        points: row.points as number | undefined,
        absent: row.absent as boolean | undefined,
        leaveMark: row.leaveMark === 'leave' || row.leaveMark === 'unexcused'
          ? row.leaveMark : undefined,
      }
    }),
  }
}

export function adaptPointRule(raw: Record<string, unknown>): PointRule {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    desc: String(raw.description ?? raw.desc ?? ''),
    type: (raw.type ?? 'manual') as PointRule['type'],
    cond: String(raw.cond ?? ''),
    formula: String(raw.formula ?? ''),
    points: Number(raw.points ?? 0),
    cap: Number(raw.cap ?? 0),
    priority: Number(raw.priority ?? 0),
    enabled: Boolean(raw.enabled),
    tiers: raw.tiers as PointRule['tiers'],
    over: raw.over as PointRule['over'],
    threshold: raw.threshold as number | undefined,
  }
}

export function adaptPointLedger(raw: Record<string, unknown>): PointLedger {
  return {
    id: String(raw.id ?? ''),
    memberId: String(raw.memberId ?? ''),
    time: fmtTime(raw.time),
    amount: Number(raw.amount ?? 0),
    type: (raw.type ?? 'manual') as PointLedger['type'],
    reason: String(raw.reason ?? ''),
    operator: String(raw.operator ?? ''),
    operatorName: raw.operatorName == null ? undefined : String(raw.operatorName),
    operatorRole: raw.operatorRole == null ? undefined : String(raw.operatorRole),
    memberName: raw.memberName == null ? undefined : String(raw.memberName),
    appealReason: raw.appealReason == null ? undefined : String(raw.appealReason),
    appealStatus: raw.appealStatus == null ? undefined : String(raw.appealStatus),
    appealedAt: raw.appealedAt == null ? undefined : String(raw.appealedAt),
    appealReviewer: raw.appealReviewer == null ? undefined : String(raw.appealReviewer),
    appealReviewedAt: raw.appealReviewedAt == null ? undefined : String(raw.appealReviewedAt),
    appealReviewNote: raw.appealReviewNote == null ? undefined : String(raw.appealReviewNote),
    appealAttachments: Array.isArray(raw.appealAttachments) ? raw.appealAttachments as string[] : undefined,
  }
}

export function adaptRewardItem(raw: Record<string, unknown>): RewardItem {
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? ''),
    desc: String(raw.description ?? raw.desc ?? ''),
    cost: Number(raw.cost ?? 0),
    stock: Number(raw.stock ?? 0),
    limit: Number(raw.limitCount ?? raw.limit ?? 0),
    status: (raw.status ?? 'on') as RewardItem['status'],
    glyph: String(raw.glyph ?? ''),
    g1: String(raw.g1 ?? ''),
    g2: String(raw.g2 ?? ''),
  }
}

export function adaptRedemption(raw: Record<string, unknown>): Redemption {
  return {
    id: String(raw.id ?? ''),
    memberId: String(raw.memberId ?? ''),
    itemId: String(raw.itemId ?? ''),
    itemName: String(raw.itemName ?? ''),
    cost: Number(raw.cost ?? 0),
    status: (raw.status ?? 'pending') as Redemption['status'],
    applied: fmtTime(raw.applied),
    contact: String(raw.contact ?? ''),
    note: String(raw.note ?? ''),
    reviewer: String(raw.reviewer ?? ''),
    timeline: (Array.isArray(raw.timeline) ? raw.timeline : []) as Redemption['timeline'],
  }
}

export function adaptAnnouncement(raw: Record<string, unknown>): Announcement {
  return {
    id: String(raw.id ?? ''),
    kind: (raw.kind ?? '公告') as Announcement['kind'],
    title: String(raw.title ?? ''),
    content: String(raw.content ?? ''),
    image: (raw.image as string | null) ?? null,
    pinned: Boolean(raw.pinned),
    status: (raw.status ?? 'published') as Announcement['status'],
    publishedAt: fmtTime(raw.publishedAt),
    publisher: String(raw.publisher ?? ''),
    auto: raw.auto as boolean | undefined,
    tag: raw.tag as string | undefined,
  }
}

export function adaptMoment(raw: Record<string, unknown>): Moment {
  return {
    id: String(raw.id ?? ''),
    memberId: String(raw.memberId ?? ''),
    memberName: raw.memberName ? String(raw.memberName) : undefined,
    memberAvatar: raw.memberAvatar ? String(raw.memberAvatar) : undefined,
    content: String(raw.content ?? ''),
    images: (Array.isArray(raw.images) ? raw.images : []) as string[],
    time: fmtTime(raw.time),
    likes: Number(raw.likes ?? 0),
    comments: (Array.isArray(raw.comments) ? raw.comments : []) as Moment['comments'],
  }
}

export function adaptTenant(raw: BackendTenant, config: BackendTenantConfig | null, members: Member[]): Tenant {
  const teams: Team[] = config?.teams ?? []
  return {
    id: raw.id,
    name: raw.name,
    short: raw.shortName,
    server: raw.server,
    level: raw.level,
    leader: raw.leader,
    avatar: raw.avatar ?? '',
    cap: raw.cap,
    registrationRegion: raw.registrationRegion,
    founded: fmtDate(raw.founded),
    motto: raw.motto,
    createdAt: fmtTime(raw.createdAt),
    plan: (raw.plan ?? '标准版') as Tenant['plan'],
    seats: raw.seats,
    expireAt: fmtDate(raw.expireAt),
    status: (raw.status ?? 'active') as Tenant['status'],
    admin: {
      account: '',
      name: raw.leader,
      status: 'active',
      createdAt: fmtTime(raw.createdAt),
      lastLogin: '',
      issuer: '平台分发',
    },
    permissions: {
      pointRoles: (config?.pointRoles ?? []) as Tenant['permissions']['pointRoles'],
      distributedAccounts: config?.distributedAccounts ?? [],
    },
    thresholds: { ...DEFAULT_THRESHOLDS, ...(config?.thresholds ?? {}) },
    teams,
    // 以下集合由 loader 在构造 state 时填入，这里给默认值
    members,
    abyssReport: { title: '', file: '', week: '', date: '', uploadedAt: '', uploadedBy: '', rows: [] },
    announcements: [],
    moments: [],
    items: [],
    redemptions: [],
    rules: [],
    ledger: [],
    changes: [],
    imports: [],
    audit: [],
  }
}
