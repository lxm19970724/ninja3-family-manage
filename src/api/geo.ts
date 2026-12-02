/** 行政区 GeoJSON 三级下钻接口 */
import { request } from './http'

export interface GeoRegion {
  adcode: string
  parentAdcode: string
  level: number
  name: string
  shortName: string
  center: [number, number] | null
  centroid: [number, number] | null
  enabled: number
}

export interface RegionCount {
  adcode: string
  count: number
}

/** 全量行政区元数据（进程内缓存，一次拉取） */
export function getGeoRegions(): Promise<GeoRegion[]> {
  return request<GeoRegion[]>({ url: '/geo/regions', method: 'GET' })
}

/** 按父级 adcode 取下级要素 GeoJSON 切片 */
export function getGeoMap(adcode: string): Promise<Record<string, unknown> | null> {
  return request<Record<string, unknown> | null>({ url: `/geo/map/${adcode}`, method: 'GET' })
}

/** 地区人数聚合（只返回 adcode+count，不含成员身份） */
export function getGeoStats(level: number, parent?: string): Promise<RegionCount[]> {
  return request<RegionCount[]>({ url: '/geo/stats', method: 'GET', params: { level, ...(parent ? { parent } : {}) } })
}
