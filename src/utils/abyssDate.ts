/**
 * 深渊挑战日期工具。深渊挑战固定每周五进行。
 * 趋势横坐标取「战报上传时间之前最近的一个周五」，再按周向前/down 推导。
 * 全部用本地时间解析与格式化，避免 toISOString 的 UTC 时区偏移。
 */

/** 解析 'YYYY-MM-DD HH:mm' 或 'YYYY-MM-DD' 为本地 Date */
function parseLocalDate(value: string): Date {
  const datePart = value.slice(0, 10)
  const [year, month, day] = datePart.split('-').map(Number)
  return new Date(year, (month ?? 1) - 1, day ?? 1)
}

/** 本地日期 → 'YYYY-MM-DD' */
function formatLocalDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 上传时间之前（含当天）最近的一个周五日期 */
export function latestFridayBefore(dateTime: string): string {
  const date = parseLocalDate(dateTime)
  // getDay: 周日=0 … 周五=5；算出与周五的差距并回退
  const daysBack = (date.getDay() - 5 + 7) % 7
  date.setDate(date.getDate() - daysBack)
  return formatLocalDate(date)
}

/**
 * 由基准周五生成最近 count 个周五日期（含基准），从旧到新排列。
 * @param baseFriday 基准周五（YYYY-MM-DD），通常为最新一期战报对应周五
 * @param count 周数，默认 6
 */
export function fridaySeries(baseFriday: string, count = 6): string[] {
  const base = parseLocalDate(baseFriday)
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(base)
    date.setDate(date.getDate() - (count - 1 - index) * 7)
    return formatLocalDate(date)
  })
}
