<script setup lang="ts">
/** 家族设置：家族资料（头像/编号/名称/族长）、称号管理 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { Input, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { can, ROLE_LABEL, useSession } from '@/stores/session'
import { saveProfile as saveProfileApi, addTitle as addTitleApi, deleteTitle as deleteTitleApi } from '@/services/tenant'
import { getTenant } from '@/api/tenant'
import { uploadAvatar } from '@/api/upload'

const demo = useDemo()
const session = useSession()
const newTitle = ref('')
const profileLoading = ref(false)
const form = reactive({ name: demo.tenant.name, leader: demo.tenant.leader, avatar: demo.tenant.avatar, short: demo.tenant.short })

type LeaderCandidate = { role?: string; nameDisplay?: string; name?: string }

/** 族长不能显示家族名：优先取成员档案里的真实 leader，历史脏数据用当前登录族长兜底 */
function resolveLeader(leader: string | undefined, familyName: string, candidates: LeaderCandidate[]): string {
  const actual = candidates.find((member) => member.role === 'leader')
  if (actual) return actual.nameDisplay || actual.name || ''
  if (leader && leader !== familyName) return leader
  return session.role === 'leader' ? (session.name || session.identity || '') : ''
}

/** 家族编号不能被家族名占用：历史脏数据回退到租户编号 */
function resolveShortName(shortName: string | undefined, familyName: string, tenantId: string): string {
  if (!shortName || shortName === familyName) return tenantId
  return shortName
}

/** 当前登录账号关联的家族资料：后端 /tenant 按 token 中的 tenantId 返回，避免展示其他租户或空表单 */
function syncFromTenant(tenant: { id?: string; name?: string; shortName?: string; leader?: string; avatar?: string }): void {
  if (!tenant.id) return
  const familyName = tenant.name || session.familyName || ''
  form.name = familyName
  form.short = resolveShortName(tenant.shortName, familyName, tenant.id)
  form.leader = resolveLeader(tenant.leader, familyName, demo.tenant.members)
  form.avatar = tenant.avatar || ''
}

/** 异步加载完成后，demo.tenant 会被整体替换；持续回填，避免表单停留在首次渲染的空值 */
watch(
  () => ({
    id: demo.tenant.id,
    name: demo.tenant.name,
    short: demo.tenant.short,
    leader: demo.tenant.leader,
    avatar: demo.tenant.avatar,
    memberCount: demo.tenant.members.length,
    accountName: session.name,
    role: session.role,
  }),
  (source) => {
    if (!source.id) return
    const familyName = source.name || session.familyName || ''
    form.name = familyName
    form.short = resolveShortName(source.short, familyName, source.id)
    form.leader = resolveLeader(source.leader, familyName, demo.tenant.members)
    form.avatar = source.avatar || ''
  },
  { immediate: true },
)

onMounted(async () => {
  profileLoading.value = true
  try {
    syncFromTenant(await getTenant())
  } catch {
    // 全局 restoreSession 仍会填充 demo.tenant；这里不打断页面
  } finally {
    profileLoading.value = false
  }
})
const avatarInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const dragOver = ref(false)
/** 头像支持三种：http(s)/本地文件 URL、data:image base64、分发平台预设 ID（映射到本地 /avatars/） */
const PRESET_AVATARS = [
  'champion', 'runner-up', 'third', 'top8', 'top16', 'top32', 'league',
  'wheel-champion', 'wheel-runner-up', 'wheel-third',
]
const avatarUrl = computed(() => {
  const value = form.avatar?.trim?.() ?? ''
  if (!value) return ''
  if (/^https?:\/\//i.test(value) || value.startsWith('/api/files/') || value.startsWith('data:image/')) return value
  if (PRESET_AVATARS.includes(value)) return `/avatars/${value}.jpg`
  return ''
})
const avatarInitial = computed(() => (form.name?.trim?.().charAt(0) || '家').toUpperCase())

const canEdit = computed(() => can('settings', session))
const accountDisplay = computed(() => session.name || session.account || '—')
const accountRole = computed(() => ROLE_LABEL[session.role] || session.identity || session.role)

/** 选择/拖拽图片后直接上传，成功后回填 URL 并同步到家族资料 */
async function pickAvatar(file?: File): Promise<void> {
  if (!file || !canEdit.value) return
  if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) { message.error('仅支持 jpg/png/gif/webp 图片'); return }
  if (file.size > 2 * 1024 * 1024) { message.error('图片不能超过 2MB'); return }
  uploading.value = true
  try {
    const { url } = await uploadAvatar(file)
    form.avatar = url
    demo.tenant.avatar = url
    message.success('家族头像已上传')
  } catch (e) {
    message.error((e as Error).message || '上传失败')
  } finally {
    uploading.value = false
    if (avatarInput.value) avatarInput.value.value = ''
  }
}

