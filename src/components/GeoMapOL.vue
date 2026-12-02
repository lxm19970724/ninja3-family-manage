<script setup lang="ts">
/**
 * 家族成员地域分布图 · OpenLayers + 天地图矢量底图（省 / 市 / 区三级下钻）
 *
 * 视觉规范（对齐 src/assets/scss/_tokens.scss / theme/antd.ts）：
 *   天地图浅色矢量底图 + 品牌紫实色阶编码人数 + 深紫省界 +
 *   深墨地名（只显名称不显人数）+ 珊瑚橙汇聚飞线 + 品牌紫登记地涟漪。
 *
 * 合规：底图只用国家地理信息公共服务平台（天地图），key 由使用者自行申请并替换占位符，
 *       代码内绝不内嵌真实密钥；未配置 key 时自动降级为纯浅色专题地图，功能不受影响。
 *
 * 数据/交互：复用 /api/geo 动态切片与聚合，按 6 位 adcode 关联；
 *   成员端（aggregate）tooltip 只显人数，不暴露姓名（隐私口径）。
 */
import { onMounted, onBeforeUnmount, nextTick, ref, computed, watch } from 'vue'
// 注意：ol/Map 与原生 Map 同名，用别名避免遮蔽 JS 原生 Map（缓存表要用）
import OlMap from 'ol/Map'
import View from 'ol/View'
import TileLayer from 'ol/layer/Tile'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import XYZ from 'ol/source/XYZ'
import GeoJSON from 'ol/format/GeoJSON'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import LineString from 'ol/geom/LineString'
import type { Coordinate } from 'ol/coordinate'
import Style from 'ol/style/Style'
import Fill from 'ol/style/Fill'
import Stroke from 'ol/style/Stroke'
import Text from 'ol/style/Text'
import CircleStyle from 'ol/style/Circle'
import Overlay from 'ol/Overlay'
import { fromLonLat } from 'ol/proj'
import { useDemo } from '@/stores/demo'
import AppIcon from '@/components/AppIcon.vue'
import { getGeoMap, getGeoStats, getGeoRegions } from '@/api/geo'
import type { GeoRegion, RegionCount } from '@/api/geo'
import type { Member } from '@/types'

const props = withDefaults(defineProps<{ height?: string; source?: 'members' | 'aggregate' }>(), {
  height: '100%',
  source: 'members',
})
/**
 * 人数排行榜联动事件：地图每次加载/下钻后抛出当前层级的地区人数（仅 adcode+count），
 * 由外层排行榜组件展示 TOP 列表；点击榜单条目再调用 expose 的 drill(adcode) 反向联动地图。
 */
const emit = defineEmits<{
  (e: 'stats', payload: {
    stats: RegionCount[]
    level: number
    parent: string
    names: Record<string, string>
  }): void
}>()

/* ----------------------------- 天地图配置（合规占位符） ----------------------------- */
/**
 * ⚠️ 请到「国家地理信息公共服务平台 · 天地图」自行申请密钥（免费）：
 *    https://console.tianditu.gov.cn/  → 注册 → 创建应用 → 获取 tk
 * 替换下方占位符字符串即可启用矢量底图。禁止在代码里提交真实密钥；
 * 商用请配置 Referer 域名白名单或将密钥经后端代理。
 */
const TIANDITU_KEY = '请替换为你自己申请的天地图tk'
const hasTiandituKey = !TIANDITU_KEY.includes('请替换')

/* ----------------------------- 视觉令牌 ----------------------------- */
interface ColorStep { min: number; label: string; color: string }
const COLOR_STEPS: ColorStep[] = [
  { min: 8, label: '8+', color: '#5B34E8' },
  { min: 5, label: '5-7', color: '#6C4CF0' },
  { min: 3, label: '3-4', color: '#9177F5' },
  { min: 1, label: '1-2', color: '#B9A6F5' },
  { min: 0, label: '暂无', color: '#EDE9FA' },
]
function stepForCount(count: number): ColorStep {
  return COLOR_STEPS.find((s) => count >= s.min) ?? COLOR_STEPS[COLOR_STEPS.length - 1]!
}
/** 图例按「少 → 多」从左到右排列，与渐变色带方向一致 */
const legendSteps = computed(() => [...COLOR_STEPS].reverse())
function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

