<script setup lang="ts">
/** 兑换物品（画板 20 派生）：商品 CRUD + 上下架 */
import { computed, reactive, ref } from 'vue'
import { Modal, Input, InputNumber, message } from 'ant-design-vue'
import type { RewardItem } from '@/types'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { padId } from '@/mock/utils'

const demo = useDemo()
const session = useSession()
const open = ref(false)
const editing = ref<RewardItem | null>(null)
const form = reactive({ name: '', desc: '', cost: 500, stock: 10, limit: 1 })

const columns: DataTableColumn[] = [
  { title: '商品', dataIndex: 'name', width: 200 },
  { title: '说明', dataIndex: 'desc' },
  { title: '积分', dataIndex: 'cost', width: 90 },
  { title: '库存', dataIndex: 'stock', width: 80 },
  { title: '限购', dataIndex: 'limit', width: 70 },
  { title: '状态', dataIndex: 'status', width: 90 },
  { title: '操作', dataIndex: 'actions', width: 150 },
]
const rows = computed<Record<string, unknown>[]>(() => demo.items.map((item) => ({ ...item })))

function ensurePermission(): boolean {
  if (!can('rewards', session)) { message.error('当前角色无权管理商品'); return false }
  return true
}

function openCreate(): void {
  editing.value = null
  Object.assign(form, { name: '', desc: '', cost: 500, stock: 10, limit: 1 })
  open.value = true
}

function openEdit(item: RewardItem): void {
  editing.value = item
  Object.assign(form, { name: item.name, desc: item.desc, cost: item.cost, stock: item.stock, limit: item.limit })
  open.value = true
}

function save(): void {
  if (!ensurePermission()) return
  if (!form.name.trim()) { message.warning('请填写商品名称'); return }
  if (editing.value) {
    Object.assign(editing.value, form)
    message.success('商品已更新')
  } else {
    demo.items.push({
      id: padId('I', demo.items.length + 1, 2),
      name: form.name.trim(),
      desc: form.desc,
      cost: form.cost,
      stock: form.stock,
      limit: form.limit,
      status: 'on',
      glyph: '新',
      g1: 'var(--brand-purple)',
      g2: 'var(--color-info)',
    })
    message.success('商品已上架')
  }
  open.value = false
}

function toggle(item: RewardItem): void {
  if (!ensurePermission()) return
  item.status = item.status === 'on' ? 'off' : 'on'
  message.success(item.status === 'on' ? '商品已上架' : '商品已下架')
}

function remove(item: RewardItem): void {
  if (!ensurePermission()) return
  const index = demo.items.findIndex((entry) => entry.id === item.id)
  if (index >= 0) demo.items.splice(index, 1)
  message.success('商品已删除')
}
</script>

<template>
  <main class="rewards">
    <PageHeader title="兑换物品" :subtitle="`在售 ${demo.items.filter((i) => i.status === 'on').length} 件 · 商品 CRUD`" eyebrow="REWARDS">
      <template #actions>
        <button type="button" class="rewards__primary" @click="openCreate">+ 新建商品</button>
      </template>
    </PageHeader>
    <section class="rewards__kpis">
      <KpiCard label="商品总数" :value="demo.items.length" tone="purple" />
      <KpiCard label="在售" :value="demo.items.filter((i) => i.status === 'on').length" tone="success" />
      <KpiCard label="总库存" :value="demo.items.reduce((sum, item) => sum + item.stock, 0)" tone="yellow" />
    </section>
    <section class="rewards__panel">
      <DataTable :columns="columns" :rows="rows" search-placeholder="搜索商品" :page-size="10">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'status'">
            <StatusTag :value="String(record.status)" :label="record.status === 'on' ? '上架' : '下架'" :tone="record.status === 'on' ? 'green' : 'gray'" />
          </template>
          <template v-else-if="column.dataIndex === 'actions'">
            <div class="rewards__actions">
              <button type="button" @click="openEdit(demo.items.find((item) => item.id === record.id)!)">编辑</button>
              <button type="button" @click="toggle(demo.items.find((item) => item.id === record.id)!)">{{ record.status === 'on' ? '下架' : '上架' }}</button>
              <button type="button" class="is-danger" @click="remove(demo.items.find((item) => item.id === record.id)!)">删除</button>
            </div>
          </template>
        </template>
      </DataTable>
    </section>

    <Modal :open="open" :title="editing ? '编辑商品' : '新建商品'" @ok="save" @cancel="open = false">
      <label class="rewards__field">名称<Input v-model:value="form.name" /></label>
      <label class="rewards__field">说明<Input v-model:value="form.desc" /></label>
      <div class="rewards__row">
        <label class="rewards__field">所需积分<InputNumber v-model:value="form.cost" :min="1" /></label>
        <label class="rewards__field">库存<InputNumber v-model:value="form.stock" :min="0" /></label>
        <label class="rewards__field">限购<InputNumber v-model:value="form.limit" :min="1" /></label>
      </div>
    </Modal>
  </main>
</template>

<style scoped lang="scss">
.rewards {
  &__primary { padding: 8px 16px; border-radius: $radius-md; background: $brand-purple; color: $text-inverse; font-size: 12px; }
  &__kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-4; margin-bottom: $sp-4; }
  &__panel { @include card; padding: $sp-5; }
  &__actions { display: flex; gap: $sp-2; button { padding: 3px 8px; border-radius: $radius-sm; background: rgba($brand-purple, .08); color: $brand-purple; font-size: 11px; &.is-danger { color: $color-danger; background: rgba($color-danger, .08); } } }
  &__field { display: block; margin-bottom: $sp-3; font-size: 12px; color: $text-secondary; :deep(.ant-input), :deep(.ant-input-number) { display: block; margin-top: $sp-2; width: 100%; } }
  &__row { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-3; }
}
</style>
