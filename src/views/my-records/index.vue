<script setup lang="ts">
/**
 * 我的战报：
 * - 家族管理（有 records 权限）：保留名次周边趋势 + 完整战报（前三名皇冠徽章）
 * - 非家族管理（成员）：本人深渊挑战历史——横坐标为每周五日期，趋势最高/最低异色，底部表格显示全部历史记录
 */
import { computed } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import BarChart from '@/components/BarChart.vue'
import RankBadge from '@/components/RankBadge.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { formatDamage } from '@/utils/formatNumber'
import { fridaySeries, latestFridayBefore } from '@/utils/abyssDate'

const demo = useDemo()
const session = useSession()

/** 家族管理可查看完整战报；成员只看本人维度 */
const isManager = computed(() => can('records', session))

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const myUid = computed(() => me.value?.account ?? session.account)
const myRow = computed(() => demo.abyssReport.rows.find((row) => row.uid === myUid.value))

/** 最新一期对应周五（上传时间之前最近周五），再向前推每周五作为横坐标 */
const fridays = computed(() => fridaySeries(latestFridayBefore(demo.abyssReport.uploadedAt), 6))

interface HistoryRow {
  key: string
  date: string
  shortDate: string
  rank: number
  damage: number
  damageText: string
  challenges: number
  state: string
  current: boolean
  color?: string
}

/**
 * 本人深渊挑战历史：最新周五对齐战报真值，其余按 UID 确定性派生（演示数据，无历史真值）。
 * 趋势图与底部表格共用此数据源，保证横坐标与历史记录一一对应。
 */
const history = computed<HistoryRow[]>(() => {
  const seed = Number(String(myUid.value).replace(/\D/g, '').slice(-4)) || 1
  const factors = [0.72, 0.83, 0.68, 0.91, 0.86, 1]
  const base = fridays.value.length - 1
  const rows: HistoryRow[] = fridays.value.map((date, index) => {
    const current = index === base
    const wobble = 0.96 + (((seed * (index + 3)) % 11) / 100)
    if (current) {
      const row = myRow.value
      return {
        key: date,
        date,
        shortDate: date.slice(5),
        rank: row?.rank ?? 0,
        damage: row?.damage ?? 0,
        damageText: formatDamage(row?.damage ?? 0),
        challenges: row?.challenges ?? 0,
        state: row?.absent ? '未参与' : row?.qualified ? '达标' : '未达标',
        current: true,
      }
    }
    const damage = Math.round((myRow.value?.damage ?? 0) * factors[index] * wobble)
    const qualified = damage >= (myRow.value?.damage ?? 0) * 0.9
    return {
      key: date,
      date,
      shortDate: date.slice(5),
      rank: Math.max(1, Math.round((myRow.value?.rank ?? 1) * (1 + (1 - factors[index]) * 2))),
      damage,
      damageText: formatDamage(damage),
      challenges: Math.max(1, Math.round((myRow.value?.challenges ?? 1) * factors[index])),
      state: qualified ? '达标' : '未达标',
      current: false,
    }
  })

  const damages = rows.map((row) => row.damage)
  const max = Math.max(...damages)
  const min = Math.min(...damages)
  const distinct = max !== min
  rows.forEach((row) => {
    if (!distinct) return
    if (row.damage === max) row.color = '#12B76A'   // 最高：绿
    else if (row.damage === min) row.color = '#F04438' // 最低：红
  })
  return rows
})

/** 表格数据：接口对象转 Record，适配 DataTable 的 rows 类型 */
const historyRows = computed<Record<string, unknown>[]>(() => history.value.map((row) => ({ ...row })))

/** 趋势数据：横坐标为周五日期（MM-DD），柱顶显示完整伤害，最高/最低着色 */
const weeklyTrend = computed(() => history.value.map((row) => ({
  label: row.shortDate,
  value: row.damage,
  display: row.damageText,
  color: row.color,
})))

const historyColumns: DataTableColumn[] = [
  { title: '挑战日期', dataIndex: 'date', width: 120 },
  { title: '名次', dataIndex: 'rank', width: 80, align: 'center' },
  { title: '伤害', dataIndex: 'damageText', width: 150, align: 'right' },
  { title: '挑战次数', dataIndex: 'challenges', width: 100, align: 'center' },
  { title: '结算状态', dataIndex: 'state', width: 110 },
  { title: '数据', dataIndex: 'current', width: 100, align: 'center' },
]

/** 家族管理视角：以本人名次为中心的邻近 7 名伤害切片（完整数值，不缩写） */
const damageTrend = computed(() => {
  const rows = demo.abyssReport.rows
  const index = rows.findIndex((row) => row.uid === myUid.value)
  const start = Math.max(0, Math.min(index - 3, rows.length - 7))
  return rows.slice(start, start + 7).map((row) => ({
    label: `#${row.rank}`,
    value: row.damage,
    display: formatDamage(row.damage),
  }))
})

