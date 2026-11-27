/** 成员表 Excel 解析：xlsx → 成员行；列名中英兼容 */
import * as XLSX from 'xlsx'
import type { Member } from '@/types'
import { splitNameUid } from '@/utils/displayName'
import { parseAbyssExcel } from './excelAbyss'

export interface ExcelMemberRow {
  uid: string
  name: string
  nameDisplay: string
  role: string
  job: string
  level: number | null
  join: string
  title: string
  team: string
  province: string
  city: string
  district: string
}

/** 列名别名：第一行表头 → 标准字段 */
const FIELD_ALIASES: Record<string, keyof ExcelMemberRow> = {
  uid: 'uid', UID: 'uid', 'uid（游戏ID）': 'uid', 游戏id: 'uid', 账号: 'uid', id: 'uid',
  name: 'name', 昵称: 'name', 成员昵称: 'name', 名字: 'name',
  职位: 'role', 角色: 'role', role: 'role',
  职业: 'job', job: 'job',
  等级: 'level', level: 'level',
  '成员加入时间': 'join', 加入时间: 'join', join: 'join', 入群时间: 'join',
  称号: 'title', title: 'title',
  队伍: 'team', team: 'team',
  省: 'province', 省份: 'province', province: 'province',
  市: 'city', 城市: 'city', city: 'city',
  区: 'district', 地区: 'district', district: 'district',
}

/** 表头归一化：去全角/空白/括号冒号，便于「昵称（UID：）」「UID（游戏ID）」等混合表头匹配 */
function normHeader(v: string): string {
  return v
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/[\s\r\n\t（）()【】\[\]{}:：、/\\|·._-]/g, '')
    .toLowerCase()
}

function pick(raw: Record<string, unknown>, field: keyof ExcelMemberRow): unknown {
  // ① 精确别名（原样 key）
  for (const [alias, f] of Object.entries(FIELD_ALIASES)) {
    if (f === field && raw[alias] !== undefined && raw[alias] !== null && String(raw[alias]).trim() !== '') {
      return raw[alias]
    }
  }
  // ② 归一化表头匹配；混合表头「昵称（UID：）」归一化后为「昵称uid」，按字段语义拆解
  const keys = Object.keys(raw)
  for (const [alias, f] of Object.entries(FIELD_ALIASES)) {
    if (f !== field) continue
    const target = normHeader(alias)
    if (!target) continue
    const hit = keys.find((k) => normHeader(k) === target)
    if (hit && String(raw[hit]).trim() !== '') return raw[hit]
  }
  if (field === 'uid') {
    const uidKey = keys.find((k) => /(uid|账号|游戏id|玩家id|成员id|^id$)/i.test(normHeader(k)))
    if (uidKey && String(raw[uidKey]).trim() !== '') return raw[uidKey]
  }
  if (field === 'name') {
    const nameKey = keys.find((k) => /(昵称|名字|玩家|成员|name)/i.test(normHeader(k)))
    if (nameKey && String(raw[nameKey]).trim() !== '') return raw[nameKey]
  }
  return undefined
}

function str(v: unknown): string {
  if (v === undefined || v === null) return ''
  // UID 可能是数字（精度风险），xlsx 用 raw:false 读成字符串即可
  return String(v).trim()
}

