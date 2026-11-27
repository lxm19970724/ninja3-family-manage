/**
 * 前端常量与纯函数（非 mock 数据）。
 * 从原 src/mock 中剥离：这些是 UI 渲染/权限展示所需的稳定工具与字典，
 * 不含任何模拟业务数据。业务数据一律来自后端接口。
 */
import type { FamilyRole } from '@/types'

/** 登录账号 → 角色（仅作展示/兜底，权威角色以后端 /auth/me 为准） */
export const ACCOUNT_ROLE_MAP: Record<string, FamilyRole> = {
  '429108139': 'admin',
  '715805542': 'leader',
  '610466469': 'elder',
  '200116265': 'member',
}

/** 与 ACCOUNT_ROLE_MAP 同源，保留别名供设置页引用 */
export const LOGIN_ROLE_SEEDS = ACCOUNT_ROLE_MAP

/** 租户端平台分发账号示意 */
export const TENANT_PLATFORM_ACCOUNT = 'dev@xingyuan'

/** 家族成员上限（业务规则，后端亦强校验） */
export const MEMBER_LIMIT = 100

/** FNV-1a 32 位哈希：同一 UID 恒定结果，供头像配色/状态展示 */
export function hashUid(uid: string): number {
  let hash = 2166136261
  for (let i = 0; i < uid.length; i += 1) {
    hash ^= uid.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

/** 稳定的三位序号 ID，如 M001 / L0007（前端临时展示用） */
export function padId(prefix: string, index: number, width = 3): string {
  return `${prefix}${String(index).padStart(width, '0')}`
}
