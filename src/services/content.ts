/** 内容服务：公告发布/置顶、动态审核/点赞/评论/发布（真实后端接口） */
import type { Announcement } from '@/types'
import * as contentApi from '@/api/content'
import { refreshDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

export interface Result { ok: boolean; message: string }

function now(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ')
}

/** 发布公告（管理端） */
export async function publishAnnouncement(title: string, content: string, pinned: boolean): Promise<boolean> {
  if (!can('content', useSession())) return false
  try {
    await contentApi.publishAnnouncementApi({ title, content, pinned, kind: '公告' })
    await refreshDemo()
    return true
  } catch {
    return false
  }
}

export async function togglePinned(id: string, pinned: boolean): Promise<boolean> {
  if (!can('content', useSession())) return false
  try {
    await contentApi.togglePinApi(id, pinned)
    await refreshDemo()
    return true
  } catch {
    return false
  }
}

/**
 * 动态管理（按后端 moderate 语义）：
 * - approved=false：隐藏正文并清空配图，成员端只留占位提示；
 * - approved=true：给动态点赞，不是「恢复审核」，不要用于管理端通过操作。
 */
export async function reviewMoment(id: string, approved: boolean): Promise<boolean> {
  if (!can('content', useSession())) return false
  try {
    await contentApi.moderateMomentApi(id, approved)
    await refreshDemo()
    return true
  } catch {
    return false
  }
}

/** 成员点赞动态 */
export async function likeMoment(id: string): Promise<boolean> {
  if (!can('my-moments', useSession())) return false
  try {
    await contentApi.likeMomentApi(id)
    await refreshDemo()
    return true
  } catch {
    return false
  }
}

/** 成员评论动态（后端从登录态取昵称，无需前端传） */
export async function commentMoment(id: string, text: string): Promise<boolean> {
  if (!can('my-moments', useSession())) return false
  const trimmed = text.trim()
  if (!trimmed) return false
  try {
    await contentApi.commentMomentApi(id, trimmed)
    await refreshDemo()
    return true
  } catch {
    return false
  }
}

/** 成员发布动态：支持纯文本、纯图片、文本+图片（后端从登录态取成员身份，无需前端传） */
export async function publishMoment(text: string, images: string[] = []): Promise<boolean> {
  if (!can('my-moments', useSession())) return false
  const trimmed = text.trim()
  if (!trimmed && images.length === 0) return false
  try {
    await contentApi.publishMomentApi(trimmed, images)
    await refreshDemo()
    return true
  } catch {
    return false
  }
}

/** 保留类型占位，兼容个别页面引用 */
export type { Announcement }
export { now as serviceNow }
