<!--
 * @Author: lixuming
 * @Date: 2026-11-24 15:23:04
 * @LastEditors: lixuming 1493311067@qq.com
 * @LastEditTime: 2026-12-02 14:28:34
 * @Description: 
 * @FilePath: \ninja3-family-manage\src\views\audit\index.vue
-->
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
}
</style>
