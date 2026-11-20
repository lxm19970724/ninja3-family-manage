<script setup lang="ts">
/** 成员管理（画板 03）：搜索筛选排序 + 任命/称号 + 导入差异确认 + 100 人上限 */
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Select, Modal, message } from 'ant-design-vue'
import type { FamilyRole } from '@/types'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import AppointModal from '@/components/modal/AppointModal.vue'
import { useDemo } from '@/stores/demo'
import { appointableRoles, ROLE_LABEL, useSession } from '@/stores/session'
import { MEMBER_LIMIT } from '@/mock/members'
import { appointMember, grantTitle, importMembersDiff } from '@/services/members'

const demo = useDemo()
const session = useSession()
const route = useRoute()

const keyword = ref(String(route.query.q ?? ''))
watch(() => route.query.q, (value) => { keyword.value = String(value ?? '') })
const roleFilter = ref('all')
const statusFilter = ref('all')
const sortDesc = ref(false)

const appointed = ref<string | null>(null)
const titleTarget = ref<string | null>(null)
const titleValue = ref('豪杰')
const importOpen = ref(false)

const titles = computed(() => demo.tenant.titles.map((item) => ({ value: item.name, label: item.name })))
const roleOptions = [
  { value: 'all', label: '全部职位' },
  ...(['leader', 'vice', 'elder', 'member'] as FamilyRole[]).map((role) => ({ value: role, label: ROLE_LABEL[role] })),
]
const statusOptions = [
  { value: 'all', label: '全部状态' },
  { value: 'active', label: '在家族' },
  { value: 'left', label: '已退出' },
  { value: 'removed', label: '已清退' },
]

const STATUS_LABEL: Record<string, string> = { active: '在家族', left: '已退出', removed: '已清退' }

const columns: DataTableColumn[] = [
  { title: '成员', dataIndex: 'name', width: 190 },
  { title: 'UID', dataIndex: 'account', width: 130 },
  { title: '加入时间', dataIndex: 'join', width: 120 },
  { title: '职位 / 称号', dataIndex: 'role', width: 160 },
  { title: '职业 / 等级', dataIndex: 'job', width: 110 },
  { title: '积分', dataIndex: 'points', width: 90 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '操作', dataIndex: 'actions', width: 170 },
]

const rows = computed<Record<string, unknown>[]>(() => {
  const list = demo.members.filter((member) => {
    if (roleFilter.value !== 'all' && member.role !== roleFilter.value) return false
    if (statusFilter.value !== 'all' && member.status !== statusFilter.value) return false
    const query = keyword.value.trim().toLowerCase()
    return !query || [member.name, member.account, member.title, member.team ?? ''].some((value) => value.toLowerCase().includes(query))
  })
  const sorted = [...list]
  if (sortDesc.value) sorted.sort((a, b) => b.points - a.points)
  return sorted.map((member) => ({
    id: member.id,
    name: member.name,
    account: member.account,
    join: member.join,
    role: member.role,
    roleLabel: ROLE_LABEL[member.role],
    title: member.title,
    job: member.job ?? '—',
    level: member.level ?? '—',
    points: member.points,
    status: member.status,
    sourceRole: member.source?.role === 'synthetic' ? '职位：前端演示合成' : '',
    actions: 'actions',
  }))
})

function memberById(id: unknown): typeof demo.members[number] | null {
  return demo.members.find((member) => member.id === id) ?? null
}

function candidateRoles(): FamilyRole[] {
  return appointableRoles(session.role) as FamilyRole[]
}

function onAppoint(role: FamilyRole): void {
  const member = memberById(appointed.value)
  appointed.value = null
  if (!member) return
  const result = appointMember(member.id, role, session.account || '演示管理员')
  message[result.ok ? 'success' : 'error'](result.message)
}

function onGrantTitle(): void {
  const member = memberById(titleTarget.value)
  titleTarget.value = null
  if (!member) return
  const result = grantTitle(member.id, titleValue.value, session.account || '演示管理员')
  message[result.ok ? 'success' : 'error'](result.message)
}

