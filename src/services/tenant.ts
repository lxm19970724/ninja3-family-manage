/** 租户服务：家族资料、权限配置、称号、续费（真实后端接口） */
import * as tenantApi from '@/api/tenant'
import { refreshDemo } from '@/stores/demo'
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
    await tenantApi.savePermissions({ pointRoles, distributedAccounts })
    await refreshDemo()
    return { ok: true, message: '权限配置已保存' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '保存失败' }
  }
}

export async function addTitle(name: string, color: string, description: string): Promise<Result> {
  if (!can('settings', useSession())) return { ok: false, message: '当前角色无权管理称号' }
  try {
    await tenantApi.addTitle({ name, color, description })
    await refreshDemo()
    return { ok: true, message: '称号已添加' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '添加失败' }
  }
}

export async function deleteTitle(titleId: string): Promise<Result> {
  if (!can('settings', useSession())) return { ok: false, message: '当前角色无权管理称号' }
  try {
    await tenantApi.deleteTitle(titleId)
    await refreshDemo()
    return { ok: true, message: '称号已删除' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '删除失败' }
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
