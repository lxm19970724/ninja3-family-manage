/** 个人资料接口：地区树（免鉴权）、地区补录 */
import { request } from './http'
import type { RegionNode } from '@/types'

export interface BackendRegionNode {
  code: string
  name: string
  children?: BackendRegionNode[]
}

/** 后端地区树结构与前端 RegionNode 一致，直接透传 */
export function getRegionTree(): Promise<RegionNode[]> {
  return request<RegionNode[]>({ url: '/region/tree', method: 'GET' })
}

export function updateMyRegion(province: string, city: string, district: string): Promise<boolean> {
  return request<{ ok: boolean }>({
    url: '/me/region',
    method: 'PUT',
    data: { province, city, district },
  }).then((res) => res.ok)
}
