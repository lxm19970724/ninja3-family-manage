<script setup lang="ts">
/** 兑换物品（画板 20 派生）：商品 CRUD + 上下架 */
import { computed, reactive, ref } from 'vue'
import { Modal, Input, InputNumber, message } from 'ant-design-vue'
import type { RewardItem } from '@/types'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { saveItem, toggleItem, removeItem } from '@/services/redemptions'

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

async function save(): Promise<void> {
  if (!ensurePermission()) return
  if (!form.name.trim()) { message.warning('请填写商品名称'); return }
  const result = await saveItem({
    id: editing.value?.id,
    name: form.name.trim(),
    desc: form.desc,
    cost: form.cost,
    stock: form.stock,
    limit: form.limit,
  })
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) open.value = false
}

async function toggle(item: RewardItem): Promise<void> {
  if (!ensurePermission()) return
  const next = item.status === 'on' ? 'off' : 'on'
  const result = await toggleItem(item.id, next)
  message[result.ok ? 'success' : 'error'](result.message)
}

async function remove(item: RewardItem): Promise<void> {
  if (!ensurePermission()) return
  const result = await removeItem(item.id)
  message[result.ok ? 'success' : 'error'](result.message)
}
</script>

<template>
  <main class="rewards">
    <PageHeader title="兑换物品" :subtitle="`在售 ${demo.items.filter((i) => i.status === 'on').length} 件 · 商品 CRUD`" eyebrow="REWARDS">
      <template #actions>
        <button type="button" class="rewards__primary" @click="openCreate">+ 新建商品</button>
      </template>
    </PageHeader>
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

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.rewards {
  &__primary { padding: 8px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; }
  &__actions { display: flex; gap: _tokens.$sp-2; button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }
  &__field { display: block; margin-bottom: _tokens.$sp-3; font-size: 12px; color: _tokens.$text-secondary; :deep(.ant-input), :deep(.ant-input-number) { display: block; margin-top: _tokens.$sp-2; width: 100%; } }
  &__row { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-3; }
}
</style>
