<script setup lang="ts">
/** 通用表格：列配置驱动，内置搜索与分页，基于 antd Table 封装 */
import { computed, ref, watch } from 'vue'
import { Table, Input } from 'ant-design-vue'

export interface DataTableColumn {
  title: string
  dataIndex: string
  width?: number
  align?: 'left' | 'center' | 'right'
}

interface Props {
  columns: DataTableColumn[]
  rows: Record<string, unknown>[]
  rowKey?: string
  searchable?: boolean
  searchPlaceholder?: string
  pageSize?: number
  emptyText?: string
  /** 需要定位高亮的行 ID（由审批消息跳转时传入） */
  focusId?: string
  /** 是否显示复选框列（受控勾选，表头提供全选） */
  selectable?: boolean
  selectedRowKeys?: (string | number)[]
}
const props = withDefaults(defineProps<Props>(), {
  rowKey: 'id',
  searchable: true,
  searchPlaceholder: '搜索…',
  pageSize: 10,
  emptyText: '暂无数据',
  selectable: false,
  selectedRowKeys: () => [],
})
const emit = defineEmits<{
  'update:selectedRowKeys': [keys: (string | number)[]]
  /** 当前搜索过滤后的全部行 key（分页之外），供父组件实现跨页全选 */
  'update:filteredRowKeys': [keys: (string | number)[]]
}>()

const rowSelection = computed(() => props.selectable ? {
  selectedRowKeys: props.selectedRowKeys,
  onChange: (keys: (string | number)[]) => emit('update:selectedRowKeys', keys),
  columnWidth: 48,
} : undefined)

const keyword = ref('')
const tableColumns = computed(() => props.columns.map((column) => ({
  title: column.title,
  dataIndex: column.dataIndex,
  key: column.dataIndex,
  width: column.width,
  align: column.align ?? 'left',
})))

const filteredRows = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  if (!query) return props.rows
  const keys = props.columns.map((column) => column.dataIndex)
  return props.rows.filter((row) => keys.some((key) => String(row[key] ?? '').toLowerCase().includes(query)))
})

/** 搜索结果变化时，把过滤后的全部行 key 抛给父组件（跨页范围） */
watch(filteredRows, (rows) => {
  emit('update:filteredRowKeys', rows.map((row) => row[props.rowKey] as string | number).filter((key) => key !== undefined && key !== null))
}, { immediate: true })

const pagination = computed(() => ({ pageSize: props.pageSize, showSizeChanger: false, hideOnSinglePage: false }))

/** 定位行排到首位并标记高亮，保证跳转后无需翻页即可看到 */
const orderedRows = computed(() => {
  if (!props.focusId) return filteredRows.value
  return [...filteredRows.value].sort((a, b) => Number(String(b[props.rowKey]) === props.focusId) - Number(String(a[props.rowKey]) === props.focusId))
})
function rowClassName(record: Record<string, unknown>): string {
  return props.focusId && String(record[props.rowKey]) === props.focusId ? 'data-table__focus-row' : ''
}

/** 未提供 #cell 插槽时的默认单元格渲染，避免自定义列导致空白 */
function displayValue(record: Record<string, unknown>, column: { dataIndex?: unknown }): string {
  const dataIndex = column.dataIndex
  const key = Array.isArray(dataIndex) ? dataIndex.join('.') : String(dataIndex ?? '')
  const value = record[key]
  return value === null || value === undefined ? '' : String(value)
}
</script>

<template>
  <section class="data-table">
    <div v-if="searchable" class="data-table__toolbar">
      <Input v-model:value="keyword" :placeholder="searchPlaceholder" allow-clear class="data-table__search" />
      <slot name="toolbar" />
    </div>
    <Table
      :columns="tableColumns"
      :data-source="orderedRows"
      :row-key="rowKey"
      :row-class-name="rowClassName"
      :pagination="pagination"
      :row-selection="rowSelection"
      :locale="{ emptyText }"
      size="middle"
    >
      <template v-if="$slots.headerCell" #headerCell="{ column }">
        <slot name="headerCell" :column="column" />
      </template>
      <template #bodyCell="{ column, record, text }">
        <slot name="cell" :column="column" :record="record" :text="text">
          <span class="data-table__default-cell">{{ displayValue(record, column) }}</span>
        </slot>
      </template>
    </Table>
  </section>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.data-table {
  &__toolbar {
    @include _mixins.flex-between;
    gap: _tokens.$sp-3;
    margin-bottom: _tokens.$sp-4;
  }
  &__search { max-width: 280px; }
}
:deep(.data-table__focus-row > td) {
  background: rgba(_tokens.$brand-purple, .08) !important;
}
</style>
