<script setup lang="ts">
/** 深渊战报（画板 04/16）：100 行真值、absent 灰显、未登记 UID 提示、幂等结算 */
import { computed, onMounted, ref, watch } from 'vue'
import { Modal, Upload, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import RankBadge from '@/components/RankBadge.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import SettleModal from '@/components/modal/SettleModal.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { importAbyssReport, isWeekSettled, settleWeek } from '@/services/abyss'
import { getReportsApi } from '@/api/abyss'
import { parseAbyssExcel, type ParsedAbyssExcel } from '@/api/excelAbyss'
import { latestFridayBefore } from '@/utils/abyssDate'
import { formatDamage } from '@/utils/formatNumber'
import type { AbyssReport } from '@/types'

const demo = useDemo()
const session = useSession()
const settleOpen = ref(false)
const week = ref(demo.abyssReport.week)

/** 家族管理员（records 权限）可切换历史战报；普通成员仅看最近一期 */
const canManage = computed(() => can('records', session))
const reports = ref<AbyssReport[]>([])
const selectedReportId = ref<string | null>(null)
const reportLoading = ref(false)

/** 归属周五：战报日期之前（含当天）最近的周五 */
function fridayOf(report: AbyssReport): string {
  return latestFridayBefore(report.date || report.uploadedAt)
}

async function loadReports(): Promise<void> {
  if (!canManage.value) return // 普通成员不请求历史列表，避免 403
  try {
    reportLoading.value = true
    reports.value = await getReportsApi()
    // 默认选中与后端 latest 一致的那份，找不到则取列表首项（后端已按归属周五倒序）
    selectedReportId.value = reports.value.find((r) => r.id && r.id === demo.abyssReport.id)?.id
      ?? reports.value[0]?.id ?? null
  } catch {
    reports.value = []
  } finally {
    reportLoading.value = false
  }
}
onMounted(loadReports)

/** 当前展示战报：管理员按选中 id 切换；普通成员固定为最近一期 */
const currentReport = computed<AbyssReport>(() => {
  if (canManage.value && selectedReportId.value) {
    return reports.value.find((r) => r.id === selectedReportId.value) ?? demo.abyssReport
  }
  return demo.abyssReport
})

/** 切换战报时同步结算周次，副标题只展示归属时间 */
watch(currentReport, (report) => { week.value = report.week })
const reportTimeLabel = computed(() => fridayOf(currentReport.value))

/** 战报达标口径：挑战=0→未参与；>15 且伤害<5000w→未达标；3≤次数<15→混三；其余→达标 */
const DAMAGE_THRESHOLD = 50_000_000
type ReportState = 'absent' | 'unregistered' | 'unqualified' | 'mixed3' | 'qualified'
function stateOf(row: { absent?: boolean; unregistered?: boolean; challenges?: number; damage?: number; qualified?: boolean }): ReportState {
  if (row.absent === true) return 'absent'
  if (row.unregistered === true) return 'unregistered'
  const challenges = row.challenges ?? 0
  const damage = row.damage ?? 0
  if (challenges === 0) return 'absent'
  if (challenges > 15 && damage < DAMAGE_THRESHOLD) return 'unqualified'
  if (challenges >= 3 && challenges < 15) return 'mixed3'
  return 'qualified'
}
const STATE_META: Record<ReportState, { label: string; tone: 'purple' | 'coral' | 'yellow' | 'green' | 'gray' | 'blue' }> = {
  absent: { label: '未参与', tone: 'gray' },
  unregistered: { label: '未登记', tone: 'coral' },
  unqualified: { label: '未达标', tone: 'coral' },
  mixed3: { label: '混三', tone: 'yellow' },
  qualified: { label: '达标', tone: 'green' },
}
const absent = computed(() => currentReport.value.rows.filter((row) => stateOf(row) === 'absent').length)
const unregistered = computed(() => currentReport.value.rows.filter((row) => row.unregistered === true).length)
const qualified = computed(() => currentReport.value.rows.filter((row) => stateOf(row) === 'qualified').length)
const mixed3 = computed(() => currentReport.value.rows.filter((row) => stateOf(row) === 'mixed3').length)
const unqualified = computed(() => currentReport.value.rows.filter((row) => stateOf(row) === 'unqualified').length)
const settled = ref(false)
watch(week, async (w) => { settled.value = await isWeekSettled(w) }, { immediate: true })

const importOpen = ref(false)
const importing = ref(false)
const parsed = ref<ParsedAbyssExcel | null>(null)
const importError = ref('')

/** 结算状态筛选（截图「可筛选」）：全部 / 达标 / 混三 / 未达标 / 未参与 / 未登记 */
const stateFilter = ref<ReportState | 'all'>('all')
const STATE_OPTIONS: { value: ReportState | 'all'; label: string }[] = [
  { value: 'all', label: '全部结算状态' },
  ...(Object.keys(STATE_META) as ReportState[]).map((key) => ({ value: key, label: STATE_META[key].label })),
]

const columns: DataTableColumn[] = [
  { title: '名次', dataIndex: 'rank', width: 70 },
  { title: '昵称', dataIndex: 'name', width: 180 },
  { title: 'UID', dataIndex: 'uid', width: 130 },
  { title: '伤害', dataIndex: 'damage', width: 130 },
  { title: '挑战次数', dataIndex: 'challenges', width: 90 },
  { title: '结算状态', dataIndex: 'state', width: 110 },
]

const rows = computed<Record<string, unknown>[]>(() => currentReport.value.rows
  .filter((row) => stateFilter.value === 'all' || stateOf(row) === stateFilter.value)
  .map((row) => ({
    id: `row-${row.rank}`,
    rank: row.rank,
    name: row.nameDisplay,
    uid: row.uid,
    damage: formatDamage(row.damage),
    challenges: row.challenges,
    state: stateOf(row),
    absent: stateOf(row) === 'absent',
  })))

function openImport(): void {
  parsed.value = null
  importError.value = ''
  importOpen.value = true
}

/** 选择战绩表 Excel：仅解析预览，不写入 */
async function onPickAbyssFile(file: File): Promise<boolean> {
  importError.value = ''
  const result = await parseAbyssExcel(file)
  if (result.error) {
    importError.value = result.error
    message.error(result.error)
    return false
  }
  parsed.value = result
  if (result.week) week.value = result.week
  message.success(`已解析 ${result.rows.length} 行战绩，UID ${result.rows.filter((r) => r.uid).length} 条`)
  return false
}

async function onConfirmAbyssImport(): Promise<void> {
  if (!parsed.value) { message.warning('请先上传深渊挑战战绩表'); return }
  importing.value = true
  try {
    const result = await importAbyssReport({
      title: parsed.value.title,
      week: parsed.value.week || week.value,
      date: parsed.value.date,
      file: parsed.value.fileName,
      uploadedBy: session.account || '系统',
      rows: parsed.value.rows,
    })
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) {
      importOpen.value = false
      await loadReports()
    }
  } finally {
    importing.value = false
  }
}

