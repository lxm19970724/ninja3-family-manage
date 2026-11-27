<script setup lang="ts">
/**
 * 家族成员分布飞线图（ECharts 共享组件）：
 * 深色科技风地图 + 飞线汇聚注册地 + 涟漪散点，供「数据总览」「我的主页」复用。
 */
import { onMounted, onBeforeUnmount, nextTick, ref, computed } from 'vue'
import * as echarts from 'echarts'
import type { EChartsOption } from 'echarts'
import { useDemo } from '@/stores/demo'
import { shortProvinceName } from '@/utils'
import geoJsonData from '@/json/province.json'
import type { Member } from '@/types'

const props = withDefaults(defineProps<{ height?: string }>(), { height: '100%' })
const demo = useDemo()
const mapRef = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null
let resizeObserver: ResizeObserver | null = null

const MAP_NAME = 'china-family-shared'
/** 剔除南海低纬碎岛，避免 5 层重影拉成竖直光柱 */
const mapGeoJson = (() => {
  const clone = JSON.parse(JSON.stringify(geoJsonData)) as {
    features: Array<{ geometry?: { type?: string; coordinates?: unknown } }>
  }
  clone.features.forEach((feature) => {
    const geometry = feature.geometry
    if (!geometry || geometry.type !== 'MultiPolygon' || !Array.isArray(geometry.coordinates)) return
    geometry.coordinates = geometry.coordinates.filter((polygon: unknown) => {
      const ring = Array.isArray(polygon) ? polygon[0] : null
      if (!Array.isArray(ring)) return true
      const lats = ring.map((pt: unknown) => Array.isArray(pt) ? Number(pt[1]) : NaN).filter((v) => Number.isFinite(v))
      return lats.length ? Math.max(...lats) >= 18 : true
    })
  })
  return clone
})()
echarts.registerMap(MAP_NAME, mapGeoJson as Parameters<typeof echarts.registerMap>[1])