function normalizeDate(v: unknown): string {
  const s = str(v)
  if (!s) return ''
  // Excel 序列号日期
  if (/^\d+(\.\d+)?$/.test(s)) {
    try {
      const d = XLSX.SSF.parse_date_code(Number(s))
      if (d) return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`
    } catch { /* ignore */ }
  }
  return s.slice(0, 10).replace(/\//g, '-')
}

export interface ParsedExcel {
  rows: ExcelMemberRow[]
  fileName: string
  error?: string
}

/** 解析 Excel 文件（.xlsx/.xls/.csv），返回标准化成员行 */
export async function parseMemberExcel(file: File): Promise<ParsedExcel> {
  try {
    const buffer = await file.arrayBuffer()
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true })
    const sheetName = wb.SheetNames.find((n) => /成员|member/i.test(n)) ?? wb.SheetNames[0]
    if (!sheetName) return { rows: [], fileName: file.name, error: 'Excel 中没有工作表' }
    const sheet = wb.Sheets[sheetName]
    // raw:false 让数字/日期按显示值读成字符串，避免 UID 精度丢失
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { raw: false, defval: '' })
    const rows = rawRows.map((raw) => {
      const nameRaw = str(pick(raw, 'name'))
      const uidRaw = str(pick(raw, 'uid'))
      // 「昵称（UID：200116265）」写在一列时，拆成昵称 + 纯 UID；两列都可能是混合值
      const fromName = splitNameUid(nameRaw)
      const fromUid = splitNameUid(uidRaw)
      const uid = fromUid.uid || fromName.uid || uidRaw
      const name = fromName.name || fromUid.name || nameRaw
      const levelRaw = str(pick(raw, 'level'))
      return {
        uid,
        name,
        nameDisplay: str(pick(raw, 'nameDisplay')) || name,
        role: str(pick(raw, 'role')),
        job: str(pick(raw, 'job')),
        level: levelRaw ? Number(levelRaw) || null : null,
        join: normalizeDate(pick(raw, 'join')),
        title: str(pick(raw, 'title')),
        team: str(pick(raw, 'team')),
        province: str(pick(raw, 'province')),
        city: str(pick(raw, 'city')),
        district: str(pick(raw, 'district')),
      } as ExcelMemberRow
    }).filter((r) => r.name || r.uid) // 丢弃空行
    if (rows.length === 0) return { rows: [], fileName: file.name, error: '未解析到有效成员行，请检查表头是否包含「昵称」或「UID」' }
    return { rows, fileName: file.name }
  } catch (e) {
    return { rows: [], fileName: file.name, error: `Excel 解析失败：${(e as Error).message}` }
  }
}

/** 从深渊战绩表提取的 UID/昵称（用于与用户表按 UID 合并去重） */
export interface AbyssUidRow { uid: string; name: string }

/**
 * 解析深渊战绩表，仅提取 UID + 昵称。
 * 复用战报解析器（自动跳过标题行、定位真实表头、拆分「昵称（UID：xxx）」混合列），
 * 保证与「深渊战报」页同一份数据口径，避免标题行被误当表头导致 UID 提取失败。
 */
export async function parseUidSheet(file: File): Promise<{ rows: AbyssUidRow[]; fileName: string; error?: string }> {
  const parsed = await parseAbyssExcel(file)
  if (parsed.error) {
    // 战绩表可能只含 UID 列而无完整战报字段，回退到通用提取
    return parseUidSheetFallback(file)
  }
  const out: AbyssUidRow[] = []
  const seen = new Set<string>()
  for (const row of parsed.rows) {
    const uid = row.uid
    if (!uid || seen.has(uid)) continue
    seen.add(uid)
    out.push({ uid, name: row.name })
  }
  if (!out.length) return parseUidSheetFallback(file)
  return { rows: out, fileName: file.name }
}

/** 通用兜底：任意含 UID 的 Excel，逐单元格抽取 UID（兼容无完整战报字段的简表） */
async function parseUidSheetFallback(file: File): Promise<{ rows: AbyssUidRow[]; fileName: string; error?: string }> {
  try {
    const buffer = await file.arrayBuffer()
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true })
    const sheetName = wb.SheetNames[0]
    if (!sheetName) return { rows: [], fileName: file.name, error: 'Excel 中没有工作表' }
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], { raw: false, defval: '' })
    const out: AbyssUidRow[] = []
    const seen = new Set<string>()
    for (const raw of rawRows) {
      const uidRaw = str(pick(raw, 'uid'))
      const nameRaw = str(pick(raw, 'name'))
      const fromName = splitNameUid(nameRaw)
      const fromUid = splitNameUid(uidRaw)
      let uid = fromUid.uid || fromName.uid || uidRaw
      let name = fromName.name || fromUid.name || nameRaw
      if (!uid) {
        for (const value of Object.values(raw)) {
          const parts = splitNameUid(value)
          if (parts.uid) { uid = parts.uid; name = name || parts.name; break }
        }
      }
      if (!uid || seen.has(uid)) continue
      seen.add(uid)
      out.push({ uid, name })
    }
    if (!out.length) return { rows: [], fileName: file.name, error: '未从战绩表中提取到 UID，请检查表头是否包含「昵称（UID）」或「UID」列' }
    return { rows: out, fileName: file.name }
  } catch (e) {
    return { rows: [], fileName: file.name, error: `Excel 解析失败：${(e as Error).message}` }
  }
}

/** 按 UID 合并用户表与战绩表：用户表字段优先，战绩表仅补充缺失 UID；同一 UID 只保留一条 */
export function mergeByUid(userRows: ExcelMemberRow[], abyssRows: AbyssUidRow[]): ExcelMemberRow[] {
  const map = new Map<string, ExcelMemberRow>()
  userRows.forEach((r) => { if (r.uid) map.set(r.uid, { ...r }) })
  abyssRows.forEach((a) => {
    if (!a.uid || map.has(a.uid)) return
    map.set(a.uid, {
      uid: a.uid, name: a.name, nameDisplay: a.name, role: '', job: '', level: null,
      join: '', title: '', team: '', province: '', city: '', district: '',
    })
  })
  // 无 UID 的用户表行原样保留（computeDiff 会按新增处理）
  return [...userRows.filter((r) => !r.uid), ...map.values()]
}

/** 标记来源：用于列表展示「新加入 / 退出家族」 */
export type MemberChangeMark = 'new' | 'left' | ''

export interface ImportDiff {
  toAdd: ExcelMemberRow[]
  toRemove: Member[]
  /** Excel 全表 UID，后端据此权威判定退出/恢复 */
  allUids: string[]
  existingCount: number
  /** 本次差异涉及的 UID → 标记 */
  marks: Map<string, MemberChangeMark>
}

/** 计算差异：Excel 中有、当前没有 → 新增；当前有、Excel 没有 → 退出（按 UID 匹配） */
export function computeDiff(excelRows: ExcelMemberRow[], current: Member[]): ImportDiff {
  const currentByUid = new Map<string, Member>()
  current.forEach((m) => currentByUid.set(m.account, m))
  const excelUids = new Set(excelRows.filter((r) => r.uid).map((r) => r.uid))

  const toAdd = excelRows.filter((r) => !r.uid || !currentByUid.has(r.uid))
  // 仅当 Excel 带了大量 UID（>=当前成员数的一半）时才计算"退出"，避免无 UID 的表格误删成员
  const shouldComputeRemove = excelUids.size >= Math.max(1, Math.floor(current.length / 2))
  const toRemove = shouldComputeRemove ? current.filter((m) => !excelUids.has(m.account)) : []
  const marks = new Map<string, MemberChangeMark>()
  toAdd.forEach((r) => { if (r.uid) marks.set(r.uid, 'new') })
  toRemove.forEach((m) => marks.set(m.account, 'left'))
  return { toAdd, toRemove, allUids: [...excelUids], existingCount: current.length, marks }
}
