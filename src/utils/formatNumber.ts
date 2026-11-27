/**
 * 数值展示格式化（渲染层专用）。
 * 约定：真值始终以 number 保存，不因展示截断；伤害等大数一律完整输出，不缩写为 M / 万。
 */
export function formatDamage(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return Math.round(value).toLocaleString('en-US')
}