const countByProvince = computed(() => {
  const map = new Map<string, number>()
  demo.members.forEach((m) => {
    if (!m.province) return
    const key = shortProvinceName(m.province)
    map.set(key, (map.get(key) ?? 0) + 1)
  })
  return map
})
const topProvinces = computed(() => [...countByProvince.value.entries()]
  .filter(([, count]) => count > 0)
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')).slice(0, 6))

interface ColorStep { min: number; label: string; color: string; from: string; to: string }
const COLOR_STEPS: ColorStep[] = [
  { min: 8, label: '8 人及以上', color: '#B388FF', from: '#7B3FEF', to: '#9BE0FF' },
  { min: 5, label: '5 - 7 人', color: '#9575CD', from: '#5E35B1', to: '#4FC3F7' },
  { min: 3, label: '3 - 4 人', color: '#5C6BC0', from: '#3949AB', to: '#29B6F6' },
  { min: 1, label: '1 - 2 人', color: '#3F51B5', from: '#1A237E', to: '#1976D2' },
  { min: 0, label: '暂无成员', color: '#3A95E8', from: 'rgba(3,27,78,0.85)', to: 'rgba(58,149,253,0.85)' },
]
function stepForCount(count: number): ColorStep {
  return COLOR_STEPS.find((s) => count >= s.min) ?? COLOR_STEPS[COLOR_STEPS.length - 1]!
}
function gradientForCount(count: number) {
  const step = stepForCount(count)
  return { type: 'linear' as const, x: 0, y: 0, x2: 1, y2: 1,
    colorStops: [{ offset: 0, color: step.from }, { offset: 1, color: step.to }] }
}
function membersOfProvince(provinceName: string): Member[] {
  const short = shortProvinceName(provinceName)
  return demo.members.filter((m) => m.province && shortProvinceName(m.province) === short)
}
const registrationRegion = computed(() => demo.tenant?.registrationRegion || '上海市')
const registrationShort = computed(() => shortProvinceName(registrationRegion.value))
const centerByProvince = computed(() => {
  const map = new Map<string, [number, number]>()
  const features = (geoJsonData as unknown as { features: Array<{ properties: Record<string, unknown> }> }).features
  features.forEach((f) => {
    const raw = f.properties?.name
    if (typeof raw !== 'string') return
    const centroid = (f.properties?.centroid ?? f.properties?.center) as unknown
    if (Array.isArray(centroid) && centroid.length >= 2) map.set(shortProvinceName(raw), [centroid[0] as number, centroid[1] as number])
  })
  return map
})
const targetCenter = computed(() => centerByProvince.value.get(registrationShort.value))
const flightData = computed(() => {
  const target = targetCenter.value
  if (!target) return []
  return [...countByProvince.value.entries()].filter(([name]) => name !== registrationShort.value)
    .map(([name]) => { const c = centerByProvince.value.get(name); return c ? { name, coords: [c, target] } : null })
    .filter((x): x is { name: string; coords: [number, number][] } => x !== null)
})
const rippleData = computed(() => {
  const items: Array<{ name: string; value: [number, number, number]; symbolSize: number }> = []
  const target = targetCenter.value
  if (target) items.push({ name: registrationShort.value, value: [target[0], target[1], 100], symbolSize: 13 })
  topProvinces.value.forEach(([name, count]) => {
    const c = centerByProvince.value.get(name)
    if (c && name !== registrationShort.value) items.push({ name, value: [c[0], c[1], count], symbolSize: 9 })
  })
  return items
})
const provinceData = computed(() => {
  const features = (geoJsonData as unknown as { features: Array<{ properties: Record<string, unknown> }> }).features
  return features.map((f) => {
    const name = f.properties?.name as string
    const count = countByProvince.value.get(shortProvinceName(name)) ?? 0
    return { name, value: count, itemStyle: { areaColor: gradientForCount(count) } }
  })
})
function tooltipFormatter(params: unknown): string {
  const p = params as { seriesType?: string; name?: string }
  if (!p || p.seriesType !== 'map' || !p.name) return ''
  const members = membersOfProvince(p.name)
  const rows = members.length
    ? members.map((m) => `<li style="display:flex;justify-content:space-between;gap:16px;padding:2px 0;">
        <span style="color:#e8ecff;">${m.nameDisplay}</span>
        <span style="color:#8f9ac7;font-size:11px;">${m.city || ''}${m.district ? ' · ' + m.district : ''}</span></li>`).join('')
    : '<li style="color:#8f9ac7;">该省暂无家族成员</li>'
  return `<div style="min-width:190px;font:12px/1.5 'PingFang SC','Microsoft YaHei',sans-serif;">
    <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid rgba(140,160,230,.25);">
      <strong style="color:#fff;font-size:13px;">${shortProvinceName(p.name)}</strong>
      <span style="color:#ff9a5c;font-weight:600;">${members.length} 人</span></div><ul style="margin:0;padding:0;list-style:none;">${rows}</ul></div>`
}
const GEO_BASE = { map: MAP_NAME, layoutCenter: ['50%', '50%'] as [string, string], layoutSize: '118%', aspectScale: 0.9, roam: false, selectedMode: false }
function buildOption(): EChartsOption {
  return {
    backgroundColor: 'transparent',
    tooltip: { trigger: 'item', backgroundColor: 'rgba(10,14,38,0.94)', borderColor: 'rgba(120,140,220,0.35)', borderWidth: 1, padding: [10, 12],
      extraCssText: 'border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.35);', formatter: tooltipFormatter },
    geo: [
      { ...GEO_BASE, zlevel: 0, silent: true, label: { show: false }, itemStyle: { areaColor: 'transparent', borderColor: '#c0f3fb', borderWidth: 1, shadowColor: '#8cd3ef', shadowBlur: 120, shadowOffsetY: 10 }, emphasis: { disabled: true } },
      { ...GEO_BASE, zlevel: -1, layoutCenter: ['50%', '51%'], silent: true, label: { show: false }, itemStyle: { areaColor: 'rgba(5,21,35,0.1)', borderColor: 'rgba(58,149,253,0.8)', borderWidth: 1, shadowColor: 'rgba(172,122,255,0.5)', shadowBlur: 15, shadowOffsetY: 5 }, emphasis: { disabled: true } },
      { ...GEO_BASE, zlevel: -2, layoutCenter: ['50%', '52%'], silent: true, label: { show: false }, itemStyle: { areaColor: 'transparent', borderColor: 'rgba(58,149,253,0.6)', borderWidth: 1, shadowColor: 'rgba(65,214,255,1)', shadowBlur: 15, shadowOffsetY: 5 }, emphasis: { disabled: true } },
      { ...GEO_BASE, zlevel: -3, layoutCenter: ['50%', '53%'], silent: true, label: { show: false }, itemStyle: { areaColor: 'transparent', borderColor: 'rgba(58,149,253,0.4)', borderWidth: 1, shadowColor: 'rgba(58,149,253,1)', shadowBlur: 10, shadowOffsetY: 15 }, emphasis: { disabled: true } },
      { ...GEO_BASE, zlevel: -4, layoutCenter: ['50%', '54%'], silent: true, label: { show: false }, itemStyle: { areaColor: 'rgba(5,21,35,0.1)', borderColor: 'rgba(5,9,57,0.8)', borderWidth: 5, shadowColor: 'rgba(29,111,165,0.8)', shadowBlur: 10, shadowOffsetY: 15 }, emphasis: { disabled: true } },
    ],
    series: [
      { type: 'map', map: MAP_NAME, zlevel: 1, layoutCenter: GEO_BASE.layoutCenter, layoutSize: GEO_BASE.layoutSize, aspectScale: GEO_BASE.aspectScale, roam: false, data: provinceData.value,
        label: { show: true, color: '#eaf6ff', fontSize: 11, formatter: (p: { name: string }) => shortProvinceName(p.name), textBorderColor: '#030528', textBorderWidth: 2 },
        itemStyle: { borderColor: 'rgba(255,255,255,0.7)', borderWidth: 0.4 },
        emphasis: { label: { color: '#fff', fontSize: 12, fontWeight: 'bold' }, itemStyle: { areaColor: 'rgba(0,254,233,0.62)', borderColor: '#fff', borderWidth: 1 } } },
      { type: 'lines', zlevel: 4, coordinateSystem: 'geo', geoIndex: 0, effect: { show: true, period: 4, trailLength: 0.02, symbol: 'arrow', symbolSize: 6, color: '#FFC871' },
        lineStyle: { color: 'rgba(255,200,113,1)', width: 2, curveness: 0.3, opacity: 1, shadowColor: 'rgba(255,200,113,0.2)', shadowBlur: 8 }, data: flightData.value },
      { type: 'effectScatter', zlevel: 5, coordinateSystem: 'geo', geoIndex: 0, rippleEffect: { period: 4, scale: 5, brushType: 'stroke' }, symbol: 'circle', symbolSize: 10,
        itemStyle: { color: 'rgba(255,86,11,1)', shadowBlur: 10, shadowColor: 'rgba(255,86,11,0.8)' }, label: { show: false }, data: rippleData.value },
    ],
  }
}
function render() {
  if (!mapRef.value) return
  if (!chart) chart = echarts.init(mapRef.value, undefined, { renderer: 'canvas' })
  chart.setOption(buildOption(), true)
}
defineExpose({ render })
onMounted(async () => {
  await nextTick(); render()
  if (mapRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => chart?.resize())
    resizeObserver.observe(mapRef.value)
  }
})
onBeforeUnmount(() => { resizeObserver?.disconnect(); resizeObserver = null; chart?.dispose(); chart = null })
</script>

<template>
  <div ref="mapRef" class="member-map" :style="{ height: props.height }" />
</template>

<style scoped lang="scss">
.member-map {
  width: 100%;
  border-radius: 10px;
  overflow: hidden;
  position: relative;
  background:
    radial-gradient(ellipse at 50% 45%, rgba(28, 40, 88, .5) 0%, rgba(6, 10, 34, .25) 60%, transparent 82%),
    linear-gradient(160deg, #070b24 0%, #030528 62%, #02030f 100%);
  box-shadow: inset 0 0 0 1px rgba(90, 140, 220, .1);
  &::before {
    content: '';
    position: absolute; inset: 0; pointer-events: none;
    background-image: linear-gradient(rgba(110,150,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(110,150,255,.05) 1px, transparent 1px);
    background-size: 30px 30px;
  }
}
</style>
