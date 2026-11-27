/** 家族管理专用 API：成员表建档、查看候选成员并设置家族身份 */
import { request } from './http'

export interface LeaderCandidate {
  id: string
  name: string
  uid: string
  identity: string
}

export interface BizResult {
  ok: boolean
  message: string
}

export function listLeaderCandidates(q = ''): Promise<LeaderCandidate[]> {
  return request<LeaderCandidate[]>({
    url: '/leader-appoint/candidates',
    method: 'GET',
    params: { q },
  })
}

/** 设置家族身份：族长 / 副族长 / 长老 / 荣誉身份 / 成员 */
export function appointFamilyMember(memberId: string, identity: string): Promise<BizResult> {
  return request<BizResult>({
    url: `/leader-appoint/${encodeURIComponent(memberId)}`,
    method: 'POST',
    data: { role: identity, operator: '' },
  })
}

/** 家族管理：上传成员表后的差异导入（后端按 leader-appoint 页鉴权） */
export function importFamilyMembers(
  addNames: unknown[],
  removeIds: string[],
  allUids: string[],
  fileName?: string,
): Promise<BizResult> {
  return request<BizResult>({
    url: '/leader-appoint/import-diff',
    method: 'POST',
    data: { addNames, removeIds, allUids, operator: '', fileName },
  })
}