function onAvatarInput(e: Event): void {
  void pickAvatar((e.target as HTMLInputElement).files?.[0])
}

function onAvatarDrop(e: DragEvent): void {
  e.preventDefault()
  dragOver.value = false
  void pickAvatar(e.dataTransfer?.files?.[0])
}

async function saveProfile(): Promise<void> {
  if (!canEdit.value) { message.error('当前角色无权修改家族设置'); return }
  const result = await saveProfileApi(form.name, form.leader, form.avatar, form.short)
  message[result.ok ? 'success' : 'error'](result.message)
}

async function addTitle(): Promise<void> {
  if (!canEdit.value || !newTitle.value.trim()) return
  const result = await addTitleApi(newTitle.value.trim(), 'var(--brand-purple)', '自定义称号')
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) newTitle.value = ''
}

async function removeTitle(id: string): Promise<void> {
  if (!canEdit.value) return
  const index = demo.tenant.titles.findIndex((title) => title.id === id)
  if (index >= 0) {
    const result = await deleteTitleApi(id)
    message[result.ok ? 'success' : 'error'](result.message)
  }
}
</script>

<template>
  <main class="settings">
    <PageHeader title="家族设置" eyebrow="SETTINGS" />
    <section class="settings__grid">
      <form class="settings__panel" @submit.prevent="saveProfile">
        <h2>家族资料</h2>
        <!-- <div class="settings__context">
          <span :title="`账号 ${session.account || '—'}`">当前账号：<b>{{ accountDisplay }}</b>（{{ accountRole }}）</span>
          <span>关联家族：<b>{{ session.familyName || demo.tenant.name || '—' }}</b></span>
          <span v-if="profileLoading" class="settings__context-loading">加载中…</span>
        </div> -->
        <div class="settings__avatar-field">
          <span class="settings__avatar-label">家族头像</span>
          <div class="settings__avatar-row">
            <div
              class="settings__avatar-drop"
              :class="{ 'is-over': dragOver, 'is-disabled': !canEdit || uploading }"
              :title="canEdit ? '点击或拖拽图片上传（jpg/png/gif/webp，≤2MB）' : '当前角色无权修改家族设置'"
              @click="canEdit && !uploading && avatarInput?.click()"
              @dragover.prevent="dragOver = canEdit && !uploading"
              @dragleave.prevent="dragOver = false"
              @drop="onAvatarDrop"
            >
              <img v-if="avatarUrl" :src="avatarUrl" alt="家族头像" class="settings__avatar-preview" />
              <span v-else class="settings__avatar-fallback">{{ avatarInitial }}</span>
              <span class="settings__avatar-camera">{{ uploading ? '…' : '+' }}</span>
            </div>
            <span class="settings__avatar-tip">{{ uploading ? '上传中…' : (canEdit ? '点击头像或拖拽图片上传' : '仅家族管理员可上传') }}</span>
            <input ref="avatarInput" type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="settings__avatar-file" @change="onAvatarInput" />
          </div>
        </div>
        <label>家族编号<Input v-model:value="form.short" placeholder="请输入家族编号" /></label>
        <label>家族名称<Input v-model:value="form.name" placeholder="请输入家族名称" /></label>
        <label>族长<Input v-model:value="form.leader" placeholder="未设置族长" /></label>
        <button type="submit" class="settings__primary">保存资料</button>
      </form>

      <aside class="settings__panel">
        <h2>称号管理</h2>
        <div class="settings__titles">
          <div v-for="title in demo.tenant.titles" :key="title.id" class="settings__title">
            <StatusTag :value="title.name" :label="title.name" tone="purple" />
            <span>{{ title.desc }}</span>
            <button type="button" @click="removeTitle(title.id)">删除</button>
          </div>
        </div>
        <div class="settings__add">
          <input v-model="newTitle" placeholder="新称号名称" />
          <button type="button" @click="addTitle">添加</button>
        </div>
      </aside>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.settings {
  &__grid { display: grid; grid-template-columns: 1.1fr 1fr; gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-4; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-6; h2 { font-family: _tokens.$font-title; font-size: 16px; margin-bottom: _tokens.$sp-4; } label { display: block; margin-bottom: _tokens.$sp-4; font-size: 12px; color: _tokens.$text-secondary; :deep(.ant-input) { display: block; margin-top: _tokens.$sp-2; } } }
  &__primary { padding: 9px 20px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 13px; }
  &__titles { display: grid; gap: _tokens.$sp-2; }
  &__title { @include _mixins.flex-between; gap: _tokens.$sp-2; padding: _tokens.$sp-2 0; border-bottom: 1px solid _tokens.$border-color; span { flex: 1; color: _tokens.$text-muted; font-size: 11px; } button { color: _tokens.$color-danger; font-size: 11px; } }
  &__add { display: flex; gap: _tokens.$sp-2; margin-top: _tokens.$sp-4; input { flex: 1; padding: 7px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 12px; } button { padding: 7px 14px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; } }
  &__context { @include _mixins.flex-between; justify-content: flex-start; flex-wrap: wrap; gap: _tokens.$sp-2 _tokens.$sp-4; margin-bottom: _tokens.$sp-4; padding: _tokens.$sp-2 _tokens.$sp-3; border-radius: _tokens.$radius-md; background: _tokens.$bg-page; font-size: 12px; color: _tokens.$text-secondary;
    b { color: _tokens.$text-primary; font-weight: 600; margin-left: _tokens.$sp-1; }
  }
  &__context-loading { color: _tokens.$brand-purple; }
  &__avatar-field { margin-bottom: _tokens.$sp-4; }
  &__avatar-label { display: block; margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; }
  &__avatar-row { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-3; }
  &__avatar-drop { @include _mixins.flex-center; position: relative; width: 64px; height: 64px; border-radius: 50%; flex-shrink: 0; cursor: pointer; border: 2px dashed _tokens.$border-color; transition: border-color .2s, transform .2s;
    &:hover, &.is-over { border-color: _tokens.$brand-purple; transform: scale(1.04); }
    &.is-disabled { cursor: not-allowed; opacity: .6; }
  }
  &__avatar-preview, &__avatar-fallback { @include _mixins.flex-center; width: 100%; height: 100%; border-radius: 50%; font-size: 24px; font-weight: 600; color: _tokens.$text-inverse; background: linear-gradient(135deg, _tokens.$brand-purple, _tokens.$color-info); }
  &__avatar-preview { object-fit: cover; }
  &__avatar-camera { @include _mixins.flex-center; position: absolute; right: -2px; bottom: -2px; width: 22px; height: 22px; border-radius: 50%; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 14px; font-weight: 700; border: 2px solid _tokens.$card-white; }
  &__avatar-tip { font-size: 11px; color: _tokens.$text-muted; }
  &__avatar-file { display: none; }
}
</style>