/* ----------------------------- 状态 ----------------------------- */
const demo = useDemo()
const containerRef = ref<HTMLDivElement | null>(null)
const tooltipRef = ref<HTMLDivElement | null>(null)
let map: OlMap | null = null
let baseLayers: TileLayer<XYZ>[] = []
let geoLayer: VectorLayer<VectorSource> | null = null
let geoSource: VectorSource | null = null
let labelLayer: VectorLayer<VectorSource> | null = null
let labelSource: VectorSource | null = null
let fxLayer: VectorLayer<VectorSource> | null = null
let fxSource: VectorSource | null = null
let tooltipOverlay: Overlay | null = null
let rafId = 0
let destroyed = false

const currentAdcode = ref('100000')
const currentLevel = ref(0)
const breadcrumb = ref<Array<{ adcode: string; name: string }>>([{ adcode: '100000', name: '全国' }])
const loading = ref(false)
/** 首次数据就绪前用整块骨架遮罩，避免切换导航后地图区域空白 */
const ready = ref(false)
const tip = ref({ show: false, x: 0, y: 0, name: '', count: 0, members: [] as Member[] })

const regions = ref<GeoRegion[]>([])
const geoCache = new Map<string, Record<string, unknown>>()
const statsCache = new Map<string, RegionCount[]>()
const currentStats = ref<RegionCount[]>([])
const countByCode = computed(() => {
  const m = new Map<string, number>()
  currentStats.value.forEach((i) => { if (i.adcode && i.count) m.set(i.adcode, i.count) })
  return m
})
const membersByCode = computed(() => {
  const m = new Map<string, Member[]>()
  if (props.source !== 'members') return m
  demo.members.forEach((member) => {
    if (!member.regionCode) return
    const arr = m.get(member.regionCode) ?? []
    arr.push(member)
    m.set(member.regionCode, arr)
  })
  return m
})

/* ----------------------------- 坐标解析（复用已验证逻辑） ----------------------------- */
function centerOf(adcode: string): [number, number] | null {
  const meta = regions.value.find((r) => r.adcode === adcode)
  return (meta?.centroid ?? meta?.center) ?? null
}
function centerByName(name: string): [number, number] | null {
  if (!name) return null
  const meta = regions.value.find((r) =>
    r.name === name || r.shortName === name || name.startsWith(r.name) || name.startsWith(r.shortName))
  return meta ? centerOf(meta.adcode) : null
}
function centerByRegionText(text: string): [number, number] | null {
  if (!text) return null
  const parts = text.split(/[/／]/).map((s) => s.trim()).filter(Boolean)
  let parent: string | null = null
  let best: [number, number] | null = null
  for (const part of parts) {
    const meta = regions.value.find((r) => {
      const levelOk = parent == null ? r.level === 1 : r.parentAdcode === parent
      if (!levelOk) return false
      return r.name === part || r.shortName === part || part.startsWith(r.name) || part.startsWith(r.shortName)
    })
    if (!meta) {
      const parentMeta = parent ? regions.value.find((r) => r.adcode === parent) : null
      if (part === '市辖区' || part === '市辖县' || (parentMeta && (parentMeta.name === part || parentMeta.shortName === part))) continue
      break
    }
    const c = centerOf(meta.adcode)
    if (c) best = c
    parent = meta.adcode
  }
  return best ?? centerByName(text)
}
const registrationCenter = computed(() => {
  const region = demo.tenant?.registrationRegion || demo.meOverview?.registrationRegion || ''
  return region ? centerByRegionText(region) : null
})