function onImport(): void {
  const result = importMembersDiff(['新成员·星野', '新成员·流光'], [])
  message[result.ok ? 'success' : 'error'](result.message)
  importOpen.value = false
}
</script>

<template>
  <main class="members">
    <PageHeader title="成员管理" :subtitle="`当前 ${demo.members.length} / ${MEMBER_LIMIT} 人 · 职位与积分为前端演示合成`" eyebrow="MEMBERS">
      <template #actions>
        <button type="button" class="members__btn" @click="importOpen = true">导入成员表</button>
      </template>
    </PageHeader>

    <section class="members__panel">
      <div class="members__toolbar">
        <input v-model="keyword" class="members__search" placeholder="搜索昵称 / UID / 称号" />
        <Select v-model:value="roleFilter" :options="roleOptions" class="members__select" />
        <Select v-model:value="statusFilter" :options="statusOptions" class="members__select" />
        <button type="button" class="members__sort" @click="sortDesc = !sortDesc">积分{{ sortDesc ? '↓' : '↑' }}</button>
        <span class="members__count">共 {{ rows.length }} 人</span>
      </div>

      <DataTable :columns="columns" :rows="rows" :searchable="false" :page-size="10">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <div class="members__name">
              <AvatarBubble :name="String(record.name)" :size="28" />
              <span>{{ record.name }}</span>
            </div>
          </template>
          <template v-else-if="column.dataIndex === 'role'">
            <strong>{{ record.roleLabel }}</strong>
            <p class="members__title">{{ record.title }}</p>
            <p v-if="record.sourceRole" class="members__source">{{ record.sourceRole }}</p>
          </template>
          <template v-else-if="column.dataIndex === 'points'">
            <span class="font-number">{{ record.points }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'status'">
            <StatusTag :value="String(record.status)" :label="STATUS_LABEL[String(record.status)] ?? String(record.status)" />
          </template>
          <template v-else-if="column.dataIndex === 'actions'">
            <div class="members__actions">
              <button type="button" :disabled="candidateRoles().length === 0" @click="appointed = String(record.id)">任命</button>
              <button type="button" @click="titleTarget = String(record.id)">称号</button>
            </div>
          </template>
        </template>
      </DataTable>
    </section>

    <AppointModal
      :open="appointed !== null"
      :member="memberById(appointed)"
      :roles="candidateRoles()"
      @confirm="onAppoint"
      @cancel="appointed = null"
    />

    <Modal :open="titleTarget !== null" title="授予家族称号" @ok="onGrantTitle" @cancel="titleTarget = null">
      <Select v-model:value="titleValue" :options="titles" class="members__title-select" />
    </Modal>

    <ConfirmModal
      :open="importOpen"
      title="成员表导入差异确认"
      content="检测到：新增 2 人 / 退出 0 人 → 变更后 102 人；超过 100 人上限时系统将自动拦截。"
      confirm-text="确认导入"
      @confirm="onImport"
      @cancel="importOpen = false"
    />
  </main>
</template>

<style scoped lang="scss">
.members {
  &__btn, &__sort { padding: 8px 14px; border-radius: $radius-md; background: $brand-purple; color: $text-inverse; font-size: 12px; }
  &__sort { background: $card-white; color: $brand-purple; border: 1px solid $border-color; }
  &__panel { @include card; padding: $sp-5; }
  &__toolbar { @include flex-between; gap: $sp-3; margin-bottom: $sp-4; flex-wrap: wrap; }
  &__search { width: 240px; padding: 7px 10px; border: 1px solid $border-color; border-radius: $radius-md; font-size: 12px; }
  &__select { width: 130px; }
  &__count { color: $text-muted; font-size: 12px; }
  &__name { @include flex-center; justify-content: flex-start; gap: $sp-2; }
  &__title { color: $brand-purple; font-size: 11px; }
  &__source { color: $text-muted; font-size: 10px; }
  &__actions { display: flex; gap: $sp-2; button { padding: 3px 9px; border-radius: $radius-sm; background: rgba($brand-purple, .08); color: $brand-purple; font-size: 11px; &:disabled { opacity: .4; cursor: not-allowed; } } }
  &__title-select { width: 100%; }
}
</style>
