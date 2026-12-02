/** 认证接口：登录 / 当前用户 / 退出 / 健康检查 */
import { request } from './http'
import { setToken, clearToken } from './token'
import type { Role } from '@/types'

export interface LoginResult {
  token: string
  account: string
  name: string
  /** 家族名称：侧栏/顶栏展示用 */
  familyName?: string | null
  role: Role
  /** 统一身份（族长/豪杰/新锐等），为空时按 role 兜底 */
  identity?: string | null
  tenantId: string
  memberId: string | null
  /** 成员头像：preset:N 或 /api/files/avatars/... */
  avatar?: string | null
  homePath: string
  plan: string
  expireAt: string
  /** 地区资料是否已录入完整 */
  regionCompleted?: boolean
  /** 是否分发平台账号（豁免地区强制录入） */
  distributedAccount?: boolean
  /** 后端权威判定：是否必须录入地区后才能使用系统 */
  regionRequired?: boolean
}

export interface MeResult {
  account: string
  name: string
  /** 家族名称：侧栏/顶栏展示用 */
  familyName?: string | null
  role: Role
  /** 统一身份（族长/豪杰/新锐等），为空时按 role 兜底 */
  identity?: string | null
  tenantId: string
  memberId: string | null
  status: string
  /** 成员头像：preset:N 或 /api/files/avatars/... */
  avatar?: string | null
  /** 地区资料是否已录入完整 */
  regionCompleted?: boolean
  /** 是否分发平台账号（豁免地区强制录入） */
  distributedAccount?: boolean
  /** 后端权威判定：是否必须录入地区后才能使用系统 */
  regionRequired?: boolean
}

/** 登录：成功后自动写入 JWT（token 由响应拦截器解包后返回） */
export async function login(account: string, password: string): Promise<LoginResult> {
  const result = await request<LoginResult>({
    url: '/auth/login',
    method: 'POST',
    data: { account, password },
  })
  setToken(result.token)
  return result
}

/** 获取当前登录用户（后端权威角色与租户） */
export function fetchMe(): Promise<MeResult> {
  return request<MeResult>({ url: '/auth/me', method: 'GET' })
}

/** 退出登录（后端无状态，仅清除本地 token） */
export async function logout(): Promise<void> {
  try {
    await request({ url: '/auth/logout', method: 'POST' })
  } finally {
    clearToken()
  }
}

/** 后端健康检查（免鉴权） */
export function health(): Promise<string> {
  return request<string>({ url: '/auth/health', method: 'GET' })
}
