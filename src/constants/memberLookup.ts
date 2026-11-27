/** 成员查询辅助：从当前后端加载的内存态中按 UID / ID 查找成员 */
import { useDemo } from '@/stores/demo'
import type { Member } from '@/types'

/** 按 UID（登录账号）查找成员 */
export function getMemberByUid(uid: string): Member | undefined {
  return useDemo().members.find((member) => member.account === uid)
}

/** 按成员 ID 查找 */
export function getMemberById(id: string): Member | undefined {
  return useDemo().members.find((member) => member.id === id)
}
