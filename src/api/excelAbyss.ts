/** 深渊挑战战绩表 Excel 解析：xlsx → 战报行（自动定位表头行 + 中英列名兼容） */
import * as XLSX from 'xlsx'
import type { AbyssReportRow } from '@/types'
import { displayName, splitNameUid } from '@/utils/displayName'

export interface ParsedAbyssExcel {
  rows: AbyssReportRow[]
  fileName: string
  week: string
  title: string
  date: string
  error?: string
}

/** nameUid = 表头把昵称和 UID 写在了一列，如「昵称（UID）」 */
type Field = keyof AbyssReportRow | 'nameUid'

/** 表头归一化后精确匹配 */
const EXACT: Record<string, Field> = {
  rank: 'rank', 名次: 'rank', 排名: 'rank', 排行: 'rank', 序号: 'rank', no: 'rank',
  uid: 'uid', 游戏uid: 'uid', 玩家uid: 'uid', 账号: 'uid', 游戏id: 'uid', 玩家id: 'uid', 成员id: 'uid', id: 'uid',
  name: 'name', 昵称: 'name', 名字: 'name', 玩家昵称: 'name', 成员昵称: 'name', 玩家: 'name', 成员: 'name',
  // 常见于把「昵称（UID）」当作 UID 列下载的表
  昵称uid: 'nameUid', 玩家昵称uid: 'nameUid', 名字uid: 'nameUid', 成员昵称uid: 'nameUid',
  昵称id: 'nameUid', nameuid: 'nameUid',
  namedisplay: 'nameDisplay', 展示名: 'nameDisplay', 显示名: 'nameDisplay',
  damage: 'damage', 伤害: 'damage', 总伤害: 'damage', 伤害量: 'damage', 输出: 'damage',
  输出伤害: 'damage', 本轮伤害: 'damage',
  challenges: 'challenges', 挑战次数: 'challenges', 挑战: 'challenges', 次数: 'challenges', 场次: 'challenges',
  qualified: 'qualified', 达标: 'qualified', 是否达标: 'qualified',
  unregistered: 'unregistered', 未登记: 'unregistered',
  absent: 'absent', 缺席: 'absent', 未参与: 'absent', 未参加: 'absent',
}

/** 精确未命中时的关键词兜底（顺序即优先级，越具体越靠前） */
const FUZZY: { field: Field; keys: string[] }[] = [
  { field: 'unregistered', keys: ['未登记'] },
  { field: 'absent', keys: ['缺席', '未参与', '未参加'] },
  { field: 'qualified', keys: ['达标'] },
  { field: 'damage', keys: ['伤害', '输出'] },
  { field: 'challenges', keys: ['挑战', '次数', '场次'] },
  { field: 'rank', keys: ['名次', '排名', '排行', '序号'] },
  { field: 'nameDisplay', keys: ['展示名', '显示名'] },
  { field: 'uid', keys: ['uid', '账号', '游戏id', '玩家id', '成员id', 'id'] },
  { field: 'name', keys: ['昵称', '名字', '玩家', '成员'] },
]

/** 关键字段权重更高，避免把「深渊挑战战绩表」这类标题行误判成表头 */
const WEIGHT: Partial<Record<Field, number>> = { uid: 3, rank: 3, damage: 3, name: 2 }

function normHeader(v: unknown): string {
  return String(v ?? '')
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/[\s\r\n\t（）()【】\[\]{}:：、/\\|·._-]/g, '')
    .toLowerCase()
}

function headerField(header: string): Field | undefined {
  if (!header) return undefined
  if (EXACT[header]) return EXACT[header]
  // 「玩家昵称（UID）」「昵称/UID」等混合表头：必须同时填昵称和 UID
  const hasName = /(昵称|名字|玩家|成员|name)/i.test(header)
  const hasUid = /(uid|账号|游戏id|玩家id|成员id|id)/i.test(header)
  if (hasName && hasUid) return 'nameUid'
  for (const rule of FUZZY) {
    if (rule.keys.some((key) => header.includes(key))) return rule.field
  }
  return undefined
}

/** 在前 12 行里找命中字段最多的行作为表头 */
function findHeaderRow(matrix: unknown[][]): number {
  let best = 0
  let bestScore = 0
  for (let i = 0; i < Math.min(matrix.length, 12); i++) {
    let score = 0
    for (const cell of matrix[i] || []) {
      const field = headerField(normHeader(cell))
      if (field) score += WEIGHT[field] ?? 1
    }
    if (score > bestScore) {
      bestScore = score
      best = i
    }
  }
  return bestScore >= 3 ? best : 0
}

function str(v: unknown): string {
  if (v === undefined || v === null) return ''
  return String(v).trim()
}

function num(v: unknown): number {
  const s = str(v).replace(/,/g, '')
  if (!s) return 0
  const n = Number(s)
  return Number.isFinite(n) ? Math.round(n) : 0
}

