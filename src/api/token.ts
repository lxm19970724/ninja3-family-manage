/**
 * JWT 存取（独立模块，避免 http 与 session 的循环依赖）。
 * localStorage 只保存 token 与「记住密码」偏好，不保存业务数据。
 */

const TOKEN_KEY = 'family_jwt_token'

/** 登录成功后写入后端签发的 JWT */
export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // 隐私模式下忽略
  }
}

/** 读取当前 JWT（无 token 返回空串） */
export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

/** 清除 JWT（退出登录 / 401） */
export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    // 忽略
  }
}

/** JWT 是否存在（供路由守卫与会话恢复使用） */
export function hasToken(): boolean {
  return getToken().length > 0
}

/**
 * 解析 JWT payload（仅读 role/tenantId/account，不验签——验签由后端完成）。
 */
export interface JwtPayload {
  sub?: string
  name?: string
  role?: string
  tenantId?: string
  exp?: number
  [key: string]: unknown
}

export function parseToken(token: string = getToken()): JwtPayload | null {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length < 2) return null
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    )
    return JSON.parse(json) as JwtPayload
  } catch {
    return null
  }
}

/** token 是否过期（exp 单位秒） */
export function isTokenExpired(): boolean {
  const payload = parseToken()
  if (!payload?.exp) return false
  return payload.exp * 1000 <= Date.now()
}
