<script setup lang="ts">
/**
 * 我的战报：
 * - 家族成员：本期战绩横幅 + 近 6 期伤害趋势 + 战绩速览 + 本人挑战历史（分页）
 * - 家族管理：同一视觉骨架下展示本期汇总 + 名次周边趋势 + 完整战报（前三名皇冠徽章）
 */
import { computed, onMounted, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import RankBadge from '@/components/RankBadge.vue'
import AppIcon from '@/components/AppIcon.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { formatDamage } from '@/utils/formatNumber'
import { latestFridayBefore } from '@/utils/abyssDate'
import { getMyAbyssReports } from '@/api/abyss'
import { adaptAbyssReport } from '@/api/adapters'
import type { AbyssReport } from '@/types'

const demo = useDemo()
const session = useSession()

/** 家族管理可查看完整战报；成员只看本人维度 */
const isManager = computed(() => can('records', session))

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const myUid = computed(() => me.value?.account ?? session.account)
const myRow = computed(() => demo.abyssReport.rows.find((row) => row.uid === myUid.value))

/** 本期汇总（管理视角） */
const reportStats = computed(() => {
  const rows = demo.abyssReport.rows
  return {
    joined: rows.filter((row) => !row.absent).length,
    qualified: rows.filter((row) => !row.absent && row.qualified).length,
    damage: rows.reduce((sum, row) => sum + row.damage, 0),
  }
})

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
  uploadedAt: string
  color?: string
}

/** 成员端真实历史战报：每期仅含本人一行，由后端按登录账号过滤后返回 */
const reports = ref<AbyssReport[]>([])
const historyLoading = ref(false)
const historyError = ref('')

async function loadHistory(): Promise<void> {
  historyLoading.value = true
  historyError.value = ''
  try {
    reports.value = (await getMyAbyssReports())
      .map((raw) => adaptAbyssReport(raw as unknown as Record<string, unknown>))
  } catch {
    historyError.value = '历史战报加载失败，请稍后重试'
    reports.value = []
  } finally {
    historyLoading.value = false
  }
}
onMounted(() => { if (!isManager.value) void loadHistory() })

function reportFriday(report: AbyssReport): string {
  return latestFridayBefore(report.date || report.uploadedAt)
}

/**
 * 本人深渊挑战历史：直接来自后端真实战报，取最近 6 期，按周五从旧到新排列。
 * 趋势图与底部表格共用此数据源，保证横坐标与历史记录一一对应。
 */
