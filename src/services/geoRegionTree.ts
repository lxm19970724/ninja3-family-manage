/**
 * 地区三级联动数据层（以入库 geo 元数据为唯一权威）
 *
 * 旧实现用 src/constants/region.ts 的离线树（31 省 / 3056 区县、无 adcode），
 * 与地图/统计使用的入库 geo-regions.json（34 省 / 2601 区县、带 6 位 adcode）口径不一致：
 * 同一成员选的区在离线树存在、在权威库不存在时，region_code 解析落空，地图统计永远 0。
 *
 * 本层把 /api/geo/regions 的扁平元数据构建成三级联动结构：
 *   省(level=1) → 市(level=2) → 区(level=3)
 * 直辖市 / 特别行政区（京津沪渝港澳）在元数据里是「省级直挂区、level=3」，
 * 这里补一个虚拟「市辖区」节点，保持三级 UI 结构与历史文本口径一致。
 *
 * 数据带稳定 adcode：选中后直接传给后端写 region_code，不再依赖文本反查。
 */
import { getGeoRegions, type GeoRegion } from '@/api/geo'
import type { RegionNode } from '@/types'
import { REGION_TREE } from '@/constants/region'

/** 三级节点：code 为 6 位 adcode（省级补 0000 / 市级补 00） */
export interface GeoRegionNode extends RegionNode {
  /** 完整 6 位 adcode；仅虚拟「市辖区」节点用父级省码标识 */
  adcode: string
  /** 是否为直辖市补出来的虚拟市级节点 */
  virtual?: boolean
  children?: GeoRegionNode[]
}

const MUNICIPALITIES = new Set(['110000', '120000', '310000', '500000', '810000', '820000'])
/** 虚拟市级节点名称（与历史文本口径一致，后端 RegionCodeResolver 也兼容） */
const VIRTUAL_CITY_NAME = '市辖区'

let cache: GeoRegionNode[] | null = null
let pending: Promise<GeoRegionNode[]> | null = null

/** 构建三级树；按 adcode 排序保证选项稳定 */
export function buildGeoRegionTree(regions: GeoRegion[]): GeoRegionNode[] {
  const provinces = regions.filter((r) => Number(r.level) === 1 && r.enabled !== 0)
  const cities = regions.filter((r) => Number(r.level) === 2 && r.enabled !== 0)
  const districts = regions.filter((r) => Number(r.level) === 3 && r.enabled !== 0)

  const districtsByParent = new Map<string, GeoRegion[]>()
  districts.forEach((d) => {
    const parent = d.parentAdcode || '100000'
    const list = districtsByParent.get(parent) ?? []
    list.push(d)
    districtsByParent.set(parent, list)
  })

  const cityByParent = new Map<string, GeoRegion[]>()
  cities.forEach((c) => {
    const parent = c.parentAdcode || '100000'
    const list = cityByParent.get(parent) ?? []
    list.push(c)
    cityByParent.set(parent, list)
  })

  const sortNodes = (a: GeoRegionNode, b: GeoRegionNode) => a.adcode.localeCompare(b.adcode)

  return provinces.map((p) => {
    const pNode: GeoRegionNode = { code: p.adcode, adcode: p.adcode, name: p.name, children: [] }
    const realCities = cityByParent.get(p.adcode) ?? []
    pNode.children = realCities.map((c) => {
      const cNode: GeoRegionNode = { code: c.adcode, adcode: c.adcode, name: c.name, children: [] }
      cNode.children = (districtsByParent.get(c.adcode) ?? [])
        .map((d): GeoRegionNode => ({ code: d.adcode, adcode: d.adcode, name: d.name }))
        .sort(sortNodes)
      return cNode
    })

    // 直辖市 / 特别行政区：区的 parent 直接是省级，没有中间市级要素 → 补虚拟「市辖区」
    if (MUNICIPALITIES.has(p.adcode) || (!realCities.length && (districtsByParent.get(p.adcode)?.length ?? 0) > 0)) {
      if (!pNode.children!.some((c) => c.name === VIRTUAL_CITY_NAME)) {
        const virtualNode: GeoRegionNode = {
          code: p.adcode,
          adcode: p.adcode,
          name: VIRTUAL_CITY_NAME,
          virtual: true,
          children: (districtsByParent.get(p.adcode) ?? [])
            .map((d): GeoRegionNode => ({ code: d.adcode, adcode: d.adcode, name: d.name }))
            .sort(sortNodes),
        }
        pNode.children!.push(virtualNode)
      }
    }
    return pNode
  }).sort(sortNodes)
}

/** 后端异常时降级为离线树（无 adcode，仍走旧文本解析） */
function fallbackTree(): GeoRegionNode[] {
  const convert = (n: RegionNode): GeoRegionNode => ({
    code: n.code,
    adcode: n.code.length === 6 ? n.code : '',
    name: n.name,
    children: n.children?.map(convert),
  })
  return REGION_TREE.map(convert)
}

/** 进程内缓存：全量元数据一次拉取（后端 /geo/regions 自身也有缓存） */
export function getGeoRegionTree(force = false): Promise<GeoRegionNode[]> {
  if (!force && cache) return Promise.resolve(cache)
  if (!force && pending) return pending
  pending = getGeoRegions()
    .then((list) => {
      cache = list?.length ? buildGeoRegionTree(list) : fallbackTree()
      return cache
    })
    .catch(() => {
      cache = fallbackTree()
      return cache
    })
    .finally(() => { pending = null })
  return pending
}

/** 同步读取已缓存的树（首屏未加载完返回空数组，调用方需 await） */
export function cachedGeoRegionTree(): GeoRegionNode[] {
  return cache ?? []
}

/** 从三级名称取 adcode；找不到返回空串（调用方回退文本保存） */
export function adcodeOf(tree: GeoRegionNode[], province: string, city: string, district: string): string {
  const p = tree.find((n) => n.name === province)
  if (!p) return ''
  // 兼容历史「城市名 == 省名」（如 上海市/上海市）→ 现行虚拟「市辖区」
  const c = p.children?.find((n) => n.name === city)
    ?? (city === province ? p.children?.find((n) => n.name === VIRTUAL_CITY_NAME) : undefined)
  const d = c?.children?.find((n) => n.name === district)
  return d?.adcode ?? ''
}

/** 由 adcode 反查三级文本；回填历史数据（旧记录 region_code 为空时按名称兜底） */
export function namesOfCode(tree: GeoRegionNode[], adcode: string): { province: string; city: string; district: string } | null {
  if (!adcode) return null
  for (const p of tree) {
    for (const c of p.children ?? []) {
      const d = c.children?.find((x) => x.adcode === adcode)
      if (d) return { province: p.name, city: c.name, district: d.name }
    }
  }
  return null
}

/** 按旧文本回填到选项（兼容无 region_code 的历史成员） */
export function matchByText(tree: GeoRegionNode[], province: string, city: string, district: string): {
  province: string; city: string; district: string; adcode: string
} | null {
  const p = tree.find((n) => n.name === province)
  if (!p) return null
  const c = p.children?.find((n) => n.name === city)
    ?? (city === province ? p.children?.find((n) => n.name === VIRTUAL_CITY_NAME) : undefined)
  if (!c) return null
  const d = c.children?.find((n) => n.name === district)
  if (!d) return null
  return { province: p.name, city: c.name, district: d.name, adcode: d.adcode }
}
