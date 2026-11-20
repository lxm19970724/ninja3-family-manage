<script setup lang="ts">
/** 积分管理（画板 06）：总发放/冻结、流水与批量调整 */
import { computed, ref } from 'vue'
import { Select, InputNumber, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { adjustPoints } from '@/services/points'
import { padId } from '@/mock/utils'

const demo = useDemo()
const session = useSession()
const selected = ref<string[]>([])
const amount = ref(50)
const reason = ref('管理员批量调整')

const totalGranted = computed(() => demo.ledger.filter((item) => item.amount > 0).reduce((sum, item) => sum + item.amount, 0))
const totalFrozen = computed(() => demo.members.reduce((sum, member) => sum + member.frozen, 0))
const memberOptions = computed(() => demo.members.map((member) => ({ value: member.id, label: `${member.name}（${member.account}）` })))

const columns: DataTableColumn[] = [
  { title: '流水号', dataIndex: 'id', width: 90 },
  { title: '成员', dataIndex: 'memberName', width: 150 },
  { title: '时间', dataIndex: 'time', width: 150 },
  { title: '变动', dataIndex: 'amount', width: 90 },
  { title: '类型', dataIndex: 'type', width: 90 },
  { title: '原因', dataIndex: 'reason' },
  { title: '操作人', dataIndex: 'operator', width: 110 },
]
const rows = computed<Record<string, unknown>[]>(() => [...demo.ledger]
  .sort((a, b) => b.time.localeCompare(a.time))
  .slice(0, 40)
  .map((entry) => ({
    ...entry,
    memberName: demo.members.find((member) => member.id === entry.memberId)?.name ?? entry.memberId,
  })))

function submitAdjust(): void {
  const count = adjustPoints(selected.value, amount.value, reason.value, session.account || '演示管理员')
  if (count) message.success(`已调整 ${count} 名成员积分：${amount.value > 0 ? '+' : ''}${amount.value}`)
  else message.error('调整未生效：请检查权限、成员选择与变动值')
  selected.value = []
}

function resetLedgerPreview(): void {
  demo.ledger.unshift({
    id: padId('L', demo.ledger.length + 1, 4),
    memberId: demo.members[0]?.id ?? 'M001',
    time: new Date().toISOString().slice(0, 16).replace('T', ' '),
    amount: 0,
    type: 'init',
    reason: '积分核对（0 变动）',
    operator: session.account || '演示管理员',
  })
  message.info('已追加一条 0 变动核对流水')
}
</script>

<template>
  <main class="points">
    <PageHeader title="积分管理" :subtitle="`发放、冻结与流水总览 · ${demo.members.length} 名成员`" eyebrow="POINTS" />
    <section class="points__kpis">
      <KpiCard label="累计发放" :value="totalGranted" tone="purple" />
      <KpiCard label="当前冻结" :value="totalFrozen" tone="coral" />
      <KpiCard label="流水笔数" :value="demo.ledger.length" tone="yellow" />
      <KpiCard label="可调整成员" :value="demo.members.length" tone="success" />
    </section>

    <section class="points__panel">
      <h2>批量调整</h2>
      <div class="points__form">
        <Select v-model:value="selected" mode="multiple" :options="memberOptions" placeholder="选择成员（可多选）" class="points__members" />
        <InputNumber v-model:value="amount" :min="-500" :max="500" class="points__amount" />
        <input v-model="reason" class="points__reason" placeholder="调整原因" />
        <button type="button" class="points__submit" @click="submitAdjust">执行调整</button>
      </div>
      <p class="points__hint">写操作走 useDemo() 内存态并生成流水；二次校验由 services/points.ts 的 can('points') 完成。</p>
    </section>

    <section class="points__panel">
      <div class="points__toolbar">
        <h2>积分流水</h2>
        <button type="button" class="points__ghost" @click="resetLedgerPreview">追加核对流水</button>
      </div>
      <DataTable :columns="columns" :rows="rows" search-placeholder="搜索成员 / 原因" :page-size="10">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'amount'">
            <span :class="Number(record.amount) >= 0 ? 'points__plus' : 'points__minus'">{{ Number(record.amount) >= 0 ? '+' : '' }}{{ record.amount }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'type'">
            <StatusTag :value="String(record.type)" :label="String(record.type)" />
          </template>
        </template>
      </DataTable>
    </section>
  </main>
</template>

<style scoped lang="scss">
.points {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-5; }
  &__panel { @include card; padding: $sp-5; margin-bottom: $sp-4; h2 { font-family: $font-title; font-size: 16px; margin-bottom: $sp-4; } }
  &__form { display: flex; gap: $sp-2; flex-wrap: wrap; }
  &__members { flex: 1; min-width: 260px; }
  &__amount { width: 110px; }
  &__reason { width: 180px; padding: 7px 10px; border: 1px solid $border-color; border-radius: $radius-md; font-size: 12px; }
  &__submit, &__ghost { padding: 8px 16px; border-radius: $radius-md; font-size: 12px; }
  &__submit { background: $brand-purple; color: $text-inverse; }
  &__ghost { border: 1px solid $border-color; color: $text-secondary; background: $card-white; }
  &__hint { margin-top: $sp-3; color: $text-muted; font-size: 11px; }
  &__toolbar { @include flex-between; }
  &__plus { color: $color-success; } &__minus { color: $color-danger; }
}
</style>
