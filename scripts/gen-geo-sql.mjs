/**
 * 把 geo-data 下的 JSON 转成 MySQL 可执行 SQL 脚本（供后端导入）。
 * 输出：geo-data/import-geo.sql
 *   - t_geo_region  : 行政区元数据
 *   - t_geo_geometry: 下级要素 GeoJSON 切片
 *   - t_member.region_code 回填 UPDATE（按省/市/区名称匹配，含直辖市兼容）
 *
 * 用法：node scripts/gen-geo-sql.mjs
 * 执行：mysql -h127.0.0.1 -uninja -p ninja3_family < geo-data/import-geo.sql
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.resolve(__dirname, '../geo-data')
const OUT = path.join(DATA_DIR, 'import-geo.sql')

const regions = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'geo-regions.json'), 'utf8'))
const geometry = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'geo-geometry.json'), 'utf8'))

const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/'/g, "''")
const json = (v) => v == null ? 'NULL' : `'${JSON.stringify(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`

const lines = []
lines.push('-- 全国行政区 GeoJSON 下钻数据（由 scripts/gen-geo-sql.mjs 生成）')
lines.push('SET NAMES utf8mb4;')
lines.push('SET FOREIGN_KEY_CHECKS = 0;')
lines.push('')
lines.push('DELETE FROM t_geo_geometry;')
lines.push('DELETE FROM t_geo_region;')
lines.push('')

// 行政区元数据（分批 INSERT，避免单条 SQL 过大）
const CHUNK = 200
for (let i = 0; i < regions.length; i += CHUNK) {
  const chunk = regions.slice(i, i + CHUNK)
  const values = chunk.map((r) => `(${`'${esc(r.adcode)}'`},${`'${esc(r.parentAdcode)}'`},${r.level},${`'${esc(r.name)}'`},${`'${esc(r.shortName)}'`},${json(r.center)},${json(r.centroid)},1)`).join(',\n')
  lines.push(`INSERT INTO t_geo_region (adcode,parent_adcode,level,name,short_name,center,centroid,enabled) VALUES\n${values};`)
  lines.push('')
}

// 几何切片：逐个 INSERT（单条最大约 1MB，避免 packet 限制）
for (const [adcode, entry] of Object.entries(geometry)) {
  const payload = JSON.stringify(entry.geojson).replace(/\\/g, '\\\\').replace(/'/g, "''")
  lines.push(`INSERT INTO t_geo_geometry (adcode,name,geojson) VALUES ('${esc(adcode)}','${esc(entry.name)}','${payload}');`)
}
lines.push('')

// 成员 region_code 回填：用「区县名 + 省级名」匹配，绕开直辖市「市辖区」中间层差异。
// r3.parent 可能是市（level=2）或直辖市本身（level=3 直接挂省），故向上找 level=1 祖先比对省名。
lines.push('-- 成员地区码回填（按区县名+省名匹配，兼容直辖市，仅填 region_code 为空者）')
lines.push(`UPDATE t_member m`)
lines.push(`JOIN t_geo_region r3 ON r3.level=3 AND r3.name=m.district`)
lines.push(`JOIN t_geo_region rp ON rp.level=1 AND (`)
lines.push(`  (r3.parent_adcode=rp.adcode) OR`)
lines.push(`  (r3.parent_adcode IN (SELECT adcode FROM t_geo_region WHERE level=2) AND rp.adcode=LEFT(r3.parent_adcode,2)+'0000')`)
lines.push(`)`)
lines.push(`SET m.region_code=r3.adcode WHERE (m.region_code IS NULL OR m.region_code='') AND m.district IS NOT NULL AND m.district<>'';`)
lines.push('')

fs.writeFileSync(OUT, lines.join('\n'), 'utf8')
console.log(`生成: ${OUT}`)
console.log(`行政区 ${regions.length} 条 / 几何切片 ${Object.keys(geometry).length} 条 / 文件 ${(fs.statSync(OUT).size / 1024 / 1024).toFixed(1)}MB`)
