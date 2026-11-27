/**
 * 展示名规范化：剥离 Excel 昵称中的「组合字符」（Unicode Mark 类别）。
 *
 * 背景：部分昵称用了花体装饰符（如 凉̶̨白͓开༗），其中 ̶(U+0336)、̨(U+0328)、͓(U+0353)
 * 属于组合字符（Mn），必须叠加到前一个基字上才有意义。中文字体不含这些字形，
 * 浏览器会把它们当独立字符渲染成方框「▧」，且跨字体无法完成叠加。
 *
 * 处理：按 Unicode 属性 \p{M} 剥离全部 Mark（Mn/Mc/Me），再剥离藏文块特殊符号，
 * 得到可读的「凉白开」。基字、emoji、常见独立符号（☯ ♛ ❀ ° 等）一律保留，
 * 由 _tokens.scss 的符号字体栈兜底显示。
 *
 * 注意：本函数只用于 UI 展示，不改写 Member.name（Excel 真值）；
 * 真值原样保存在 nameRaw 字段，供数据核对 / 导出使用。
 * 仅适用于中文昵称场景；若将来支持泰文、阿拉伯文等依赖组合符的语言，需按语言关闭剥离。
 */
export function displayName(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw
    .replace(/\p{M}/gu, '')          // 组合符：删除线 / 附加音标 / 叠字符号
    .replace(/[\u0F00-\u0FFF]/gu, '') // 藏文块：༗ ࿐ 等在中文语境显示为方框的小众符号
}

/** 判断原始昵称是否含组合符（用于 UI 提示「已按展示名显示」） */
export function hasCombiningMarks(raw: string | null | undefined): boolean {
  if (!raw) return false
  return /\p{M}/u.test(raw)
}

export interface NameUidParts {
  /** 已清洗装饰符的昵称 */
  name: string
  /** 纯数字 UID；无法识别时为空 */
  uid: string
}

/**
 * 拆分「昵称（UID）」这类混合单元格。
 * Excel 里常见两种写法：
 *  - 凉̶̨白͓开༗（200116265）  → name=凉白开，uid=200116265
 *  - 200116265               → name=''，uid=200116265
 * 昵称列也可能误填成混合值，故统一走这里，避免把整串当 UID 显示在 UID 列。
 */
export function splitNameUid(raw: unknown): NameUidParts {
  if (raw === null || raw === undefined) return { name: '', uid: '' }
  const s = String(raw).trim()
  if (!s) return { name: '', uid: '' }

  const bracket = s.match(/^(.*?)[（(]\s*(\d{5,})\s*[）)]\s*$/)
  if (bracket) return { name: displayName(bracket[1]), uid: bracket[2] }

  const digits = s.match(/\d{5,}/)
  if (digits) {
    const uid = digits[0]
    const inlineName = displayName(s.replace(uid, '').replace(/[（()）\s、,，]/g, ''))
    return { name: inlineName, uid }
  }
  return { name: displayName(s), uid: '' }
}
