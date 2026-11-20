/** 成员资料服务：地区补录写回 useDemo() 统一内存态（画板 22 派生） */
import type { RegionNode } from '@/types'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { REGION_TREE } from '@/mock/region'

export interface ProfileResult { ok: boolean; message: string }

/** 校验省/市/区县三级是否在离线地区树内存在父子关系 */
export function isRegionValid(province: string, city: string, district: string): boolean {
  if (!province) return false
  const provinceNode = REGION_TREE.find((node) => node.name === province)
  if (!provinceNode) return false
  if (!city) return false
  const cityNode = provinceNode.children?.find((node) => node.name === city)
  if (!cityNode) return false
  return Boolean(district && cityNode.children?.some((node) => node.name === district))
}

/** 某省下的市列表（供级联选择） */
export function citiesOf(province: string): RegionNode[] {
  return REGION_TREE.find((node) => node.name === province)?.children ?? []
}

/** 某省某市下的区县列表（供级联选择） */
export function districtsOf(province: string, city: string): RegionNode[] {
  return citiesOf(province).find((node) => node.name === city)?.children ?? []
}

/** 成员补录/修改地区：二次校验 can('my-profile')，写回内存态 */
export function updateMyRegion(memberId: string, province: string, city: string, district: string): ProfileResult {
  if (!can('my-profile', useSession())) return { ok: false, message: '当前角色无权修改资料' }
  if (!isRegionValid(province, city, district)) return { ok: false, message: '请选择完整的省 / 市 / 区县' }
  const member = useDemo().members.find((item) => item.id === memberId)
  if (!member) return { ok: false, message: '成员身份未登记' }
  member.province = province
  member.city = city
  member.district = district
  // 补录后地区字段由成员填写，来源标注为 synthetic（前端演示合成，非 Excel 真值）
  if (member.source) {
    member.source.province = 'synthetic'
    member.source.city = 'synthetic'
    member.source.district = 'synthetic'
  }
  return { ok: true, message: '地区资料已保存' }
}
