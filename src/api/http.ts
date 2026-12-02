/**
 * Axios 实例与全局拦截器。
 *
 * - baseURL 走 Vite 代理 `/api` → http://127.0.0.1:8081（见 vite.config.ts）
 * - 请求拦截器自动注入 `Authorization: Bearer <token>`
 * - 响应拦截器拆封后端统一响应体 `{ code, data, message }`，code=0 直接返回 data
 * - code=4021（套餐到期）/ 401（未授权）派发全局事件，由 stores/session 统一处理
 *
 * 所有业务 API 模块（auth.ts / members.ts / ...）只依赖本文件的 request 方法。
 */
import axios, { AxiosError, type AxiosInstance, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios'
import { getToken } from './token'

/** 后端业务错误码 */
export const CODE = {
  OK: 0,
  FAIL: 1,
  VALIDATION: 4000,
  SUBSCRIPTION_EXPIRED: 4021,
  UNAUTHORIZED: 4010,
  FORBIDDEN: 4030,
  /** 未录入所在地区，业务接口被后端拦截 */
  REGION_REQUIRED: 4282,
  SERVER_ERROR: 5000,
} as const

/** 全局事件名（session store 监听） */
export const API_EVENT = {
  EXPIRED: 'family:subscription-expired',
  UNAUTHORIZED: 'family:unauthorized',
  FORBIDDEN: 'family:forbidden',
  REGION_REQUIRED: 'family:region-required',
} as const

/** 业务异常：code 为后端 code，httpStatus 为 HTTP 状态码 */
export class ApiError extends Error {
  readonly code: number
  readonly httpStatus: number

  constructor(message: string, code: number, httpStatus: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.httpStatus = httpStatus
  }
}

export interface BackendResponse<T> {
  code: number
  data: T
  message: string
}

const http: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
})

/* ----------------------------- 请求拦截器 ----------------------------- */
http.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getToken()
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => Promise.reject(error),
)

/* ----------------------------- 响应拦截器 ----------------------------- */
http.interceptors.response.use(
  (response) => {
    const body = response.data as BackendResponse<unknown>
    // 非统一响应体（如静态资源）原样返回
    if (!body || typeof body !== 'object' || !('code' in body)) {
      return response.data
    }
    if (body.code === CODE.OK) {
      // 关键：直接把 data 交给调用方，业务层无需层层 .data.data
      return body.data
    }
    handleBizError(body.code, body.message, response.status)
    return Promise.reject(new ApiError(body.message || '请求失败', body.code, response.status))
  },
  (error: AxiosError<BackendResponse<unknown>>) => {
    const status = error.response?.status ?? 0
    const body = error.response?.data
    const code = body?.code ?? status
    const message = body?.message ?? networkMessage(status, error)

    // 后端对业务异常返回非 2xx，但 body 里仍是统一响应体，走同一处理
    if (body && typeof body === 'object' && 'code' in body) {
      handleBizError(body.code!, body.message ?? message, status)
      return Promise.reject(new ApiError(body.message ?? message, body.code!, status))
    }

    if (status === 401) {
      window.dispatchEvent(new CustomEvent(API_EVENT.UNAUTHORIZED))
    } else if (status === 403) {
      window.dispatchEvent(new CustomEvent(API_EVENT.FORBIDDEN, { detail: message }))
    }
    return Promise.reject(new ApiError(message, code, status))
  },
)

/** 统一派发到期/权限事件，401/403 由 session 决定是否跳转 */
function handleBizError(code: number, message: string, status: number): void {
  if (code === CODE.REGION_REQUIRED) {
    // 地区未录入：不清会话、不跳登录，只让全局弹窗强制接管
    window.dispatchEvent(new CustomEvent(API_EVENT.REGION_REQUIRED, { detail: message }))
  } else if (code === CODE.SUBSCRIPTION_EXPIRED) {
    window.dispatchEvent(new CustomEvent(API_EVENT.EXPIRED, { detail: message }))
  } else if (code === CODE.UNAUTHORIZED || status === 401) {
    window.dispatchEvent(new CustomEvent(API_EVENT.UNAUTHORIZED))
  } else if (code === CODE.FORBIDDEN || status === 403) {
    window.dispatchEvent(new CustomEvent(API_EVENT.FORBIDDEN, { detail: message }))
  }
}

function networkMessage(status: number, error: AxiosError): string {
  if (status === 0) return '无法连接服务器，请检查后端服务是否已启动（8081）'
  if (status >= 500) return '服务器内部错误，请稍后重试'
  return error.message || '网络异常'
}

/** 业务层统一调用入口，返回已解包的 data */
export function request<T = unknown>(config: AxiosRequestConfig): Promise<T> {
  return http.request(config) as unknown as Promise<T>
}

export default http