/** 飞线起点：成员录入地址聚合（管理端用明细 / 成员端用省级聚合，隐私一致） */
const flightOrigins = computed<Array<{ center: [number, number]; count: number }>>(() => {
  const buckets = new Map<string, { center: [number, number]; count: number }>()
  if (props.source === 'members' && demo.members.length) {
    for (const m of demo.members) {
      const center = (m.regionCode ? centerOf(m.regionCode) : null)
        ?? centerByName(m.district) ?? centerByName(m.city) ?? centerByName(m.province)
      if (!center) continue
      const key = center.map((n) => n.toFixed(3)).join(',')
      const cur = buckets.get(key)
      if (cur) cur.count += 1
      else buckets.set(key, { center, count: 1 })
    }
  } else if (demo.meOverview?.countByProvince?.length) {
    for (const item of demo.meOverview.countByProvince) {
      const center = centerByName(item.province)
      if (!center) continue
      const key = center.map((n) => n.toFixed(3)).join(',')
      const cur = buckets.get(key)
      if (cur) cur.count += item.count
      else buckets.set(key, { center, count: item.count })
    }
  }
  return [...buckets.values()].filter((b) => b.count > 0).sort((a, b) => b.count - a.count).slice(0, 10)
})

/* ----------------------------- 地图初始化 ----------------------------- */
function buildBaseLayers(): TileLayer<XYZ>[] {
  if (!hasTiandituKey) return []
  const tk = encodeURIComponent(TIANDITU_KEY)
  // 天地图矢量底图（vec_w，EPSG:3857）+ 中文注记（cva_w），仅用官方合规服务
  const vec = new TileLayer({
    source: new XYZ({
      url: `https://t{0-7}.tianditu.gov.cn/vec_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=vec&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${tk}`,
      crossOrigin: 'anonymous',
      maxZoom: 18,
    }),
  })
  const cva = new TileLayer({
    source: new XYZ({
      url: `https://t{0-7}.tianditu.gov.cn/cva_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=cva&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${tk}`,
      crossOrigin: 'anonymous',
      maxZoom: 18,
    }),
  })
  return [vec, cva]
}

function initMap(): boolean {
  if (!containerRef.value || map) return !!map
  baseLayers = buildBaseLayers()
  geoSource = new VectorSource()
  // 样式函数直接读 computed 的 countByCode，人数数据到达后由 render 触发重绘
  geoLayer = new VectorLayer({ source: geoSource, zIndex: 10, style: (feature) => featureStyle(feature as Feature) })
  // 标签独立成层：面要素 MultiPolygon 用 text 会被 OL 在每个子 polygon 上重复绘制（实测重庆出现 4~5 个标签），
  // 所以用独立 Point 图层承载文字，一个区域永远一个标签点；declutter=true 开启自动避让，密集区标签不重叠。
  labelSource = new VectorSource()
  labelLayer = new VectorLayer({ source: labelSource, zIndex: 15, declutter: true })
  fxSource = new VectorSource()
  fxLayer = new VectorLayer({ source: fxSource, zIndex: 20 })

  map = new OlMap({
    target: containerRef.value,
    layers: [...baseLayers, geoLayer, labelLayer, fxLayer],
    view: new View({ center: fromLonLat([105, 36]), zoom: 4, minZoom: 3, maxZoom: 14 }),
    controls: [],
  })

  if (tooltipRef.value) {
    tooltipOverlay = new Overlay({ element: tooltipRef.value, positioning: 'bottom-left', offset: [12, -8], stopEvent: false })
    map.addOverlay(tooltipOverlay)
  }

  map.on('singleclick', onMapClick)
  map.on('pointermove', onMapMove)
  return true
}

/* ----------------------------- 专题渲染 ----------------------------- */
/** adcode → 权威地名（来自 /geo/regions 的 2998 条元数据，不用切片自带 name，避免父级名串味） */
const regionNameByCode = computed(() => {
  const m = new Map<string, string>()
  regions.value.forEach((r) => { if (r.adcode) m.set(r.adcode, r.shortName || r.name) })
  return m
})
/**
 * 生成标签图层（关键：不用面要素的 text）。
 * 根因：OpenLayers 对 MultiPolygon 配 `overflow:true` 的 Text 会在每个子 polygon 上各画一次标签，
 * 实测重庆（5 个子块）出现 4~5 个「重庆」。改为按区域中心放一个独立 Point 标签，永远一区一标。
 *
 * 标注策略：所有区域都标名（保证地图可读性，无名字的省份用户认不出），主次分明：
 *  - 有数据：深墨 #2E2556 + 600 12px 加粗，视觉焦点；
 *  - 无数据：浅灰 #9AA3B5 + 500 11px 弱化，不抢戏；
 *  - labelLayer 开 declutter 自动避让，密集区只留能放下的标签，缩放后动态补齐；
 *  - 名称按 adcode 从权威元数据解析，不信切片自带 name；同名只留一个（防数据异常）。
 */
