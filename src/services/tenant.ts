/** 租户服务：家族资料、权限配置、续费（真实后端接口） */
import * as tenantApi from '@/api/tenant'
import { applyTenantConfig, refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import type { FamilyRole } from '@/types'

export interface Result { ok: boolean; message: string }

export async function saveProfile(name: string, leader: string, avatar: string, shortName: string): Promise<Result> {
  if (!can('settings', useSession())) return { ok: false, message: '当前角色无权修改家族设置' }
  try {
    await tenantApi.saveTenantSettings({ name, shortName, leader, avatar })
    await refreshDemo()
    return { ok: true, message: '家族资料已保存' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '保存失败' }
  }
}

export async function savePermissions(pointRoles: FamilyRole[], distributedAccounts: string[]): Promise<Result> {
  if (!can('settings', useSession())) return { ok: false, message: '当前角色无权修改权限配置' }
  try {
    applyTenantConfig(await tenantApi.savePermissions({ pointRoles, distributedAccounts }))
    return { ok: true, message: '权限配置已保存' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '保存失败' }
  }
}

export async function renew(plan: string, months: number, termUnit: string = 'month'): Promise<Result> {
  if (!can('subscription', useSession())) return { ok: false, message: '当前角色无权续费' }
  try {
    await tenantApi.renewSubscription(plan, months, termUnit)
    await refreshDemo()
    const term = `${months}${termUnit === 'day' ? ' 天' : ' 个月'}`
    return { ok: true, message: `续费成功：${plan} · ${term}` }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '续费失败' }
  }
}
