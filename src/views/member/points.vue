<script setup lang="ts">
/** 成员空间 · 我的积分（画板 06 派生）：可用 / 冻结积分与我的流水 */
import { computed } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'

const demo = useDemo()
const session = useSession()

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const myLedger = computed(() => demo.ledger
  .filter((item) => item.memberId === me.value?.id)
  .sort((a, b) => b.time.localeCompare(a.time)))
const earned = computed(() => myLedger.value.reduce((sum, item) => sum + item.amount, 0))

const TYPE_LABEL: Record<string, string> = {
  rule: '战报结算', manual: '管理员调整', redeem: '兑换扣减', refund: '积分退回', init: '初始积分',
}
const columns: DataTableColumn[] = [
  { title: '流水号', dataIndex: 'id', width: 100 },
  { title: '时间', dataIndex: 'time', width: 160 },
  { title: '类型', dataIndex: 'type', width: 110 },
  { title: '积分变动', dataIndex: 'amount', width: 110, align: 'right' },
  { title: '事由', dataIndex: 'reason' },
  { title: '操作人', dataIndex: 'operator', width: 100 },
]
const rows = computed<Record<string, unknown>[]>(() => myLedger.value.map((item) => ({ ...item })))
</script>

<template>
  <main class="my-points">
    <PageHeader title="我的积分" :subtitle="`${me?.name ?? '家族成员'} · 可用 ${me?.points ?? 0} / 冻结 ${me?.frozen ?? 0}`" eyebrow="MY POINTS" />

    <section class="my-points__kpis">
      <KpiCard label="可用积分" :value="me?.points ?? 0" tone="purple" hint="可兑换" />
      <KpiCard label="冻结积分" :value="me?.frozen ?? 0" tone="coral" hint="审核中" />
      <KpiCard label="累计变动" :value="earned" tone="yellow" hint="流水合计" />
      <KpiCard label="流水笔数" :value="myLedger.length" tone="success" />
    </section>

    <section class="my-points__panel">
      <h2>积分流水明细</h2>
      <DataTable :columns="columns" :rows="rows" search-placeholder="搜索事由 / 流水号" :page-size="8">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'type'">
            <StatusTag :value="String(record.type)" :label="TYPE_LABEL[String(record.type)] ?? String(record.type)" :tone="record.type === 'refund' ? 'green' : String(record.type) === 'redeem' ? 'coral' : 'purple'" />
          </template>
          <template v-else-if="column.dataIndex === 'amount'">
            <strong class="font-number" :class="Number(record.amount) >= 0 ? 'is-plus' : 'is-minus'">{{ Number(record.amount) >= 0 ? '+' : '' }}{{ record.amount }}</strong>
          </template>
        </template>
      </DataTable>
    </section>
  </main>
</template>

<style scoped lang="scss">
.my-points {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-6; }
  &__panel { @include card; padding: $sp-5; h2 { font-size: 15px; margin-bottom: $sp-4; } }
}
.is-plus { color: $color-success; }
.is-minus { color: $brand-coral; }
@media (max-width: 1100px) { .my-points__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
