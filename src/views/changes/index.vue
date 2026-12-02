<script setup lang="ts">
/** 成员变动（画板 13）：全量记录 + 来源标签 + 类型筛选 */
import { computed, ref } from 'vue'
import { Select } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'

const demo = useDemo()
const session = useSession()
const typeFilter = ref('all')

const TYPE_LABEL: Record<string, string> = {
  init: '初始化', join: '加入', left: '退出', removed: '清退', role: '职位/称号', info: '资料', redeem: '兑换',
}
const SOURCE_LABEL: Record<string, string> = {
  'import-user': '成员表导入', 'import-abyss': '深渊战绩表导入', 'import-points': '积分导入',
  manual: '职位变动', transfer: '职位变动', system: '系统自动', member: '成员自助',
}
const typeOptions = [
  { value: 'all', label: '全部类型' },
  ...Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label })),
]

/** 导入类说明只展示来源表名，不再显示「导入新增成员并开通账号（密码为 UID）」等冗长文案 */
const IMPORT_DESC: Record<string, string> = {
  'import-user': '成员表', 'import-abyss': '深渊战绩表', 'import-points': '积分表',
}

/** 操作人兜底：后端已按账号查姓名；这里再按成员/当前会话补一次，避免旧记录显示账号 */
function displayOperator(account: string): string {
  if (!account) return account
  const member = demo.members.find((m) => m.account === account)
  if (member) return member.nameDisplay || member.name || account
  if (session.account === account && session.name) return session.name
  return account
}

/** 成员头像统一从成员档案取，保证个人中心改完后这里同步刷新 */
function avatarOf(memberId: string | null): string {
  return demo.members.find((m) => m.id === memberId)?.avatar ?? ''
}

const rows = computed<Record<string, unknown>[]>(() => demo.changes
  .filter((entry) => typeFilter.value === 'all' || entry.type === typeFilter.value)
  .map((entry) => ({
    ...entry,
    typeLabel: TYPE_LABEL[entry.type] ?? entry.type,
    sourceLabel: SOURCE_LABEL[entry.source] ?? entry.source,
    displayDesc: IMPORT_DESC[entry.source] ?? entry.desc,
    displayOperator: displayOperator(entry.operator),
    avatar: avatarOf(entry.memberId),
  })))

const columns: DataTableColumn[] = [
  { title: '时间', dataIndex: 'time', width: 150 },
  { title: '成员', dataIndex: 'name', width: 160 },
  { title: '类型', dataIndex: 'typeLabel', width: 110 },
  { title: '说明', dataIndex: 'displayDesc' },
  { title: '来源', dataIndex: 'sourceLabel', width: 120 },
  { title: '操作人', dataIndex: 'displayOperator', width: 120 },
]
</script>

<template>
  <main class="changes">
    <PageHeader title="成员变动" :subtitle="`${session.account || '演示身份'} 视角 · 全量记录 ${demo.changes.length} 条`" eyebrow="CHANGES">
      <template #actions>
        <Select v-model:value="typeFilter" :options="typeOptions" class="changes__select" />
      </template>
    </PageHeader>
    <section class="changes__panel">
      <DataTable :columns="columns" :rows="rows" search-placeholder="搜索成员 / 说明" :page-size="12">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <div class="changes__member">
              <AvatarBubble :name="String(record.name ?? '')" :avatar="String(record.avatar ?? '')" :size="24" />
              <span>{{ record.name }}</span>
            </div>
          </template>
          <template v-else-if="column.dataIndex === 'typeLabel'">
            <StatusTag :value="String(record.type)" :label="String(record.typeLabel)" :tone="record.type === 'join' ? 'green' : record.type === 'left' || record.type === 'removed' ? 'coral' : 'purple'" />
          </template>
          <template v-else-if="column.dataIndex === 'sourceLabel'">
            <span class="changes__source">{{ record.sourceLabel }}</span>
          </template>
        </template>
      </DataTable>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.changes { &__panel { @include _mixins.card; padding: _tokens.$sp-5; } &__select { width: 150px; } &__source { color: _tokens.$text-secondary; font-size: 11px; }
  &__member { display: flex; align-items: center; gap: #{_tokens.$sp-2}; }
}
</style>
