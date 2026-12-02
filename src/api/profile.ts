/** 个人中心接口：地区树（免鉴权）、地区补录、头像设置与上传 */
import { request } from './http'
import type { RegionNode } from '@/types'

export interface BackendRegionNode {
  code: string
  name: string
  children?: BackendRegionNode[]
}

/** 后端地区树结构与前端 RegionNode 一致，直接透传 */
export function getRegionTree(): Promise<RegionNode[]> {
  return request<RegionNode[]>({ url: '/region/tree', method: 'GET' })
}

export interface RegionUpdateResult {
  ok: boolean
  regionCompleted: boolean
  regionRequired: boolean
  message?: string
}

/** 保存当前登录人的省 / 市 / 区县；regionCode 为入库行政区 6 位 adcode（由地区选择器给出） */
export function updateMyRegion(province: string, city: string, district: string, regionCode?: string): Promise<RegionUpdateResult> {
  return request<RegionUpdateResult>({
    url: '/me/region',
    method: 'PUT',
    data: { province, city, district, ...(regionCode ? { regionCode } : {}) },
  })
}

export interface AvatarUpdateResult {
  ok: boolean
  avatar: string
}

/** 设置当前成员头像：'' 恢复默认；preset:N 选预设；上传接口返回的路径 */
export function updateMyAvatar(avatar: string): Promise<AvatarUpdateResult> {
  return request<AvatarUpdateResult>({ url: '/me/avatar', method: 'PUT', data: { avatar } })
}

/** 上传成员头像文件，后端落盘并直接写入成员档案 */
export function uploadMyAvatar(file: File): Promise<AvatarUpdateResult & { url: string }> {
  const form = new FormData()
  form.append('file', file)
  return request<AvatarUpdateResult & { url: string }>({
    url: '/me/avatar/upload',
    method: 'POST',
    data: form,
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}