function bool(v: unknown): boolean {
  const s = str(v).toLowerCase()
  return s === '1' || s === 'true' || s === 'yes' || s === 'y' || s === '是' || s === '达标' || s === '未参与' || s === '缺席'
}

/** 从文件名解析深渊挑战日期，如 2026-11-27_深渊战报.xlsx → 2026-11-27 */
export function dateOfAbyssFile(fileName: string): string {
  const m = fileName.match(/(20\d{2})[-_.年](\d{1,2})[-_.月]?(\d{1,2})/)
  if (!m) return ''
  const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3])
  const parsed = new Date(Date.UTC(year, month - 1, day))
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(day)}`
}

/** 回退猜周次：无完整日期时兼容 abyss-2026-W46.xlsx */
function weekOf(fileName: string): string {
  const dated = dateOfAbyssFile(fileName)
  if (dated) return dated
  const legacy = fileName.match(/(\d{4}[-_年]?W?\d{1,2})/i)
  return legacy ? legacy[1].replace(/年|_/g, '-') : ''
}

export async function parseAbyssExcel(file: File): Promise<ParsedAbyssExcel> {
  const empty = (error: string): ParsedAbyssExcel => ({
    rows: [], fileName: file.name, week: '', title: '', date: '', error,
  })
  try {
    const buffer = await file.arrayBuffer()
    const wb = XLSX.read(buffer, { type: 'array' })
    const sheetName = wb.SheetNames.find((n) => /深渊|战报|战绩|abyss/i.test(n)) ?? wb.SheetNames[0]
    if (!sheetName) return empty('Excel 中没有工作表')
    const sheet = wb.Sheets[sheetName]
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1, raw: false, defval: '', blankrows: false,
    })
    if (!matrix.length) return empty('Excel 工作表为空')

    const headerIdx = findHeaderRow(matrix)
    const header = matrix[headerIdx] || []
    const columns: Record<number, Field> = {}
    header.forEach((cell, idx) => {
      const field = headerField(normHeader(cell))
      if (field) columns[idx] = field
    })

    const rows: AbyssReportRow[] = matrix.slice(headerIdx + 1)
      .filter((row) => (row || []).some((cell) => str(cell)))
      .map((row) => {
        const raw: Partial<Record<Field, unknown>> = {}
        Object.entries(columns).forEach(([idx, field]) => {
          const value = (row || [])[Number(idx)]
          if (field === 'nameUid') {
            // 一列里同时写了昵称和 UID：拆开，别把整串塞进 UID 列
            const parts = splitNameUid(value)
            if (parts.name) { raw.name = parts.name; raw.nameDisplay = parts.name }
            if (parts.uid) raw.uid = parts.uid
          } else if (field === 'uid') {
            // 即便表头只写了 UID，单元格也可能是「昵称（UID）」
            const parts = splitNameUid(value)
            raw.uid = parts.uid || str(value)
            if (parts.name && !raw.name) { raw.name = parts.name; raw.nameDisplay = parts.name }
          } else if (field === 'name' || field === 'nameDisplay') {
            const parts = splitNameUid(value)
            raw[field] = parts.name || str(value)
            if (parts.uid && !raw.uid) raw.uid = parts.uid
          } else {
            raw[field] = value
          }
        })
        const inline = splitNameUid(raw.uid)
        const uid = inline.uid || str(raw.uid)
        const name = displayName(str(raw.name) || str(raw.nameDisplay) || inline.name || '战报成员')
        const absent = bool(raw.absent)
        return {
          rank: num(raw.rank),
          uid,
          name,
          nameDisplay: displayName(str(raw.nameDisplay) || name),
          damage: num(raw.damage),
          challenges: num(raw.challenges),
          qualified: bool(raw.qualified),
          unregistered: !uid || bool(raw.unregistered),
          absent,
        } as AbyssReportRow
      })
      .filter((r) => r.rank > 0 || r.uid || r.name !== '战报成员' || r.damage > 0 || r.challenges > 0)

    rows.sort((a, b) => (a.rank || 9999) - (b.rank || 9999))
    if (rows.length === 0) {
      const seen = header.map(str).filter(Boolean).join('、') || '（空）'
      return empty(`未解析到有效战绩行。识别到的表头：${seen}；请使用「名次 / UID / 昵称 / 伤害 / 挑战次数」等列`)
    }
    const today = new Date().toISOString().slice(0, 10)
    const date = dateOfAbyssFile(file.name) || today
    const week = dateOfAbyssFile(file.name) || weekOf(file.name)
    return {
      rows,
      fileName: file.name,
      week,
      title: `深渊战报 · ${week || date}`,
      date,
    }
  } catch (e) {
    return empty(`Excel 解析失败：${(e as Error).message}`)
  }
}