const history = computed<HistoryRow[]>(() => {
  const picked = [...reports.value]
    .sort((a, b) => reportFriday(b).localeCompare(reportFriday(a))
      || (b.uploadedAt || '').localeCompare(a.uploadedAt || ''))
    .slice(0, 6)
    .reverse()
  const rows: HistoryRow[] = picked.map((report) => {
    const row = report.rows[0]
    const date = reportFriday(report)
    return {
      key: report.id || `${date}-${report.uploadedAt}`,
      date,
      shortDate: date.slice(5),
      rank: row?.rank ?? 0,
      damage: row?.damage ?? 0,
      damageText: formatDamage(row?.damage ?? 0),
      challenges: row?.challenges ?? 0,
      state: row?.absent ? '未参与' : row?.qualified ? '达标' : '未达标',
      current: !!row,
      uploadedAt: (report.uploadedAt || '').slice(0, 10),
    }
  })
  const damages = rows.map((row) => row.damage)
  const max = Math.max(...damages)
  const min = Math.min(...damages)
  if (max !== min) {
    rows.forEach((row) => {
      if (row.damage === max) row.color = '#12B76A'   // 最高：绿
      else if (row.damage === min) row.color = '#F04438' // 最低：红
    })
  }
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

/** 战绩速览：近 6 期最高 / 最低 / 平均，以及最新一期环比 */
const bestRow = computed<HistoryRow | null>(() => history.value.length
  ? history.value.reduce((best, row) => (row.damage > best.damage ? row : best))
  : null)
const worstRow = computed<HistoryRow | null>(() => history.value.length
  ? history.value.reduce((worst, row) => (row.damage < worst.damage ? row : worst))
  : null)
const averageDamage = computed(() => Math.round(
  history.value.reduce((sum, row) => sum + row.damage, 0) / Math.max(1, history.value.length),
))
const changeRate = computed<number | null>(() => {
  const previous = history.value[history.value.length - 2]
  const current = history.value[history.value.length - 1]
  if (!previous?.damage || !current) return null
  return Math.round(((current.damage - previous.damage) / previous.damage) * 1000) / 10
})

/** 渐变柱图数据：用比例驱动 CSS 高度，标签保持原生字号不被缩放，最高/最低沿用语义色 */
interface ChartBar {
  key: string
  label: string
  display: string
  ratio: number
  tone: 'normal' | 'max' | 'min'
  labelColor: string
}
const chartBars = computed<ChartBar[]>(() => {
  const items = isManager.value ? damageTrend.value : weeklyTrend.value
  const max = Math.max(1, ...items.map((item) => item.value))
  return items.map((item, index) => {
    const color = 'color' in item ? item.color : undefined
    const tone: ChartBar['tone'] = color === '#12B76A' ? 'max' : color === '#F04438' ? 'min' : 'normal'
    return {
      key: `${item.label}-${index}`,
      label: item.label,
      display: item.display,
      ratio: Math.max(0.08, item.value / max),
      tone,
      labelColor: tone === 'max' ? '#12B76A' : tone === 'min' ? '#FF7A50' : '#6B7280',
    }
  })
})

const historyColumns: DataTableColumn[] = [
  { title: '挑战日期', dataIndex: 'date', width: 124 },
  { title: '名次', dataIndex: 'rank', width: 90, align: 'center' },
  { title: '伤害', dataIndex: 'damageText', width: 150, align: 'right' },
  { title: '挑战次数', dataIndex: 'challenges', width: 110, align: 'center' },
  { title: '结算状态', dataIndex: 'state', width: 130 },
  { title: '上传日期', dataIndex: 'uploadedAt', width: 110, align: 'center' },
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
    <PageHeader compact title="我的战报" :subtitle="`${demo.abyssReport.title} · 统计周期 ${demo.abyssReport.date}`" eyebrow="MY RECORDS" />

    <!-- 本期战绩横幅：成员看本人名次，管理看本期汇总 -->
    <section class="my-records__hero">
      <AppIcon name="shuriken" :size="128" class="my-records__watermark" />
      <div class="my-records__hero-main">
        <div class="my-records__seal">
          <small v-if="!isManager">本期名次</small>
          <strong v-if="!isManager">{{ myRow?.rank ?? '—' }}</strong>
          <AppIcon v-else name="shuriken" :size="30" />
          <small v-if="isManager">本期战报</small>
        </div>
        <div class="my-records__hero-text">
          <span class="my-records__eyebrow">LATEST ABYSS REPORT</span>
          <h2>{{ demo.abyssReport.title || '深渊战报' }}</h2>
          <p>统计周期 {{ demo.abyssReport.date }} · 上传于 {{ demo.abyssReport.uploadedAt }}</p>
        </div>
      </div>
      <div class="my-records__hero-metrics">
        <template v-if="!isManager">
          <div class="my-records__metric">
            <span>我的伤害</span>
            <strong>{{ formatDamage(myRow?.damage ?? 0) }}</strong>
          </div>
          <div class="my-records__metric">
            <span>挑战次数</span>
            <strong>{{ myRow?.challenges ?? 0 }}</strong>
          </div>
          <div class="my-records__metric">
            <span>参与状态</span>
            <StatusTag :value="myRow?.absent ? '未参与' : '已参与'"
              :label="myRow?.absent ? '未参与' : '已参与'"
              :tone="myRow?.absent ? 'gray' : 'green'" />
          </div>
        </template>
        <template v-else>
          <div class="my-records__metric">
            <span>参与成员</span>
            <strong>{{ reportStats.joined }}</strong>
          </div>
          <div class="my-records__metric">
            <span>达标成员</span>
            <strong>{{ reportStats.qualified }}</strong>
          </div>
          <div class="my-records__metric">
            <span>本期总伤害</span>
            <strong>{{ formatDamage(reportStats.damage) }}</strong>
          </div>
        </template>
      </div>
    </section>

    <div class="my-records__main">
      <!-- 趋势 + 速览 -->
      <section class="my-records__trend">
        <header class="my-records__card-head">
          <div>
            <h3>{{ isManager ? '名次周边伤害趋势' : '本人近几期伤害变化' }}</h3>
            <p>{{ isManager ? '以本人名次为中心的前后 7 名完整数值' : '每周五更新 · 取自真实战报' }}</p>
          </div>
          <div v-if="!isManager" class="my-records__legend">
            <span><i class="is-max" />最高</span>
            <span><i class="is-min" />最低</span>
            <span><i class="is-normal" />其他</span>
          </div>
        </header>
        <div class="my-records__chart">
          <div class="my-records__bars" role="img" aria-label="每期伤害趋势柱状图">
            <div v-for="bar in chartBars" :key="bar.key" class="my-records__bar-col" :class="`is-${bar.tone}`">
              <span class="my-records__bar-value" :style="{ color: bar.labelColor }">{{ bar.display }}</span>
              <div class="my-records__bar-track">
                <div class="my-records__bar-fill" :style="{ height: `${bar.ratio * 100}%` }" />
              </div>
              <span class="my-records__bar-label">{{ bar.label }}</span>
            </div>
          </div>
        </div>
      </section>

      <aside class="my-records__insight">
        <header class="my-records__card-head">
          <div>
            <h3>{{ isManager ? '我的本期表现' : '战绩速览' }}</h3>
            <p>{{ isManager ? '在完整战报中的位置' : '近 6 期数据概览' }}</p>
          </div>
          <span v-if="!isManager && changeRate !== null" class="my-records__delta-chip"
            :class="changeRate >= 0 ? 'is-up' : 'is-down'">
            {{ changeRate >= 0 ? '↑' : '↓' }} {{ Math.abs(changeRate) }}%
          </span>
        </header>
        <div v-if="!isManager" class="my-records__insight-list">
          <div class="my-records__insight-row">
            <span>最高伤害<small>{{ bestRow?.date || '—' }}</small></span>
            <strong class="is-best">{{ bestRow?.damageText || '—' }}</strong>
          </div>
          <div class="my-records__insight-row">
            <span>最低伤害<small>{{ worstRow?.date || '—' }}</small></span>
            <strong class="is-worst">{{ worstRow?.damageText || '—' }}</strong>
          </div>
          <div class="my-records__insight-row">
            <span>平均伤害<small>近 {{ history.length }} 期</small></span>
            <strong>{{ formatDamage(averageDamage) }}</strong>
          </div>
        </div>
        <div v-else class="my-records__insight-list">
          <div class="my-records__insight-row">
            <span>我的名次<small>本期战报</small></span>
            <strong>#{{ myRow?.rank ?? '—' }}</strong>
          </div>
          <div class="my-records__insight-row">
            <span>我的伤害<small>本期战报</small></span>
            <strong>{{ formatDamage(myRow?.damage ?? 0) }}</strong>
          </div>
          <div class="my-records__insight-row">
            <span>挑战次数<small>本期战报</small></span>
            <strong>{{ myRow?.challenges ?? 0 }}</strong>
          </div>
        </div>
      </aside>
    </div>

    <!-- 挑战历史：表格占满剩余高度，通过分页翻页而非整页滚动 -->
    <section class="my-records__table">
      <header class="my-records__card-head">
        <div>
          <h3>{{ isManager ? '完整战报' : '我的深渊挑战历史' }}</h3>
          <p>{{ isManager ? '本期共 ' + demo.abyssReport.rows.length + ' 行记录' : historyError || '最高 / 最低伤害以颜色标注，数据来自真实战报' }}</p>
        </div>
        <span class="my-records__count">{{ isManager ? demo.abyssReport.rows.length : history.length }} 条</span>
      </header>

      <div v-if="!isManager && historyLoading" class="my-records__empty">正在加载历史战报…</div>
      <div v-else-if="!isManager && !historyError && history.length === 0" class="my-records__empty">暂无历史战报，上传战报后这里会显示你的挑战记录。</div>
      <DataTable v-else-if="!isManager"
        :columns="historyColumns"
        :rows="historyRows"
        row-key="key"
        :searchable="false"
        :page-size="5"
      >
        <template #cell="{ column, record, text }">
          <template v-if="column.dataIndex === 'date'">
            <span class="my-records__date"><i v-if="record.current" />{{ record.date }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'rank'">
            <span class="my-records__rank" :class="{ 'is-best': record.color === '#12B76A' }">#{{ record.rank }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'damageText'">
            <span class="my-records__damage">{{ text }}
              <small v-if="record.color === '#12B76A'" class="is-best">最高</small>
              <small v-else-if="record.color === '#F04438'" class="is-worst">最低</small>
            </span>
          </template>
          <template v-else-if="column.dataIndex === 'state'">
            <StatusTag :value="String(record.state)" :label="String(record.state)"
              :tone="record.state === '达标' ? 'green' : record.state === '未参与' ? 'gray' : 'coral'" />
          </template>
          <template v-else-if="column.dataIndex === 'uploadedAt'">
            <span class="my-records__source is-real">{{ text || '—' }}</span>
          </template>
          <template v-else>{{ text }}</template>
        </template>
      </DataTable>

      <DataTable v-else
        :columns="columns"
        :rows="rows"
        row-key="key"
        search-placeholder="搜索昵称 / UID"
        :page-size="5"
      >
        <template #cell="{ column, record, text }">
          <span :class="{ 'is-absent': record.absent, 'is-mine-label': record.mine && column.dataIndex === 'name' }">
            <template v-if="column.dataIndex === 'rank'"><RankBadge :rank="Number(record.rank)" :size="30" /></template>
            <template v-else-if="column.dataIndex === 'name'">{{ record.name }}<em v-if="record.mine">（我）</em></template>
            <template v-else-if="column.dataIndex === 'state'">
              <StatusTag :value="String(record.state)" :label="String(record.state)"
                :tone="record.absent ? 'gray' : record.state === '达标' ? 'green' : 'coral'" />
            </template>
            <template v-else>{{ text }}</template>
          </span>
        </template>
      </DataTable>
    </section>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;

.my-records {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: _tokens.$sp-3;

  &__hero {
    @include _mixins.card;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: _tokens.$sp-5;
    flex-shrink: 0;
    min-height: 92px;
    padding: _tokens.$sp-3 _tokens.$sp-5;
    overflow: hidden;
    border-color: rgba(_tokens.$brand-purple, .18);
    background: linear-gradient(120deg, rgba(_tokens.$brand-purple, .13), rgba(_tokens.$brand-purple, .02) 62%, _tokens.$card-white);
  }

  &__watermark {
    position: absolute;
    top: -34px;
    right: 34%;
    color: _tokens.$brand-purple;
    opacity: .05;
    pointer-events: none;
  }

  &__hero-main {
    @include _mixins.flex-center;
    position: relative;
    justify-content: flex-start;
    gap: _tokens.$sp-4;
    min-width: 0;
  }

  &__seal {
    @include _mixins.flex-center;
    flex-direction: column;
    width: 62px;
    height: 62px;
    flex-shrink: 0;
    border-radius: _tokens.$radius-lg;
    background: linear-gradient(135deg, _tokens.$brand-purple, #9277ff);
    box-shadow: 0 8px 20px rgba(_tokens.$brand-purple, .24);
    color: _tokens.$text-inverse;

    small { font-size: 9px; opacity: .82; }
    strong { font-family: _tokens.$font-number; font-size: 22px; line-height: 1.25; }
  }

  &__hero-text {
    min-width: 0;

    h2 { font-family: _tokens.$font-title; font-size: 20px; line-height: 1.35; @include _mixins.ellipsis; }
    p { margin-top: 3px; color: _tokens.$text-secondary; font-size: 11px; @include _mixins.ellipsis; }
  }

  &__eyebrow {
    display: block;
    color: _tokens.$brand-purple;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: .12em;
  }

  &__hero-metrics {
    @include _mixins.flex-center;
    position: relative;
    justify-content: flex-end;
    gap: _tokens.$sp-5;
    flex-shrink: 0;
    padding-left: _tokens.$sp-5;
    border-left: 1px solid rgba(_tokens.$brand-purple, .16);
  }

  &__metric {
    display: grid;
    align-content: center;
    gap: 4px;
    min-width: 88px;

    span { color: _tokens.$text-muted; font-size: 11px; }
    strong { font-family: _tokens.$font-number; font-size: 20px; line-height: 1.1; color: _tokens.$text-primary; }
    .status-tag { justify-self: start; }
  }

  &__main {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 250px;
    gap: _tokens.$sp-3;
    flex-shrink: 0;
  }

  &__trend, &__insight, &__table { @include _mixins.card; padding: _tokens.$sp-4 _tokens.$sp-5; }
  &__trend { display: flex; flex-direction: column; min-width: 0; height: 184px; }
  &__insight { display: flex; flex-direction: column; height: 184px; }

  &__card-head {
    @include _mixins.flex-between;
    gap: _tokens.$sp-3;
    flex-shrink: 0;
    margin-bottom: _tokens.$sp-1;

    h3 { font-size: 14px; }
    p { margin-top: 2px; color: _tokens.$text-muted; font-size: 11px; @include _mixins.ellipsis; }
  }

  &__legend {
    display: flex;
    gap: _tokens.$sp-3;
    flex-shrink: 0;
    color: _tokens.$text-secondary;
    font-size: 10px;

    span { display: inline-flex; align-items: center; gap: 4px; }
    i { width: 7px; height: 7px; border-radius: 2px; background: _tokens.$brand-purple; }
    i.is-max { background: _tokens.$color-success; }
    i.is-min { background: _tokens.$color-danger; }
  }

  &__chart {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }

  &__bars {
    display: flex;
    align-items: stretch;
    gap: _tokens.$sp-2;
    width: 100%;
    height: 100%;
    padding-top: _tokens.$sp-2;
  }

  &__bar-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: 1;
    min-width: 0;
    height: 100%;
  }

  &__bar-value {
    flex-shrink: 0;
    margin-bottom: 5px;
    font-family: _tokens.$font-number;
    font-size: 10px;
    font-weight: 600;
    line-height: 1.1;
    white-space: nowrap;
  }

  &__bar-track {
    position: relative;
    flex: 1;
    width: min(100%, 56px);
    min-height: 0;
    border-radius: _tokens.$radius-sm;
    background: rgba(_tokens.$brand-purple, .06);
    overflow: hidden;
  }

  &__bar-fill {
    position: absolute;
    inset: auto 0 0;
    border-radius: _tokens.$radius-sm _tokens.$radius-sm 0 0;
    background: linear-gradient(180deg, #9B84FF, _tokens.$brand-purple);
    box-shadow: inset 0 1px 0 rgba(_tokens.$text-inverse, .28);
  }

  &__bar-col.is-max &__bar-fill { background: linear-gradient(180deg, #4BD89A, _tokens.$color-success); }
  &__bar-col.is-min &__bar-fill { background: linear-gradient(180deg, #FF9B7D, _tokens.$brand-coral); }

  &__bar-label {
    flex-shrink: 0;
    margin-top: 6px;
    color: _tokens.$text-muted;
    font-family: _tokens.$font-number;
    font-size: 10px;
    line-height: 1.1;
    white-space: nowrap;
  }

  &__insight-list { display: grid; gap: 4px; margin-top: _tokens.$sp-2; }
  &__insight-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: _tokens.$sp-2;
    padding-bottom: 4px;
    border-bottom: 1px dashed _tokens.$border-color;

    &:last-child { border-bottom: 0; }
    span { color: _tokens.$text-secondary; font-size: 11px; line-height: 1.3; }
    small { display: block; color: _tokens.$text-muted; font-size: 10px; }
    strong { font-family: _tokens.$font-number; font-size: 12px; text-align: right; }
    strong.is-best { color: _tokens.$color-success; }
    strong.is-worst { color: _tokens.$color-danger; }
  }

  &__delta-chip {
    flex-shrink: 0;
    padding: 3px 8px;
    border-radius: _tokens.$radius-pill;
    font-family: _tokens.$font-number;
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;

    &.is-up { background: rgba(_tokens.$color-success, .12); color: _tokens.$color-success; }
    &.is-down { background: rgba(_tokens.$color-danger, .1); color: _tokens.$color-danger; }
  }

  &__table {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;

    // 表格内容区撑满卡片剩余高度：不留白、不出内部滚动条；分页位置只由视口决定
    :deep(.data-table),
    :deep(.ant-table-wrapper),
    :deep(.ant-spin-nested-loading),
    :deep(.ant-spin-container),
    :deep(.ant-table),
    :deep(.ant-table-container) { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    :deep(.ant-table-content) { flex: 1; min-height: 0; }
    :deep(.ant-table-thead > tr > th) { padding: 6px _tokens.$sp-3; }
    :deep(.ant-table-tbody > tr > td) { padding: 6px _tokens.$sp-3; }
    :deep(.ant-pagination) { margin: _tokens.$sp-2 0 0; flex-shrink: 0; }
  }

  &__count {
    padding: 3px 10px;
    border-radius: _tokens.$radius-pill;
    background: rgba(_tokens.$brand-purple, .08);
    color: _tokens.$brand-purple;
    font-family: _tokens.$font-number;
    font-size: 11px;
  }

  &__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: 1;
    min-height: 160px;
    color: _tokens.$text-muted;
    font-size: 12px;
  }

  &__date {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-family: _tokens.$font-number;
    font-size: 12px;

    i { width: 5px; height: 5px; border-radius: 50%; background: _tokens.$brand-purple; }
  }

  &__rank {
    font-family: _tokens.$font-number;
    color: _tokens.$text-secondary;
    &.is-best { color: _tokens.$color-success; font-weight: 700; }
  }

  &__damage {
    font-family: _tokens.$font-number;
    font-weight: 600;

    small { margin-left: 5px; font-size: 10px; font-weight: 500; }
    small.is-best { color: _tokens.$color-success; }
    small.is-worst { color: _tokens.$color-danger; }
  }

  &__source {
    padding: 2px 9px;
    border-radius: _tokens.$radius-pill;
    font-size: 10px;

    &.is-real { background: rgba(_tokens.$brand-purple, .1); color: _tokens.$brand-purple; }
    &.is-demo { background: rgba(_tokens.$text-muted, .12); color: _tokens.$text-muted; }
  }
}

.is-absent { opacity: .45; }
.is-mine-label { color: _tokens.$brand-purple; font-weight: 600; em { font-style: normal; color: _tokens.$text-muted; font-weight: 400; } }

@media (max-width: 1100px) {
  .my-records {
    &__main { grid-template-columns: 1fr; }
    &__trend, &__insight { height: auto; }
    &__hero { flex-wrap: wrap; }
    &__hero-metrics { width: 100%; justify-content: flex-start; padding: _tokens.$sp-3 0 0; border-left: 0; border-top: 1px solid _tokens.$border-color; }
  }
}
</style>
