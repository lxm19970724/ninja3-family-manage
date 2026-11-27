/** 成员资料服务：地区补录（真实后端接口 + 静态地区字典校验） */
import type { RegionNode } from '@/types'
import { REGION_TREE } from '@/constants/region'
import { updateMyRegion as apiUpdateRegion } from '@/api/profile'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

export interface ProfileResult { ok: boolean; message: string }

/** 校验省/市/区县三级是否在地区树内存在父子关系 */
export function isRegionValid(province: string, city: string, district: string): boolean {
  if (!province) return false
  const provinceNode = REGION_TREE.find((node) => node.name === province)
  if (!provinceNode) return false
  if (!city) return false
  const cityNode = provinceNode.children?.find((node) => node.name === city)
  if (!cityNode) return false
  return Boolean(district && cityNode.children?.some((node) => node.name === district))
}

export function citiesOf(province: string): RegionNode[] {
  return REGION_TREE.find((node) => node.name === province)?.children ?? []
}

export function districtsOf(province: string, city: string): RegionNode[] {
  return citiesOf(province).find((node) => node.name === city)?.children ?? []
}

/** 成员补录/修改地区 */
export async function updateMyRegion(_memberId: string, province: string, city: string, district: string): Promise<ProfileResult> {
  if (!can('my-profile', useSession())) return { ok: false, message: '当前角色无权修改资料' }
  if (!isRegionValid(province, city, district)) return { ok: false, message: '请选择完整的省 / 市 / 区县' }
  try {
    const ok = await apiUpdateRegion(province, city, district)
    if (ok) await refreshDemo()
    return { ok, message: ok ? '地区资料已保存' : '地区资料保存失败' }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '地区资料保存失败' }
  }
}
