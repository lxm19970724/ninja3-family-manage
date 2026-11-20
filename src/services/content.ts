/** 内容服务：公告发布 / 置顶 / 动态审核 / 重大变更自动公告 */
import type { Announcement } from '@/types'
import { padId } from '@/mock/utils'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'

function now(): string {
  return new Date().toISOString().slice(0, 16).replace('T', ' ')
}

/** 发布公告（管理端） */
export function publishAnnouncement(title: string, content: string, pinned: boolean): boolean {
  if (!can('content', useSession())) return false
  const demo = useDemo()
  const item: Announcement = {
    id: padId('A', demo.announcements.length + 1, 2),
    kind: '公告',
    title,
    content,
    image: null,
    pinned,
    status: 'published',
    publishedAt: now(),
    publisher: '烟火',
  }
  demo.announcements.unshift(item)
  return true
}

/** 重大变更自动公告：任命 / 结算等操作调用，标注 auto */
export function autoAnnounce(title: string, content: string): void {
  const demo = useDemo()
  demo.announcements.unshift({
    id: padId('A', demo.announcements.length + 1, 2),
    kind: '通知',
    title,
    content,
    image: null,
    pinned: false,
    status: 'published',
    publishedAt: now(),
    publisher: '系统',
    auto: true,
    tag: '重大变更',
  })
}

export function togglePinned(id: string): boolean {
  if (!can('content', useSession())) return false
  const item = useDemo().announcements.find((entry) => entry.id === id)
  if (!item) return false
  item.pinned = !item.pinned
  return true
}

/** 动态审核：仅改变展示状态（本演示用 likes 归档表达） */
export function reviewMoment(id: string, approved: boolean): boolean {
  if (!can('content', useSession())) return false
  const moment = useDemo().moments.find((entry) => entry.id === id)
  if (!moment) return false
  if (approved) moment.likes += 1
  else moment.content = `[已隐藏] ${moment.content}`
  return true
}

/** ===== 成员空间轻交互（T04，写 useDemo() 统一内存态） ===== */

/** 成员点赞动态（my-moments）；二次校验用 can() */
export function likeMoment(id: string): boolean {
  if (!can('my-moments', useSession())) return false
  const moment = useDemo().moments.find((entry) => entry.id === id)
  if (!moment) return false
  moment.likes += 1
  return true
}

/** 成员评论动态（my-moments） */
export function commentMoment(id: string, name: string, text: string): boolean {
  if (!can('my-moments', useSession())) return false
  const trimmed = text.trim()
  if (!trimmed) return false
  const moment = useDemo().moments.find((entry) => entry.id === id)
  if (!moment) return false
  moment.comments.push({ name: name || '成员', text: trimmed })
  return true
}

/** 成员发布动态（my-moments），发布人即当前成员 ID */
export function publishMoment(memberId: string, text: string): boolean {
  if (!can('my-moments', useSession())) return false
  const trimmed = text.trim()
  if (!trimmed) return false
  const demo = useDemo()
  demo.moments.unshift({
    id: padId('P', demo.moments.length + 1, 4),
    memberId,
    content: trimmed,
    images: [],
    time: now(),
    likes: 0,
    comments: [],
  })
  return true
}