async function confirmSettle(createMissing: boolean): Promise<void> {
  const report = currentReport.value
  const outcome = await settleWeek({
    week: report.week || week.value,
    operator: session.account || '烟火',
    createMissing,
    reportId: report.id,
  })
  message[outcome.ok ? 'success' : 'error'](outcome.message)
  if (outcome.ok) { settleOpen.value = false; settled.value = true }
}
</script>

<template>
  <main class="records">
    <PageHeader title="深渊战报" :subtitle="reportTimeLabel" eyebrow="RECORDS">
      <template #actions>
        <a-select
          v-if="canManage && reports.length"
          v-model:value="selectedReportId"
          class="records__history"
          :loading="reportLoading"
          placeholder="选择历史战报"
          :options="reports.map((r) => ({ value: r.id, label: `${fridayOf(r)} 战报` }))"
        />
        <button type="button" class="records__ghost" @click="openImport">导入战绩表</button>
        <button type="button" class="records__primary" @click="settleOpen = true">战报结算</button>
      </template>
    </PageHeader>

    <section class="records__kpis">
      <KpiCard label="达标" :value="qualified" tone="success" />
      <KpiCard label="混三（3–15 次）" :value="mixed3" tone="yellow" />
      <KpiCard label="未达标（>15 次且伤害<5000w）" :value="unqualified" tone="coral" />
      <KpiCard label="未参与" :value="absent" tone="coral" />
    </section>

    <div v-if="unregistered" class="records__alert">
      第 65 名「鱼忆七秒梦」UID <strong>702084278</strong> 不在成员表：结算前需补建账号；结算弹窗中可一键补建。
    </div>

    <section class="records__panel">
      <DataTable :columns="columns" :rows="rows" search-placeholder="搜索昵称 / UID" :page-size="12">
        <template #toolbar>
          <a-select v-model:value="stateFilter" class="records__state-filter" :options="STATE_OPTIONS" />
        </template>
        <template #cell="{ column, record, text }">
          <span :class="{ 'is-absent': record.absent === true, 'is-missing': record.uid === '702084278' }">
            <template v-if="column.dataIndex === 'rank'"><RankBadge :rank="Number(record.rank)" :size="32" /></template>
            <template v-else-if="column.dataIndex === 'state'">
              <StatusTag
                :value="String(record.state)"
                :label="STATE_META[record.state as ReportState]?.label ?? String(record.state)"
                :tone="STATE_META[record.state as ReportState]?.tone ?? 'gray'"
              />
            </template>
            <template v-else>{{ text }}</template>
          </span>
        </template>
      </DataTable>
    </section>

    <Modal
      :open="importOpen"
      title="导入深渊挑战战绩表 Excel"
      ok-text="确认导入并开号"
      :confirm-loading="importing"
      :ok-button-props="{ disabled: !parsed }"
      width="560px"
      @ok="onConfirmAbyssImport"
      @cancel="importOpen = false"
    >
      <div class="records__import">
        <Upload.Dragger :show-upload-list="false" :before-upload="onPickAbyssFile" accept=".xlsx,.xls,.csv">
          <p class="records__upload-icon">↑</p>
          <p>点击或拖拽深渊挑战战绩表 Excel 到此处</p>
          <p class="records__upload-hint">表头需包含「名次」「UID」「昵称」「伤害」「挑战次数」；支持「昵称（UID）」混合列自动拆分。导入后按 UID 自动开号，未在表中的成员标记退出并锁定</p>
        </Upload.Dragger>
        <p v-if="importError" class="records__error">{{ importError }}</p>
        <p v-else-if="parsed" class="records__parsed">
          已解析 {{ parsed.rows.length }} 行 · 有效 UID {{ parsed.rows.filter((r) => r.uid).length }} 条 · 周次 {{ parsed.week || week }}
        </p>
      </div>
    </Modal>

    <SettleModal
      :open="settleOpen"
      :report="currentReport"
      :members="demo.members"
      :settled="settled"
      @confirm="confirmSettle"
      @cancel="settleOpen = false"
    />
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.records {
  &__ghost, &__primary { padding: 8px 16px; border-radius: _tokens.$radius-md; font-size: 12px; }
  &__ghost { border: 1px solid _tokens.$border-color; background: _tokens.$card-white; color: _tokens.$text-secondary; }
  &__primary { background: _tokens.$brand-purple; color: _tokens.$text-inverse; }
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-4; }
  &__history { min-width: 150px; }
  &__state-filter { width: 170px; }
  &__alert { margin-bottom: _tokens.$sp-4; padding: _tokens.$sp-4; border-left: 3px solid _tokens.$brand-coral; border-radius: _tokens.$radius-md; background: rgba(_tokens.$brand-coral, .08); color: _tokens.$text-secondary; font-size: 12px; strong { color: _tokens.$brand-coral; } }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; :deep(.is-absent) { opacity: .42; } :deep(.is-missing) { color: _tokens.$brand-coral; font-weight: 600; } }
  &__upload-icon { margin: 0; font-size: 26px; color: _tokens.$brand-purple; }
  &__upload-hint { color: _tokens.$text-muted; font-size: 11px; }
  &__error { margin-top: _tokens.$sp-3; color: _tokens.$brand-coral; font-size: 12px; }
  &__parsed { margin-top: _tokens.$sp-3; color: _tokens.$text-secondary; font-size: 12px; }
}
</style>