function buildLabels(features: Feature[]): void {
  if (!labelSource) return
  labelSource.clear()
  // 同名去重（同 adcode 解析出相同名称只留一个，防脏数据重复标注）
  const byName = new Map<string, Feature>()
  for (const f of features) {
    const name = String(f.get('labelName') ?? '')
    const prev = byName.get(name)
    if (!prev || Number(f.get('geo_count') ?? 0) > Number(prev.get('geo_count') ?? 0)) byName.set(name, f)
  }
  for (const f of byName.values()) {
    const code = String(f.get('geo_adcode') ?? '')
    // 优先用行政区元数据中心点，保证落在主区域；缺失则退回几何 extent 中心
    const meta = regions.value.find((r) => r.adcode === code)
    let coord: Coordinate | null = (meta?.centroid ?? meta?.center)
      ? fromLonLat((meta?.centroid ?? meta?.center) as [number, number])
      : null
    if (!coord) {
      const ext = f.getGeometry()?.getExtent()
      if (ext) coord = [(ext[0] + ext[2]) / 2, (ext[1] + ext[3]) / 2]
    }
    if (!coord) continue
    const hasData = Number(f.get('geo_count') ?? 0) > 0
    const label = new Feature({ geometry: new Point(coord) })
    label.setStyle(new Style({
      text: new Text({
        text: String(f.get('labelName') ?? ''),
        font: hasData
          ? '600 12px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif'
          : '500 11px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif',
        fill: new Fill({ color: hasData ? '#2E2556' : '#9AA3B5' }),
        stroke: new Stroke({ color: '#FFFFFF', width: 3 }),
        declutterMode: 'declutter',
      }),
    }))
    labelSource.addFeature(label)
  }
}

function featureStyle(feature: Feature): Style {
  const count = Number(feature.get('geo_count') ?? 0)
  const step = stepForCount(count)
  // 有天地图底图时专题色半透明叠加，透出道路水系；无底图时用实色，层次更清楚
  const alpha = hasTiandituKey ? 0.72 : 0.92
  return new Style({
    fill: new Fill({ color: withAlpha(step.color, alpha) }),
    stroke: new Stroke({ color: '#5B34E8', width: 1.4 }),
    // 文字交给独立 labelLayer，面要素绝不带 text（否则 MultiPolygon 每子块重复绘制）
  })
}

function clearFx() {
  fxSource?.clear()
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0 }
}

/** 二次贝塞尔采样（Web Mercator 坐标），跨度越大拱得越高 */
function buildArc(from: [number, number], to: [number, number]): Coordinate[] {
  const p0 = fromLonLat(from)
  const p2 = fromLonLat(to)
  const span = Math.hypot(p2[0] - p0[0], p2[1] - p0[1])
  const peak = Math.min(1600000, 220000 + span * 0.28)
  const p1: Coordinate = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2 + peak]
  const pts: Coordinate[] = []
  for (let i = 0; i <= 48; i++) {
    const t = i / 48
    const u = 1 - t
    pts.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ])
  }
  return pts
}

