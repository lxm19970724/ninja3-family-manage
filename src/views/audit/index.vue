<script setup lang="ts">
/** 权限与审计（画板 11）：权限矩阵 + 操作日志 */
import { computed, ref } from 'vue'
import { Select } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { ACCESS, ALL_ROLES, ROLE_LABEL } from '@/stores/session'
import { useDemo } from '@/stores/demo'

const demo = useDemo()
const roleFilter = ref('all')
const roleOptions = [{ value: 'all', label: '全部角色' }, ...ALL_ROLES.filter((role) => role !== 'dev').map((role) => ({ value: role, label: ROLE_LABEL[role] }))]

const matrix = computed(() => ALL_ROLES.filter((role) => role !== 'dev').map((role) => ({
  id: role,
  role: ROLE_LABEL[role],
  count: ACCESS[role].length,
  pages: ACCESS[role].join(' · '),
})))

const logs = computed<Record<string, unknown>[]>(() => demo.audit
  .filter((entry) => roleFilter.value === 'all' || entry.role === roleFilter.value)
  .map((entry) => ({ ...entry, roleLabel: ROLE_LABEL[entry.role as keyof typeof ROLE_LABEL] ?? entry.role })))

const columns: DataTableColumn[] = [
  { title: '时间', dataIndex: 'time', width: 150 },
  { title: '操作人', dataIndex: 'who', width: 140 },
  { title: '角色', dataIndex: 'roleLabel', width: 110 },
  { title: '动作', dataIndex: 'action', width: 130 },
  { title: '目标', dataIndex: 'target', width: 140 },
  { title: 'IP', dataIndex: 'ip', width: 130 },
]
</script>

<template>
  <main class="audit">
    <PageHeader title="权限与审计" subtitle="ACCESS 表单一事实源 · 成员变动由成员管理写入" eyebrow="AUDIT">
      <template #actions>
        <Select v-model:value="roleFilter" :options="roleOptions" class="audit__select" />
      </template>
    </PageHeader>

    <section class="audit__kpis">
      <KpiCard label="角色数量" :value="ALL_ROLES.length - 1" tone="purple" />
      <KpiCard label="操作日志" :value="demo.audit.length" tone="coral" />
      <KpiCard label="权限页面总数" :value="ACCESS.leader.length" tone="yellow" />
    </section>

    <section class="audit__panel">
      <h2>角色—菜单权限矩阵</h2>
      <div class="audit__matrix">
        <div v-for="row in matrix" :key="row.id" class="audit__matrix-row">
          <StatusTag :value="row.id" :label="row.role" :tone="row.id === 'leader' ? 'purple' : row.id === 'admin' ? 'blue' : 'gray'" />
          <span class="font-number">{{ row.count }} 页</span>
          <p>{{ row.pages }}</p>
        </div>
      </div>
    </section>

    <section class="audit__panel">
      <h2>操作日志</h2>
      <DataTable :columns="columns" :rows="logs" search-placeholder="搜索操作人 / 动作" :page-size="10">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'action'">
            <StatusTag :value="String(record.action)" tone="purple" />
          </template>
        </template>
      </DataTable>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.audit {
  &__select { width: 140px; }
  &__kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-4; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; margin-bottom: _tokens.$sp-4; h2 { font-family: _tokens.$font-title; font-size: 16px; margin-bottom: _tokens.$sp-4; } }
  &__matrix { display: grid; gap: _tokens.$sp-2; }
  &__matrix-row { display: grid; grid-template-columns: 110px 70px 1fr; align-items: center; gap: _tokens.$sp-3; padding: _tokens.$sp-2 0; border-bottom: 1px solid _tokens.$border-color; p { color: _tokens.$text-muted; font-size: 10px; @include _mixins.ellipsis; } }
}
</style>
