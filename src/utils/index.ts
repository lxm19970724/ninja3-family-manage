import { bbox as turfBbox } from "@turf/turf";

/** 用 turf 计算 geojson 包围盒 */
export function getGeoJsonBbox(geo: any): [number, number, number, number] {
  return turfBbox(geo) as [number, number, number, number];
}

/**
 * 省份名归一：去掉行政后缀，便于与成员资料匹配 / 标签展示。
 * 注意顺序：先处理带民族修饰的自治区（新疆/广西/宁夏），再单独去「自治区」，
 * 否则「内蒙古自治区」会因「蒙古自治区」被整段删掉而错成「内」。
 */
export function shortProvinceName(name: string): string {
  return name
    .replace(/(维吾尔|壮族|回族)自治区$/, '')
    .replace(/特别行政区$/, '')
    .replace(/(省|市|自治区)$/, '')
}