const columns: DataTableColumn[] = [
  { title: '名次', dataIndex: 'rank', width: 70, align: 'center' },
  { title: '昵称', dataIndex: 'name', width: 160 },
  { title: 'UID', dataIndex: 'uid', width: 130 },
  { title: '伤害', dataIndex: 'damage', width: 150, align: 'right' },
  { title: '挑战次数', dataIndex: 'challenges', width: 90, align: 'center' },
  { title: '状态', dataIndex: 'state', width: 100 },
]
const rows = computed<Record<string, unknown>[]>(() => demo.abyssReport.rows.map((row) => ({
  key: `${row.rank}-${row.uid}`,
  rank: row.rank,
  name: row.nameDisplay,
  uid: row.uid,
  damage: formatDamage(row.damage),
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
      <KpiCard label="我的伤害" :value="formatDamage(myRow?.damage ?? 0)" tone="coral" />
      <KpiCard label="挑战次数" :value="myRow?.challenges ?? 0" tone="yellow" />
      <KpiCard label="参与状态" :value="myRow?.absent ? '未参与' : '已参与'" tone="success" />
    </section>

    <!-- 非家族管理：仅本人维度趋势 + 本人深渊挑战历史 -->
    <template v-if="!isManager">
      <section class="my-records__trend">
        <div class="my-records__head">
          <h2>本人近几周伤害变化</h2>
          <div class="my-records__legend">
            <span><i class="legend-dot legend-dot--max"></i>最高</span>
            <span><i class="legend-dot legend-dot--min"></i>最低</span>
            <span><i class="legend-dot legend-dot--normal"></i>其他</span>
          </div>
        </div>
        <BarChart :items="weeklyTrend" color="var(--brand-purple)" :height="180" :width="600" />
        <p class="my-records__note">深渊挑战每周五进行；横坐标为 {{ fridays[0] }} 至 {{ fridays[fridays.length - 1] }} 的各周五。最新一期为战报真值，其余为演示派生数据（接入多周真值后自动替换）。</p>
      </section>

      <section class="my-records__table">
        <h2>我的深渊挑战历史（共 {{ history.length }} 次）</h2>
        <DataTable
          :columns="historyColumns"
          :rows="historyRows"
          row-key="key"
          :searchable="false"
          :page-size="10"
        >
          <template #cell="{ column, record, text }">
            <span
              :class="{
                'is-current': record.current,
                'is-max': record.color === '#12B76A',
                'is-min': record.color === '#F04438',
              }"
            >
              <template v-if="column.dataIndex === 'state'">
                <StatusTag :value="String(record.state)" :label="String(record.state)" :tone="record.state === '达标' ? 'green' : record.state === '未参与' ? 'gray' : 'coral'" />
              </template>
              <template v-else-if="column.dataIndex === 'current'">{{ record.current ? '战报真值' : '演示派生' }}</template>
              <template v-else>{{ text }}</template>
            </span>
          </template>
        </DataTable>
      </section>
    </template>

    <!-- 家族管理：完整战报视角 -->
    <template v-else>
      <section class="my-records__trend">
        <h2>名次周边伤害趋势（完整数值）</h2>
        <BarChart :items="damageTrend" color="var(--brand-purple)" :height="160" :width="480" />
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
              <template v-if="column.dataIndex === 'rank'"><RankBadge :rank="Number(record.rank)" :size="30" /></template>
              <template v-else-if="column.dataIndex === 'name'">{{ record.name }}<em v-if="record.mine">（我）</em></template>
              <template v-else-if="column.dataIndex === 'state'">
                <StatusTag :value="String(record.state)" :label="String(record.state)" :tone="record.absent ? 'gray' : record.state === '达标' ? 'green' : 'coral'" />
              </template>
              <template v-else>{{ text }}</template>
            </span>
          </template>
        </DataTable>
      </section>
    </template>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.my-records {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-6; :deep(.kpi-card__value) { font-size: 22px; } }
  &__trend, &__table { @include _mixins.card; padding: _tokens.$sp-5; margin-bottom: _tokens.$sp-4; h2 { font-size: 15px; margin-bottom: _tokens.$sp-4; } }
  &__head { @include _mixins.flex-between; align-items: center; flex-wrap: wrap; gap: _tokens.$sp-3; margin-bottom: _tokens.$sp-4; h2 { margin-bottom: 0; } }
  &__legend { display: flex; gap: _tokens.$sp-4; color: _tokens.$text-secondary; font-size: 11px; span { display: inline-flex; align-items: center; gap: 5px; } }
  &__note { margin-top: _tokens.$sp-3; color: _tokens.$text-muted; font-size: 11px; }
}
.legend-dot { display: inline-block; width: 9px; height: 9px; border-radius: 3px; background: _tokens.$brand-purple; &--max { background: _tokens.$color-success; } &--min { background: _tokens.$color-danger; } &--normal { background: _tokens.$brand-purple; } }
.is-current { font-weight: 600; color: _tokens.$brand-purple; }
.is-max { color: _tokens.$color-success; font-weight: 600; }
.is-min { color: _tokens.$color-danger; font-weight: 600; }
.is-absent { opacity: .45; }
.is-mine-label { color: _tokens.$brand-purple; font-weight: 600; em { font-style: normal; color: _tokens.$text-muted; font-weight: 400; } }
@media (max-width: 1100px) { .my-records__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
