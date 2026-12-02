/** 成员资料服务：地区补录（真实后端接口 + 静态地区字典校验） */
import type { RegionNode } from '@/types'
import { REGION_TREE } from '@/constants/region'
import {
  updateMyRegion as apiUpdateRegion,
  updateMyAvatar as apiUpdateAvatar,
  uploadMyAvatar as apiUploadAvatar,
} from '@/api/profile'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

export interface ProfileResult { ok: boolean; message: string }

/** 直辖市历史城市名（等于省名）兼容为现行「市辖区」 */
function canonicalCity(province: string, city: string): string {
  if (city === province) {
    const first = REGION_TREE.find((node) => node.name === province)?.children?.[0]?.name
    if (first) return first
  }
  return city
}

/** 校验省/市/区县三级是否在地区树内存在父子关系 */
export function isRegionValid(province: string, city: string, district: string): boolean {
  if (!province) return false
  const provinceNode = REGION_TREE.find((node) => node.name === province)
  if (!provinceNode) return false
  if (!city) return false
  const cityNode = provinceNode.children?.find((node) => node.name === canonicalCity(province, city))
  if (!cityNode) return false
  return Boolean(district && cityNode.children?.some((node) => node.name === district))
}

export function citiesOf(province: string): RegionNode[] {
  return REGION_TREE.find((node) => node.name === province)?.children ?? []
}

export function districtsOf(province: string, city: string): RegionNode[] {
  return citiesOf(province).find((node) => node.name === canonicalCity(province, city))?.children ?? []
}

/** 成员补录/修改地区；regionCode 由入库地区选择器给出，直接写 region_code，不再靠文本反查 */
export async function updateMyRegion(
  _memberId: string,
  province: string,
  city: string,
  district: string,
  regionCode?: string,
): Promise<ProfileResult> {
  if (!can('my-profile', useSession())) return { ok: false, message: '当前角色无权修改资料' }
  // 带权威 adcode 时以 geo 树为准校验（离线树与入库数据口径不同，不能再用离线树否决）
  if (!regionCode && !isRegionValid(province, city, district)) {
    return { ok: false, message: '请选择完整的省 / 市 / 区县' }
  }
  try {
    const result = await apiUpdateRegion(province, city, district, regionCode)
    if (result.ok) await refreshDemo()
    return { ok: result.ok, message: result.message || (result.ok ? '地区资料已保存' : '地区资料保存失败') }
  } catch (e) {
    return { ok: false, message: (e as Error).message || '地区资料保存失败' }
  }
}

/** 选择预设头像或恢复默认；返回头像真值供页面与顶栏同步 */
export async function updateMyAvatar(avatar: string): Promise<{ avatar: string; message: string }> {
  if (!can('my-profile', useSession())) throw new Error('当前角色无权修改头像')
  const result = await apiUpdateAvatar(avatar)
  await refreshDemo()
  return { avatar: result.avatar, message: '头像已更新' }
}

/** 上传头像文件；后端落盘并写入成员档案 */
export async function uploadMyAvatar(file: File): Promise<{ avatar: string; message: string }> {
  if (!can('my-profile', useSession())) throw new Error('当前角色无权修改头像')
  const result = await apiUploadAvatar(file)
  await refreshDemo()
  return { avatar: result.avatar, message: '头像已上传' }
}
