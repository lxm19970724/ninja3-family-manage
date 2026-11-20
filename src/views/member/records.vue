<script setup lang="ts">
/** 成员空间 · 我的战报（画板 04 派生）：个人名次 / 伤害趋势 + 完整战报（灰显读 row.absent） */
import { computed } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import BarChart from '@/components/BarChart.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'

const demo = useDemo()
const session = useSession()

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const myUid = computed(() => me.value?.account ?? session.account)
const myRow = computed(() => demo.abyssReport.rows.find((row) => row.uid === myUid.value))

/** 我的伤害趋势：以本人名次为中心的邻近 7 名伤害切片（前端演示派生） */
const damageTrend = computed(() => {
  const rows = demo.abyssReport.rows
  const index = rows.findIndex((row) => row.uid === myUid.value)
  const start = Math.max(0, Math.min(index - 3, rows.length - 7))
  return rows.slice(start, start + 7).map((row) => ({
    label: `#${row.rank}`,
    value: Math.round(row.damage / 1_000_000),
  }))
})

const columns: DataTableColumn[] = [
  { title: '名次', dataIndex: 'rank', width: 70, align: 'center' },
  { title: '昵称', dataIndex: 'name', width: 160 },
  { title: 'UID', dataIndex: 'uid', width: 130 },
  { title: '伤害（百万）', dataIndex: 'damageM', width: 120, align: 'right' },
  { title: '挑战次数', dataIndex: 'challenges', width: 90, align: 'center' },
  { title: '状态', dataIndex: 'state', width: 100 },
]
const rows = computed<Record<string, unknown>[]>(() => demo.abyssReport.rows.map((row) => ({
  key: `${row.rank}-${row.uid}`,
  rank: row.rank,
  name: row.name,
  uid: row.uid,
  damageM: Math.round(row.damage / 1_000_000),
  challenges: row.challenges,
  state: row.absent ? '未参与' : row.qualified ? '达标' : '未达标',
  absent: row.absent === true,
  mine: row.uid === myUid.value,
})))
</script>

<template>
  <main class="my-records">
    <PageHeader title="我的战报" :subtitle="`${demo.abyssReport.title} · ${demo.abyssReport.date}`" eyebrow="MY RECORDS" />

    <section class="my-records__kpis">
      <KpiCard label="我的名次" :value="myRow?.rank ?? '—'" tone="purple" />
      <KpiCard label="我的伤害" :value="`${Math.round((myRow?.damage ?? 0) / 1_000_000)}M`" tone="coral" />
      <KpiCard label="挑战次数" :value="myRow?.challenges ?? 0" tone="yellow" />
      <KpiCard label="参与状态" :value="myRow?.absent ? '未参与' : '已参与'" tone="success" />
    </section>

    <section class="my-records__trend">
      <h2>名次周边伤害趋势（百万）</h2>
      <BarChart :items="damageTrend" color="var(--brand-purple)" :height="160" />
      <p class="my-records__note">第 93–100 名为真实「未参与」记录（伤害 0 / 挑战 0），下表保留并灰显，不作为趋势数据。</p>
    </section>

    <section class="my-records__table">
      <h2>完整战报（本期共 {{ demo.abyssReport.rows.length }} 行）</h2>
      <DataTable
        :columns="columns"
        :rows="rows"
        row-key="key"
        search-placeholder="搜索昵称 / UID"
        :page-size="10"
      >
        <template #cell="{ column, record, text }">
          <span :class="{ 'is-absent': record.absent, 'is-mine-label': record.mine && column.dataIndex === 'name' }">
            <template v-if="column.dataIndex === 'name'">{{ record.name }}<em v-if="record.mine">（我）</em></template>
            <template v-else-if="column.dataIndex === 'state'">
              <StatusTag :value="String(record.state)" :label="String(record.state)" :tone="record.absent ? 'gray' : record.state === '达标' ? 'green' : 'coral'" />
            </template>
            <template v-else>{{ text }}</template>
          </span>
        </template>
      </DataTable>
    </section>
  </main>
</template>

<style scoped lang="scss">
.my-records {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-6; }
  &__trend, &__table { @include card; padding: $sp-5; margin-bottom: $sp-4; h2 { font-size: 15px; margin-bottom: $sp-4; } }
  &__note { margin-top: $sp-3; color: $text-muted; font-size: 11px; }
}
.is-absent { opacity: .45; }
.is-mine-label { color: $brand-purple; font-weight: 600; em { font-style: normal; color: $text-muted; font-weight: 400; } }
@media (max-width: 1100px) { .my-records__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
