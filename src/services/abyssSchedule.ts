/** 深渊排班服务：队伍增删改、成员分配、队长设置（真实后端接口） */
import {
  addTeamApi, assignTeamMembersApi, deleteTeamApi, getMyTeamApi, getTeamsApi,
  setTeamCaptainApi, updateTeamApi, type TeamView,
} from '@/api/abyss'
import { message } from 'ant-design-vue'

export async function fetchTeams(): Promise<TeamView[]> {
  try {
    return await getTeamsApi()
  } catch {
    return []
  }
}

export async function fetchMyTeam(): Promise<TeamView | null> {
  try {
    return await getMyTeamApi()
  } catch {
    return null
  }
}

/** 新建队伍：返回新队伍 id，便于紧接着在同一弹窗内分配成员；失败返回 null */
export async function createTeam(name: string, note: string): Promise<string | null> {
  try {
    const created = await addTeamApi({ name, note })
    message.success('队伍已新增')
    return created?.id ?? null
  } catch (e) {
    message.error(e instanceof Error ? e.message : '新增失败')
    return null
  }
}

export async function renameTeam(teamId: string, name: string, note: string): Promise<boolean> {
  try {
    await updateTeamApi(teamId, { name, note })
    message.success('队伍已更新')
    return true
  } catch (e) {
    message.error(e instanceof Error ? e.message : '更新失败')
    return false
  }
}

export async function removeTeam(teamId: string): Promise<boolean> {
  try {
    const res = await deleteTeamApi(teamId)
    if (!res.ok) { message.error(res.message); return false }
    message.success('队伍已删除，成员队伍归属已清空')
    return true
  } catch {
    message.error('删除失败')
    return false
  }
}

export async function assignMembers(teamId: string, memberIds: string[]): Promise<boolean> {
  try {
    const res = await assignTeamMembersApi(teamId, memberIds)
    if (!res.ok) { message.error(res.message); return false }
    message.success(res.message)
    return true
  } catch {
    message.error('分配失败')
    return false
  }
}

/** 队长变动公告默认文案（前端预填，家族管理可在弹窗中修改） */
export function defaultCaptainNotice(teamName: string, newCaptainName: string): string {
  return `${teamName}队长本周暂时调整为“${newCaptainName}”，由“${newCaptainName}”建深渊队伍，望周知。`
}

export async function setCaptain(
  teamId: string,
  memberId: string,
  notice?: { title: string; content: string },
): Promise<boolean> {
  try {
    const res = await setTeamCaptainApi(teamId, {
      memberId,
      ...(notice ? { noticeTitle: notice.title, noticeContent: notice.content } : {}),
    })
    if (!res.ok) { message.error(res.message); return false }
    message.success(res.message)
    return true
  } catch {
    message.error('设置队长失败')
    return false
  }
}
