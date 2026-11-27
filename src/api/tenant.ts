/** 租户接口：家族资料、配置、权限、称号、订阅续费、变动/导入/审计 */
import { request } from './http'
import type { ChangeRecord, ImportRecord, AuditRecord } from '@/types'

export interface BackendTenant {
  id: string
  name: string
  shortName: string
  server: string
  level: number
  leader: string
  avatar?: string
  cap: number
  registrationRegion: string
  founded: string
  motto: string
  createdAt: string
  plan: string
  seats: number
  expireAt: string
  status: string
  subscription?: {
    plan: string
    seats: number
    usedSeats: number
    remaining: number
    expireAt: string
    status: string
  }
}

export interface BackendTenantConfig {
  id: string
  tenantId: string
  titles: { id: string; name: string; color: string; description: string }[]
  teams: { id: string; name: string; note: string }[]
  pointRoles: string[]
  distributedAccounts: string[]
}

export function getTenant(): Promise<BackendTenant> {
  return request<BackendTenant>({ url: '/tenant', method: 'GET' })
}

export function getTenantConfig(): Promise<BackendTenantConfig> {
  return request<BackendTenantConfig>({ url: '/tenant/config', method: 'GET' })
}

export function saveTenantSettings(payload: {
  name: string
  shortName: string
  leader: string
  avatar: string
}): Promise<BackendTenant> {
  return request<BackendTenant>({ url: '/tenant', method: 'PATCH', data: payload })
}

export function savePermissions(payload: {
  pointRoles: string[]
  distributedAccounts: string[]
}): Promise<BackendTenantConfig> {
  return request<BackendTenantConfig>({ url: '/tenant/permissions', method: 'PATCH', data: payload })
}

export function addTitle(payload: { name: string; color: string; description: string }): Promise<BackendTenantConfig> {
  return request<BackendTenantConfig>({ url: '/tenant/titles', method: 'POST', data: payload })
}

export function deleteTitle(titleId: string): Promise<BackendTenantConfig> {
  return request<BackendTenantConfig>({ url: `/tenant/titles/${encodeURIComponent(titleId)}`, method: 'DELETE' })
}

export function getSubscription(): Promise<BackendTenant['subscription']> {
  return request<BackendTenant['subscription']>({ url: '/tenant/subscription', method: 'GET' })
}

export function renewSubscription(plan: string, months: number, termUnit: string = 'month'): Promise<BackendTenant> {
  return request<BackendTenant>({ url: '/tenant/subscription/renew', method: 'POST', data: { plan, months, termUnit } })
}

export function getChanges(params: { type?: string; keyword?: string } = {}): Promise<ChangeRecord[]> {
  return request<ChangeRecord[]>({ url: '/changes', method: 'GET', params })
}

export function getImports(type?: string): Promise<ImportRecord[]> {
  return request<ImportRecord[]>({ url: '/imports', method: 'GET', params: type ? { type } : {} })
}

export function getAudit(params: { role?: string; keyword?: string } = {}): Promise<AuditRecord[]> {
  return request<AuditRecord[]>({ url: '/audit', method: 'GET', params })
}

export function getPermissionMatrix(): Promise<{ role: string; pages: string[]; count: number }[]> {
  return request<{ role: string; pages: string[]; count: number }[]>({ url: '/permissions/matrix', method: 'GET' })
}
