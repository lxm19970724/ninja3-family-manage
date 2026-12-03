/** 内容接口：公告发布/置顶、动态审核/点赞/评论/发布 */
import { request } from './http'
import type { Announcement, Moment } from '@/types'
import type { PageResult } from './members'

export function getAnnouncements(params: { status?: string; kind?: string; page?: number; size?: number } = {}): Promise<PageResult<Announcement>> {
  return request<PageResult<Announcement>>({ url: '/announcements', method: 'GET', params })
}

export function publishAnnouncementApi(payload: {
  title: string
  content: string
  pinned: boolean
  kind?: string
}): Promise<Announcement> {
  return request<Announcement>({ url: '/announcements', method: 'POST', data: payload })
}

export function togglePinApi(id: string, pinned: boolean): Promise<boolean> {
  return request<boolean>({
    url: `/announcements/${encodeURIComponent(id)}/pin`,
    method: 'PATCH',
    data: { pinned },
  })
}

export function getMoments(params: { page?: number; size?: number } = {}): Promise<PageResult<Moment>> {
  return request<PageResult<Moment>>({ url: '/moments', method: 'GET', params })
}

export function moderateMomentApi(id: string, approved: boolean): Promise<boolean> {
  return request<boolean>({
    url: `/moments/${encodeURIComponent(id)}/moderate`,
    method: 'POST',
    data: { approved },
  })
}

/** 上传动态配图，返回可访问 URL；发布时随 images 一起提交 */
export function uploadMomentImage(file: File): Promise<{ url: string }> {
  const form = new FormData()
  form.append('file', file)
  return request<{ url: string }>({
    url: '/me/moments/images',
    method: 'POST',
    data: form,
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}

/** 发布动态：纯文本 / 纯图片 / 文本+图片 */
export function publishMomentApi(text: string, images: string[] = []): Promise<Moment> {
  return request<Moment>({ url: '/me/moments', method: 'POST', data: { text, images } })
}

export function likeMomentApi(id: string): Promise<number> {
  return request<{ likes: number }>({ url: `/me/moments/${encodeURIComponent(id)}/like`, method: 'POST' })
    .then((res) => res.likes)
}

export function commentMomentApi(id: string, text: string): Promise<boolean> {
  return request<boolean>({
    url: `/me/moments/${encodeURIComponent(id)}/comments`,
    method: 'POST',
    data: { text },
  })
}