/** 飞线：静态淡弧 + 沿弧线循环的珊瑚橙光点（requestAnimationFrame 驱动） */
function drawFlightLines() {
  if (!fxSource) return
  const target = registrationCenter.value
  if (!target) return
  const flights: Array<{ points: Coordinate[]; dot: Feature; trail: Feature; duration: number; phase: number; dotSize: number }> = []

  flightOrigins.value.forEach(({ center, count }, index) => {
    if (Math.hypot(center[0] - target[0], center[1] - target[1]) < 0.05) return
    const points = buildArc(center, target)
    // 人数越多光点越大
    const dotSize = Math.min(9, 5 + Math.sqrt(count) * 0.8)
    // 打底淡弧
    fxSource!.addFeature(new Feature({
      geometry: new LineString(points),
      kind: 'arc',
    }))
    const dot = new Feature({ geometry: new Point(points[0]!), kind: 'dot', dotSize })
    const trail = new Feature({ geometry: new LineString([points[0]!]), kind: 'trail' })
    fxSource!.addFeature(dot)
    fxSource!.addFeature(trail)
    flights.push({
      points,
      dot,
      trail,
      dotSize,
      duration: 3200 + (index % 3) * 450,
      phase: (index * 0.17) % 1,
    })
  })

  // 静态弧样式
  fxLayer?.setStyle((feature) => {
    const kind = feature.get('kind')
    if (kind === 'arc') return new Style({ stroke: new Stroke({ color: withAlpha('#FF7A50', 0.28), width: 1.5 }) })
    if (kind === 'trail') return new Style({ stroke: new Stroke({ color: withAlpha('#FF7A50', 0.85), width: 4 }) })
    if (kind === 'dot') return new Style({
      image: new CircleStyle({
        radius: Number(feature.get('dotSize') ?? 6),
        fill: new Fill({ color: '#FFFFFF' }),
        stroke: new Stroke({ color: '#FF7A50', width: 3 }),
      }),
    })
    if (kind === 'ripple') return new Style({
      image: new CircleStyle({ radius: 9, fill: new Fill({ color: withAlpha('#6C4CF0', 0.75) }), stroke: new Stroke({ color: '#FFFFFF', width: 2 }) }),
    })
    return new Style()
  })

  // 登记地涟漪（品牌紫）
  fxSource.addFeature(new Feature({ geometry: new Point(fromLonLat(target)), kind: 'ripple' }))

  // 动画循环：光点沿弧线推进，拖尾取身后若干采样点
  const start = performance.now()
  const step = () => {
    if (destroyed) return
    const now = performance.now()
    for (const f of flights) {
      const progress = ((now - start) / f.duration + f.phase) % 1
      const fpos = progress * (f.points.length - 1)
      const i0 = Math.min(f.points.length - 2, Math.floor(fpos))
      const t = fpos - i0
      const a = f.points[i0]!
      const b = f.points[i0 + 1]!
      f.dot.setGeometry(new Point([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
      const tail = f.points.slice(Math.max(0, i0 - 8), i0 + 1)
      f.trail.setGeometry(new LineString(tail.length > 1 ? tail : [tail[0]!, tail[0]!]))
    }
    rafId = requestAnimationFrame(step)
  }
  rafId = requestAnimationFrame(step)
}

/** 剔除南海低纬碎岛，避免边界渲染时的竖直拖尾 */
function sanitizeGeo(geo: Record<string, unknown>): Record<string, unknown> {
  const clone = JSON.parse(JSON.stringify(geo)) as {
    features: Array<{ properties?: Record<string, unknown>; geometry?: { type?: string; coordinates?: unknown } }>
  }
  clone.features = clone.features.filter((f) => !String(f.properties?.adcode ?? '').endsWith('_JD'))
  clone.features.forEach((f) => {
    const g = f.geometry
    if (!g || g.type !== 'MultiPolygon' || !Array.isArray(g.coordinates)) return
    g.coordinates = g.coordinates.filter((polygon: unknown) => {
      const ring = Array.isArray(polygon) ? polygon[0] : null
      if (!Array.isArray(ring)) return true
      const lats = ring.map((pt: unknown) => Array.isArray(pt) ? Number(pt[1]) : NaN).filter((v) => Number.isFinite(v))
      return lats.length ? Math.max(...lats) >= 18 : true
    })
  })
  return clone
}

async function load(code: string, level: number, fit = true): Promise<boolean> {
  loading.value = true
  try {
    let geo = geoCache.get(code)
    if (!geo) {
      const fetched = await getGeoMap(code)
      if (fetched) { geo = sanitizeGeo(fetched); geoCache.set(code, geo) }
    }
    if (!geo || !geoSource || destroyed) return false

    const sKey = `${level}:${code}`
    let stats = statsCache.get(sKey)
    if (!stats) { stats = await getGeoStats(level + 1, code); statsCache.set(sKey, stats) }
    if (destroyed) return false
    currentStats.value = stats

    const parser = new GeoJSON()
    const features = parser.readFeatures(geo as never, {
      dataProjection: 'EPSG:4326',
      featureProjection: 'EPSG:3857',
    }) as Feature[]
    // 同步给外部排行榜（当前层级、当前父级、adcode→中文名）
    // 只保留当前切片中真实存在的地区：统计里可能含无下级切片的历史编码，点进去没地图可下钻
    const visibleCodes = new Set(features.map((f) => String(f.get('adcode') ?? '')))
    emit('stats', {
      stats: stats.filter((item) => visibleCodes.has(item.adcode)),
      level,
      parent: code,
      names: Object.fromEntries(regionNameByCode.value),
    })
    features.forEach((f) => {
      const adcode = String(f.get('adcode') ?? '')
      // 名称以权威元数据为准；切片里 name/shortName 在直辖市下钻时会串成父级名，不可直接用
      const name = regionNameByCode.value.get(adcode)
        ?? String(f.get('shortName') ?? f.get('name') ?? adcode)
      f.set('geo_adcode', adcode)
      f.set('labelName', name)
      f.set('geo_count', countByCode.value.get(adcode) ?? 0)
    })
    // 标签独立成点图层：杜绝 MultiPolygon 每子块重复绘制「多个重庆市」，密集区不再糊成一片
    buildLabels(features)
    geoSource.clear()
    geoSource.addFeatures(features)
    // 样式函数读 geo_count（已在上面写入 feature），触发面层重绘
    geoSource.changed()

    currentAdcode.value = code
    currentLevel.value = level

    if (fit && features.length) {
      // 用各要素 extent 合并出整体范围，避免遍历坐标的类型收窄问题
      let extent: [number, number, number, number] | null = null
      features.forEach((f) => {
        const e = f.getGeometry()?.getExtent()
        if (!e) return
        extent = extent
          ? [Math.min(extent[0], e[0]), Math.min(extent[1], e[1]), Math.max(extent[2], e[2]), Math.max(extent[3], e[3])]
          : [e[0], e[1], e[2], e[3]]
      })
      if (extent) map?.getView().fit(extent, { padding: [40, 40, 40, 40], duration: 600, maxZoom: 10 })
    }

    clearFx()
    drawFlightLines()
    return true
  } finally {
    loading.value = false
    ready.value = true
  }
}

/* ----------------------------- 交互 ----------------------------- */
function featureAt(pixel: Coordinate): Feature | null {
  if (!map || !geoLayer) return null
  return map.forEachFeatureAtPixel(pixel, (f) => f as Feature, { layerFilter: (l) => l === geoLayer }) as Feature | null
}

function onMapClick(evt: { pixel: Coordinate }) {
  if (loading.value || currentLevel.value >= 2 || !map) return
  const feature = featureAt(evt.pixel)
  if (!feature) return
  const code = String(feature.get('geo_adcode') ?? '')
  if (!code) return
  const name = String(feature.get('labelName') ?? code)
  void load(code, currentLevel.value + 1).then((ok) => {
    if (ok) breadcrumb.value.push({ adcode: code, name })
  })
}

function onMapMove(evt: { pixel: Coordinate; coordinate: Coordinate }) {
  if (!map || loading.value) { hideTip(); return }
  const feature = featureAt(evt.pixel)
  if (!feature) { hideTip(); return }
  const code = String(feature.get('geo_adcode') ?? '')
  const count = Number(feature.get('geo_count') ?? 0)
  const name = String(feature.get('labelName') ?? code)
  tip.value = {
    show: true, x: 0, y: 0, name, count,
    members: props.source === 'members' && currentLevel.value < 2 ? (membersByCode.value.get(code) ?? []) : [],
  }
  tooltipOverlay?.setPosition(evt.coordinate)
}
function hideTip() {
  tip.value.show = false
  tooltipOverlay?.setPosition(undefined)
}

function goTo(index: number) {
  const target = breadcrumb.value[index]
  if (!target) return
  breadcrumb.value = breadcrumb.value.slice(0, index + 1)
  void load(target.adcode, index === 0 ? 0 : index)
}

onMounted(async () => {
  await nextTick()
  try { regions.value = await getGeoRegions() } catch { /* 元数据可选 */ }
  if (!initMap()) { ready.value = true; return }
  await load('100000', 0)
})

onBeforeUnmount(() => {
  destroyed = true
  if (rafId) cancelAnimationFrame(rafId)
  map?.setTarget(undefined)
  map?.dispose()
  map = null
})

function drill(adcode: string): boolean {
  if (!adcode || loading.value || currentLevel.value >= 2) return false
  const name = regionNameByCode.value.get(adcode)
    ?? String(adcode)
  void load(adcode, currentLevel.value + 1).then((ok) => {
    if (ok) breadcrumb.value.push({ adcode, name })
  })
  return true
}

defineExpose({ render: () => map?.renderSync(), goTo, drill, currentAdcode, currentLevel })

watch(() => demo.members.length, () => { hideTip() })
watch(flightOrigins, () => { if (!loading.value && fxSource) { clearFx(); drawFlightLines() } })
watch(registrationCenter, () => { if (!loading.value && fxSource) { clearFx(); drawFlightLines() } })
</script>

<template>
  <div class="ol-map-wrap">
    <div class="ol-map-crumb">
      <template v-for="(item, index) in breadcrumb" :key="item.adcode">
        <span v-if="index > 0" class="ol-map-crumb__sep">/</span>
        <button type="button" class="ol-map-crumb__item"
          :class="{ 'is-current': index === breadcrumb.length - 1 }"
          :disabled="loading" @click="goTo(index)">{{ item.name }}</button>
      </template>
      <span v-if="loading" class="ol-map-crumb__loading">加载中…</span>
    </div>

    <!-- 首次加载遮罩：与地图同尺寸的浅色骨架，避免切换导航后短暂空白 -->
    <div v-if="!ready" class="ol-map-loading" role="status" aria-live="polite">
      <AppIcon name="shuriken" :size="120" class="ol-map-loading__mark" />
      <div class="ol-map-loading__inner">
        <span class="ol-map-loading__spinner" />
        <strong>地图加载中…</strong>
        <small>正在载入地域分布数据</small>
      </div>
    </div>
    <div v-else-if="loading" class="ol-map-loading-line" />

    <div ref="containerRef" class="ol-map" :style="{ height: props.height }" />

    <div ref="tooltipRef" class="ol-tip" :class="{ 'is-show': tip.show }">
      <div class="ol-tip__head">
        <strong>{{ tip.name }}</strong>
        <span class="ol-tip__count">{{ tip.count }} 人</span>
      </div>
      <ul v-if="tip.members.length" class="ol-tip__list">
        <li v-for="(m, i) in tip.members.slice(0, 8)" :key="i">
          <span>{{ m.nameDisplay }}</span>
          <span class="ol-tip__sub">{{ m.city || '' }}{{ m.district ? ` · ${m.district}` : '' }}</span>
        </li>
      </ul>
      <div v-else-if="currentLevel < 2" class="ol-tip__hint">点击下钻</div>
    </div>

    <div class="ol-legend">
      <div class="ol-legend__head">
        <span class="ol-legend__title">成员人数</span>
        <span class="ol-legend__unit">人</span>
      </div>
      <div class="ol-legend__scale">
        <div class="ol-legend__bar" />
        <div class="ol-legend__ticks">
          <span v-for="step in legendSteps" :key="step.min">{{ step.label }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_tokens.scss' as _tokens;

.ol-map-wrap {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  border-radius: _tokens.$radius-md;
  background: #FBFAFF; // 无 key 时的浅色底，与白卡和紫色阶协调
}
.ol-map-crumb {
  position: absolute;
  top: _tokens.$sp-3;
  left: _tokens.$sp-3;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 6px 10px;
  font-size: 12px;
  color: _tokens.$text-secondary;
  background: rgba(255, 255, 255, .94);
  border: 1px solid _tokens.$border-color;
  border-radius: _tokens.$radius-sm;
  box-shadow: _tokens.$shadow-card;
  &__sep { color: _tokens.$text-muted; }
  &__item {
    background: none; border: 0; padding: 2px 6px; cursor: pointer;
    color: _tokens.$text-secondary; font-size: 12px; border-radius: 4px;
    &:hover:not(:disabled) { color: _tokens.$brand-purple; background: #F7F5FF; }
    &.is-current { color: _tokens.$brand-purple; font-weight: 600; cursor: default; }
    &:disabled { cursor: default; }
  }
  &__loading { margin-left: auto; color: _tokens.$brand-purple; font-size: 11px; }
}
.ol-map {
  flex: 1;
  width: 100%;
  min-height: 0;
}
.ol-map-loading {
  position: absolute;
  inset: 0;
  z-index: 18;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: linear-gradient(135deg, #FBFAFF, #F3EFFF);

  &__mark {
    position: absolute;
    color: _tokens.$brand-purple;
    opacity: .07;
    pointer-events: none;
  }

  &__inner {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: _tokens.$sp-2;

    strong { color: _tokens.$text-primary; font-size: 13px; font-weight: 600; }
    small { color: _tokens.$text-muted; font-size: 11px; }
  }

  &__spinner {
    width: 30px;
    height: 30px;
    margin-bottom: _tokens.$sp-1;
    border: 2px solid rgba(_tokens.$brand-purple, .16);
    border-top-color: _tokens.$brand-purple;
    border-radius: 50%;
    animation: map-spin .8s linear infinite;
  }
}
.ol-map-loading-line {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  z-index: 19;
  overflow: hidden;
  background: rgba(_tokens.$brand-purple, .08);

  &::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 40%;
    background: linear-gradient(90deg, transparent, _tokens.$brand-purple, transparent);
    animation: map-loading-slide 1.2s ease-in-out infinite;
  }
}
@keyframes map-spin { to { transform: rotate(360deg); } }
@keyframes map-loading-slide {
  from { transform: translateX(-100%); }
  to { transform: translateX(350%); }
}
.ol-tip {
  position: absolute;
  z-index: 30;
  min-width: 170px;
  max-width: 260px;
  padding: 10px 12px;
  pointer-events: none;
  font: 12px/1.5 'Noto Sans SC', 'PingFang SC', sans-serif;
  background: rgba(255, 255, 255, .97);
  border: 1px solid _tokens.$border-color;
  border-radius: 10px;
  box-shadow: 0 8px 28px rgba(30, 30, 30, .14);
  opacity: 0;
  visibility: hidden;
  transition: opacity .12s ease;
  &.is-show { opacity: 1; visibility: visible; }
  &__head {
    display: flex; justify-content: space-between; align-items: center;
    padding-bottom: 6px; margin-bottom: 6px;
    border-bottom: 1px solid _tokens.$border-color;
    strong { color: _tokens.$text-primary; font-size: 13px; }
  }
  &__count { color: _tokens.$brand-purple; font-weight: 600; }
  &__list { margin: 0; padding: 0; list-style: none;
    li { display: flex; justify-content: space-between; gap: 16px; padding: 2px 0; color: _tokens.$text-primary; }
  }
  &__sub { color: _tokens.$text-muted; font-size: 11px; }
  &__hint { color: _tokens.$text-muted; font-size: 11px; margin-top: 4px; }
}
.ol-legend {
  position: absolute;
  right: _tokens.$sp-3;
  bottom: _tokens.$sp-3;
  z-index: 20;
  width: 232px;
  padding: 9px 12px 8px;
  background: rgba(255, 255, 255, .94);
  border: 1px solid _tokens.$border-color;
  border-radius: _tokens.$radius-md;
  box-shadow: _tokens.$shadow-card;
  backdrop-filter: blur(6px);
  pointer-events: none;

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 7px;
  }
  &__title { color: _tokens.$text-primary; font-size: 11px; font-weight: 600; letter-spacing: .2px; }
  &__unit { color: _tokens.$text-muted; font-size: 10px; }
  &__bar {
    height: 7px;
    border-radius: _tokens.$radius-pill;
    background: linear-gradient(90deg, #EDE9FA 0%, #B9A6F5 24%, #9177F5 48%, #6C4CF0 72%, #5B34E8 100%);
  }
  &__ticks {
    display: flex;
    justify-content: space-between;
    margin-top: 5px;
    font-size: 10px;
    color: _tokens.$text-secondary;
    font-family: _tokens.$font-number;
  }
}
</style>
