/** 文件上传接口：家族头像 */
import { request } from './http'

/** 上传家族头像，返回可访问 URL（后端持久化到家族资料） */
export function uploadAvatar(file: File): Promise<{ url: string }> {
  const form = new FormData()
  form.append('file', file)
  // 让浏览器自动设置带 boundary 的 multipart/form-data，不能沿用默认 application/json
  return request<{ url: string }>({
    url: '/upload/avatar',
    method: 'POST',
    data: form,
    headers: { 'Content-Type': 'multipart/form-data' },
  })
}
