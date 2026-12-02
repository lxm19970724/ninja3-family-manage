/**
 * 一次性抓取全国省/市/区三级 GeoJSON 边界（阿里 DataV 公开数据源），
 * 生成后端导入所需的两个 JSON 文件：
 *   - geo-regions.json : 行政区元数据（adcode/parent/level/name/center/centroid）
 *   - geo-geometry.json: 每个「父级 adcode」的下级要素切片
 *
 * 关键：{adcode}_full 返回的是该级的「下级要素」集合，且已含下级完整边界。
 *   100000_full → 省级要素（全国视图）
 *   {省}_full    → 市级要素（省级下钻视图）；直辖市直接返回区县要素
 *   {市}_full    → 区县要素（市级下钻视图，最底层，不再下钻）
 * 因此只需抓到市级 full，共 1 + 34 + ~340 次请求。
 *
 * 用法：node scripts/fetch-geo.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const OUT_DIR = path.resolve(__dirname, '../geo-data')
const BASE = 'https://geo.datav.aliyun.com/areas_v3/bound'
const PROVINCES = ['110000', '120000', '130000', '140000', '150000', '210000', '220000', '230000',
  '310000', '320000', '330000', '340000', '350000', '360000', '370000', '410000', '420000', '430000',
  '440000', '450000', '460000', '500000', '510000', '520000', '530000', '540000', '610000', '620000',
  '630000', '640000', '650000', '710000', '810000', '820000']
const CONCURRENCY = 4
const SLEEP_MS = 300

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function fetchJson(adcode, retries = 5) {
  const url = `${BASE}/${adcode}_full.json`
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) })
      if (res.status === 404) return null
      // 403 多为 DataV 限流，退避后重试
      if (res.status === 403) { await sleep(2000 * (i + 1)); continue }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch (e) {
      if (i === retries - 1) { console.warn(`  ! ${adcode} 失败: ${e.message}`); return null }
      await sleep(1000 * (i + 1))
    }
  }
  return null
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length)
  let idx = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++
      results[i] = await fn(items[i])
      await sleep(SLEEP_MS)
    }
  })
  await Promise.all(workers)
  return results
}

/** 抽取要素元数据；返回 { regions, nextCodes }，nextCodes = 仍需抓 full 的下级码（level 1/2） */
function extractFeatures(geojson) {
  const regions = []
  const nextCodes = []
  if (!geojson?.features) return { regions, nextCodes }
  for (const f of geojson.features) {
    const p = f.properties || {}
    const adcode = String(p.adcode ?? '')
    if (!adcode || adcode.endsWith('_JD') || !/^\d{6}$/.test(adcode)) continue
    const level = p.level === 'province' ? 1 : p.level === 'city' ? 2 : p.level === 'district' ? 3 : 0
    const center = Array.isArray(p.center) ? p.center : null
    const centroid = Array.isArray(p.centroid) ? p.centroid : center
    regions.push({
      adcode,
      parentAdcode: String(p.parent?.adcode ?? ''),
      level,
      name: p.name || '',
      shortName: (p.name || '').replace(/(省|市|自治区|特别行政区|壮族|回族|维吾尔|自治州|地区|盟)$/g, ''),
      center,
      centroid,
    })
    if (level === 1 || level === 2) nextCodes.push(adcode)
  }
  return { regions, nextCodes }
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const allRegions = []
  const geometry = {}
  const failed = []

  console.log('[1/3] 抓国家级边界 (100000)...')
  const national = await fetchJson('100000')
  if (!national) throw new Error('国家级边界抓取失败')
  const nationalEx = extractFeatures(national)
  allRegions.push(...nationalEx.regions)
  geometry['100000'] = { name: '全国', geojson: national }

  // 省级父码：显式清单 ∪ 国家级解析出的省级，避免港澳台/台湾遗漏
  const provinceCodes = [...new Set([...PROVINCES, ...nationalEx.regions.filter((r) => r.level === 1).map((r) => r.adcode)])]
  console.log(`[2/3] 抓 ${provinceCodes.length} 个省级切片...`)
  const provinceResults = await mapLimit(provinceCodes, CONCURRENCY, async (code) => ({ code, json: await fetchJson(code) }))

  const cityCodes = []
  for (const { code, json } of provinceResults) {
    if (json) {
      const ex = extractFeatures(json)
      allRegions.push(...ex.regions)
      geometry[code] = { name: ex.regions[0]?.name || code, geojson: json }
      cityCodes.push(...ex.nextCodes)
    } else {
      failed.push(code)
      const inNational = nationalEx.regions.filter((r) => r.adcode === code)
      if (inNational.length) geometry[code] = { name: inNational[0].name, geojson: { type: 'FeatureCollection', features: national.features.filter((f) => String(f.properties?.adcode) === code) } }
    }
  }

  console.log(`[3/3] 抓 ${cityCodes.length} 个市级切片（返回区县要素）...`)
  const cityResults = await mapLimit(cityCodes, CONCURRENCY, async (code) => ({ code, json: await fetchJson(code) }))
  for (const { code, json } of cityResults) {
    if (json) {
      const ex = extractFeatures(json)
      allRegions.push(...ex.regions)
      geometry[code] = { name: ex.regions[0]?.name || code, geojson: json }
    } else failed.push(code)
  }

  const uniqRegions = [...new Map(allRegions.map((r) => [r.adcode, r])).values()].sort((a, b) => a.adcode.localeCompare(b.adcode))
  fs.writeFileSync(path.join(OUT_DIR, 'geo-regions.json'), JSON.stringify(uniqRegions))
  fs.writeFileSync(path.join(OUT_DIR, 'geo-geometry.json'), JSON.stringify(geometry))

  console.log(`\n完成: ${uniqRegions.length} 个行政区 | ${Object.keys(geometry).length} 份切片 | 失败 ${failed.length}`)
  console.log(`省级 ${uniqRegions.filter((r) => r.level === 1).length} / 市级 ${uniqRegions.filter((r) => r.level === 2).length} / 区县 ${uniqRegions.filter((r) => r.level === 3).length}`)
  if (failed.length) console.log(`失败码: ${failed.join(' ')}`)
  console.log(`geo-regions.json ${(fs.statSync(path.join(OUT_DIR, 'geo-regions.json')).size / 1024).toFixed(0)}KB / geo-geometry.json ${(fs.statSync(path.join(OUT_DIR, 'geo-geometry.json')).size / 1024 / 1024).toFixed(1)}MB`)
}

main().catch((e) => { console.error(e); process.exit(1) })
