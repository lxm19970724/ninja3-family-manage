<script setup lang="ts">
/** 账号管理（画板 09 双 Tab）：管理员账号 + 成员 UID 账号 */
import { computed, ref } from 'vue'
import { Tabs, TabPane, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { can, ROLE_LABEL, useSession } from '@/stores/session'
import { hashUid } from '@/mock/utils'

const demo = useDemo()
const session = useSession()
const tab = ref('admin')

const adminAccounts = computed(() => {
  const seeds = [
    { account: demo.tenant.admin.account, name: demo.tenant.admin.name, role: 'admin' as const },
    { account: '715805542', name: '烟火', role: 'leader' as const },
    { account: '610466469', name: '麋鹿不迷路', role: 'elder' as const },
  ]
  return seeds.map((item) => ({
    id: item.account,
    account: item.account,
    name: item.name,
    role: ROLE_LABEL[item.role],
    status: hashUid(item.account) % 9 === 0 ? 'disabled' : 'active',
    createdAt: '2025-06-22 21:45',
    lastLogin: '2026-11-16 09:12',
  }))
})

const memberAccounts = computed<Record<string, unknown>[]>(() => demo.members.map((member) => ({
  id: member.id,
  account: member.account,
  name: member.name,
  role: ROLE_LABEL[member.role],
  status: member.accountStatus,
  team: member.team ?? '—',
  join: member.join,
})))

const adminColumns: DataTableColumn[] = [
  { title: '账号', dataIndex: 'account', width: 170 },
  { title: '姓名', dataIndex: 'name', width: 140 },
  { title: '角色', dataIndex: 'role', width: 110 },
  { title: '状态', dataIndex: 'status', width: 90 },
  { title: '创建时间', dataIndex: 'createdAt', width: 150 },
  { title: '最近登录', dataIndex: 'lastLogin', width: 150 },
  { title: '操作', dataIndex: 'actions', width: 90 },
]
const memberColumns: DataTableColumn[] = [
  { title: '成员', dataIndex: 'name', width: 170 },
  { title: 'UID（登录账号）', dataIndex: 'account', width: 150 },
  { title: '角色', dataIndex: 'role', width: 100 },
  { title: '队伍', dataIndex: 'team', width: 80 },
  { title: '状态', dataIndex: 'status', width: 90 },
  { title: '加入时间', dataIndex: 'join', width: 120 },
]

function toggleAdmin(account: string): void {
  if (!can('accounts', session)) { message.error('当前角色无权管理账号'); return }
  message.success(`账号 ${account} 状态已切换（演示态）`)
}
</script>

<template>
  <main class="accounts">
    <PageHeader title="账号管理" subtitle="管理员账号与成员 UID 账号统一视图" eyebrow="ACCOUNTS" />
    <section class="accounts__panel">
      <Tabs v-model:activeKey="tab">
        <TabPane key="admin" tab="管理员账号">
          <DataTable :columns="adminColumns" :rows="adminAccounts" :searchable="false" :page-size="10">
            <template #cell="{ column, record }">
              <template v-if="column.dataIndex === 'status'">
                <StatusTag :value="String(record.status)" :label="record.status === 'active' ? '启用' : '停用'" :tone="record.status === 'active' ? 'green' : 'gray'" />
              </template>
              <template v-else-if="column.dataIndex === 'actions'">
                <button type="button" class="accounts__action" @click="toggleAdmin(String(record.account))">切换状态</button>
              </template>
            </template>
          </DataTable>
          <p class="accounts__note">账号状态由 UID hash 派生；如需正式启停请在租户端「账号分发」操作。</p>
        </TabPane>
        <TabPane key="member" tab="成员 UID 账号">
          <DataTable :columns="memberColumns" :rows="memberAccounts" search-placeholder="搜索昵称 / UID" :page-size="10">
            <template #cell="{ column, record }">
              <template v-if="column.dataIndex === 'name'">
                <div class="accounts__name"><AvatarBubble :name="String(record.name)" :size="24" />{{ record.name }}</div>
              </template>
              <template v-else-if="column.dataIndex === 'status'">
                <StatusTag :value="String(record.status)" :label="record.status === 'active' ? '正常' : '停用'" :tone="record.status === 'active' ? 'green' : 'gray'" />
              </template>
            </template>
          </DataTable>
        </TabPane>
      </Tabs>
    </section>
  </main>
</template>

<style scoped lang="scss">
.accounts { &__panel { @include card; padding: $sp-5; } &__name { @include flex-center; justify-content: flex-start; gap: $sp-2; } &__note { margin-top: $sp-3; color: $text-muted; font-size: 11px; } &__action { padding: 3px 8px; border-radius: $radius-sm; background: rgba($brand-purple, .08); color: $brand-purple; font-size: 11px; } }
</style>
