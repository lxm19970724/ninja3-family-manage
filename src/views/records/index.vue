<script setup lang="ts">
/** 深渊战报（画板 04/16）：100 行真值、absent 灰显、上传即自动结算 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Modal, Upload, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import RankBadge from '@/components/RankBadge.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { importAbyssReport, updateReportLeaveMark } from '@/services/abyss'
import { getReportsApi, type LeaveMark } from '@/api/abyss'
import { parseAbyssExcel, type ParsedAbyssExcel } from '@/api/excelAbyss'
import { latestFridayBefore } from '@/utils/abyssDate'
import { formatDamage } from '@/utils/formatNumber'
import { DEFAULT_THRESHOLDS, type AbyssReport } from '@/types'

const demo = useDemo()
const session = useSession()
const route = useRoute()
const router = useRouter()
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
    // 从出勤档案跳转时优先选中指定期次；否则与后端 latest 保持一致
    const queryReport = String(route.query.report ?? '')
    selectedReportId.value = reports.value.find((r) => r.id === queryReport)?.id
      ?? reports.value.find((r) => r.id && r.id === demo.abyssReport.id)?.id
      ?? reports.value[0]?.id ?? null
  } catch {
    reports.value = []
  } finally {
    reportLoading.value = false
  }
}
/**
 * 表格区高度固定（由视口决定），每页条数按实际可用高度自适应：
 * 尽量填满卡片，不留大块空白；同时不触发页面或表格内部滚动条。
 */
const panelRef = ref<HTMLElement | null>(null)
const pageSize = ref(8)
let resizeObserver: ResizeObserver | null = null

function fitPageSize(): void {
  const el = panelRef.value
  if (!el) return
  const style = getComputedStyle(el)
  const padding = parseFloat(style.paddingTop || '0') + parseFloat(style.paddingBottom || '0')
  const heightOf = (selector: string): number => el.querySelector(selector)?.getBoundingClientRect().height ?? 0
  const toolbar = heightOf('.data-table__toolbar')
  const thead = heightOf('.ant-table-thead')
  const pagination = heightOf('.ant-pagination')
  const row = heightOf('.ant-table-tbody tr') || 42
  // 12px / 12px 为工具栏下边距与分页上边距
  const available = el.clientHeight - padding - toolbar - thead - pagination - 24
  const next = Math.max(3, Math.min(20, Math.floor(available / row)))
  if (next !== pageSize.value) pageSize.value = next
}

onMounted(async () => {
  await loadReports()
  await nextTick()
  fitPageSize()
  if (panelRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => fitPageSize())
    resizeObserver.observe(panelRef.value)
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())

/** 当前展示战报：管理员按选中 id 切换；普通成员固定为最近一期 */
const currentReport = computed<AbyssReport>(() => {
  if (canManage.value && selectedReportId.value) {
    return reports.value.find((r) => r.id === selectedReportId.value) ?? demo.abyssReport
  }
  return demo.abyssReport
})

/** 切换战报时同步周次，副标题只展示归属时间 */
watch(currentReport, (report) => { week.value = report.week })
const reportTimeLabel = computed(() => fridayOf(currentReport.value))

/** 从出勤档案跳转：按 UID 定位成员行，DataTable 的 focusId 会将其置顶并高亮 */
const focusUid = ref(String(route.query.uid ?? ''))
const focusRowId = computed(() => {
  if (!focusUid.value) return ''
  const row = currentReport.value.rows.find((r) => r.uid === focusUid.value)
  return row ? `row-${row.rank}` : ''
})
function clearFocus(): void {
  focusUid.value = ''
  void router.replace({ name: 'Records', query: {} })
}
watch(() => route.query.report, (value) => {
  const id = String(value ?? '')
  if (id && reports.value.some((r) => r.id === id)) selectedReportId.value = id
})
watch(() => route.query.uid, (value) => { focusUid.value = String(value ?? '') })

/** 战报达标口径：取自家族设置阈值，挑战=0→未参与；超过混三上限且伤害不足→未达标 */
const thresholds = computed(() => demo.tenant.thresholds ?? DEFAULT_THRESHOLDS)
type ReportState = 'absent' | 'unqualified' | 'mixed3' | 'qualified'
function stateOf(row: { absent?: boolean; challenges?: number; damage?: number; qualified?: boolean }): ReportState {
  if (row.absent === true) return 'absent'
  const challenges = row.challenges ?? 0
  const damage = row.damage ?? 0
  const t = thresholds.value
  if (challenges === 0) return 'absent'
  if (challenges > t.lowChallenge && damage < t.damageFloor) return 'unqualified'
  if (challenges >= t.mixed3MinChallenges && challenges < t.lowChallenge) return 'mixed3'
  return 'qualified'
}
const STATE_META: Record<ReportState, { label: string; tone: 'purple' | 'coral' | 'yellow' | 'green' | 'gray' | 'blue' }> = {
  absent: { label: '未参与', tone: 'gray' },
  unqualified: { label: '未达标', tone: 'coral' },
  mixed3: { label: '混三', tone: 'yellow' },
  qualified: { label: '达标', tone: 'green' },
}
const absent = computed(() => currentReport.value.rows.filter((row) => stateOf(row) === 'absent').length)
const qualified = computed(() => currentReport.value.rows.filter((row) => stateOf(row) === 'qualified').length)
const mixed3 = computed(() => currentReport.value.rows.filter((row) => stateOf(row) === 'mixed3').length)
const unqualified = computed(() => currentReport.value.rows.filter((row) => stateOf(row) === 'unqualified').length)

const importOpen = ref(false)
const importing = ref(false)
const parsed = ref<ParsedAbyssExcel | null>(null)
const importError = ref('')

/** 结算状态筛选：全部 / 达标 / 混三 / 未达标 / 未参与 */
const stateFilter = ref<ReportState | 'all'>('all')
const markingUid = ref('')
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
  { title: '出勤标记', dataIndex: 'leaveMark', width: 110 },
]

/** 出勤标记只对未参与 / 混三 / 未达标三类异常成员开放 */
const MARKABLE_STATES: ReportState[] = ['absent', 'mixed3', 'unqualified']
const LEAVE_MARK_OPTIONS = [
  { value: '', label: '未标记' },
  { value: 'leave', label: '请假' },
  { value: 'unexcused', label: '未请假' },
]

/** 头像按 UID 从成员档案取，个人中心改完后与全站同步 */
function avatarOf(uid: string): string {
  return demo.members.find((m) => m.account === uid)?.avatar ?? ''
}

const rows = computed<Record<string, unknown>[]>(() => currentReport.value.rows
  .filter((row) => stateFilter.value === 'all' || stateOf(row) === stateFilter.value)
  .map((row) => ({
    id: `row-${row.rank}`,
    rank: row.rank,
    name: row.nameDisplay,
    avatar: avatarOf(row.uid),
    uid: row.uid,
    damage: formatDamage(row.damage),
    challenges: row.challenges,
    state: stateOf(row),
    absent: stateOf(row) === 'absent',
    leaveMark: row.leaveMark ?? null,
    markable: canManage.value && MARKABLE_STATES.includes(stateOf(row)),
    marking: markingUid.value === row.uid,
  })))

/** 出勤标记写入当前战报行；失败时 Select 由 :value 自动回退到原值 */
async function onLeaveMarkChange(uid: string, value: string): Promise<void> {
  const report = currentReport.value
  if (!report?.id) { message.warning('请先选择战报'); return }
  const mark: LeaveMark = value === '' ? null : value as Exclude<LeaveMark, null>
  markingUid.value = uid
  try {
    const result = await updateReportLeaveMark(report.id, uid, mark)
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) {
      // 同步到本地两份战报缓存，切换周次后标记仍然显示
      for (const target of [report, ...reports.value]) {
        if (target.id !== report.id) continue
        const row = target.rows.find((r) => r.uid === uid)
        if (row) row.leaveMark = mark ?? undefined
      }
    }
  } finally {
    markingUid.value = ''
  }
}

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
        <button type="button" class="records__primary" @click="openImport">导入战绩表</button>
      </template>
    </PageHeader>

    <section class="records__kpis">
      <KpiCard label="达标" :value="qualified" tone="success" />
      <KpiCard :label="`混三（${thresholds.mixed3MinChallenges}–${thresholds.lowChallenge} 次）`" :value="mixed3" tone="yellow" />
      <KpiCard :label="`未达标（>${thresholds.lowChallenge} 次且伤害<${(thresholds.damageFloor / 10000).toLocaleString('zh-CN')}w）`" :value="unqualified" tone="coral" />
      <KpiCard label="未参与" :value="absent" tone="coral" />
    </section>

    <div v-if="focusUid" class="records__focus-tip">
      已从出勤档案定位到该成员的缺勤期次，目标行已置顶高亮（UID {{ focusUid }}）。
      <button type="button" @click="clearFocus">清除定位</button>
    </div>

    <section ref="panelRef" class="records__panel">
      <DataTable
        :columns="columns"
        :rows="rows"
        :focus-id="focusRowId"
        search-placeholder="搜索昵称 / UID"
        :page-size="pageSize"
      >
        <template #toolbar>
          <a-select v-model:value="stateFilter" class="records__state-filter" :options="STATE_OPTIONS" />
        </template>
        <template #cell="{ column, record, text }">
          <span :class="{ 'is-absent': record.absent === true && column.dataIndex !== 'leaveMark', 'is-missing': record.uid === '702084278' }">
            <template v-if="column.dataIndex === 'rank'"><RankBadge :rank="Number(record.rank)" :size="32" /></template>
            <template v-else-if="column.dataIndex === 'name'">
              <span class="records__name">
                <AvatarBubble :name="String(record.name ?? '')" :avatar="String(record.avatar ?? '')" :size="26" />
                <span>{{ record.name }}</span>
              </span>
            </template>
            <template v-else-if="column.dataIndex === 'state'">
              <StatusTag
                :value="String(record.state)"
                :label="STATE_META[record.state as ReportState]?.label ?? String(record.state)"
                :tone="STATE_META[record.state as ReportState]?.tone ?? 'gray'"
              />
            </template>
            <template v-else-if="column.dataIndex === 'leaveMark'">
              <a-select
                v-if="record.markable"
                class="records__mark"
                size="small"
                :value="record.leaveMark ?? ''"
                :options="LEAVE_MARK_OPTIONS"
                :loading="record.marking === true"
                @change="onLeaveMarkChange(String(record.uid), String($event))"
              />
              <span v-else class="records__muted">—</span>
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
          <p class="records__upload-hint">表头需包含「名次」「UID」「昵称」「伤害」「挑战次数」；支持「昵称（UID）」混合列自动拆分。文件名请带挑战日期（如 2026-11-27_深渊战报.xlsx），同一天重复上传会以最后一次文件为准并重新结算。</p>
        </Upload.Dragger>
        <p v-if="importError" class="records__error">{{ importError }}</p>
        <p v-else-if="parsed" class="records__parsed">
          已解析 {{ parsed.rows.length }} 行 · 有效 UID {{ parsed.rows.filter((r) => r.uid).length }} 条 · 战报日期 {{ parsed.date }}<span v-if="parsed.date !== parsed.week"> · 周次 {{ parsed.week || week }}</span>
        </p>
      </div>
    </Modal>

  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.records {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: _tokens.$sp-3;

  :deep(.page-header) { flex-shrink: 0; }
  &__ghost, &__primary { padding: 8px 16px; border-radius: _tokens.$radius-md; font-size: 12px; }
  &__ghost { border: 1px solid _tokens.$border-color; background: _tokens.$card-white; color: _tokens.$text-secondary; }
  &__primary { background: _tokens.$brand-purple; color: _tokens.$text-inverse; }
  &__kpis {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-3;
    flex-shrink: 0;
    :deep(.kpi-card) { padding: _tokens.$sp-3 _tokens.$sp-4; }
    :deep(.kpi-card__value) { margin-top: _tokens.$sp-1; font-size: 24px; }
    :deep(.kpi-card__foot) { margin-top: _tokens.$sp-1; }
  }
  &__history { min-width: 150px; }
  &__state-filter { width: 170px; }
  &__mark { width: 92px; }
  &__muted { color: _tokens.$text-muted; }
  &__name { display: inline-flex; align-items: center; gap: #{_tokens.$sp-2}; vertical-align: middle; }
  &__focus-tip {
    flex-shrink: 0;
    display: flex; align-items: center; gap: _tokens.$sp-3;
    padding: _tokens.$sp-2 _tokens.$sp-4; border-left: 3px solid _tokens.$brand-purple;
    border-radius: _tokens.$radius-md; background: rgba(_tokens.$brand-purple, .08);
    color: _tokens.$text-secondary; font-size: 12px;
    button { margin-left: auto; padding: 2px 8px; border: none; border-radius: _tokens.$radius-sm;
      background: transparent; color: _tokens.$brand-purple; font-size: 11px; cursor: pointer; }
  }
  // 列表区占满剩余视口：固定高度不随分页跳动，页面与表格都不出滚动条
  &__panel {
    @include _mixins.card;
    display: flex; flex-direction: column; flex: 1; min-height: 0;
    padding: _tokens.$sp-4;
    :deep(.is-absent) { opacity: .42; }
    :deep(.is-missing) { color: _tokens.$brand-coral; font-weight: 600; }
    :deep(.data-table),
    :deep(.ant-table-wrapper),
    :deep(.ant-spin-nested-loading),
    :deep(.ant-spin-container),
    :deep(.ant-table),
    :deep(.ant-table-container) { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    :deep(.data-table__toolbar) { flex-shrink: 0; margin-bottom: _tokens.$sp-3; }
    :deep(.ant-table-content) { flex: 1; min-height: 0; }
    :deep(.ant-table-thead > tr > th) { padding: 8px _tokens.$sp-3; }
    :deep(.ant-table-tbody > tr > td) { padding: 8px _tokens.$sp-3; }
    :deep(.ant-pagination) { margin: _tokens.$sp-3 0 0; flex-shrink: 0; }
  }
  &__upload-icon { margin: 0; font-size: 26px; color: _tokens.$brand-purple; }
  &__upload-hint { color: _tokens.$text-muted; font-size: 11px; }
  &__error { margin-top: _tokens.$sp-3; color: _tokens.$brand-coral; font-size: 12px; }
  &__parsed { margin-top: _tokens.$sp-3; color: _tokens.$text-secondary; font-size: 12px; }
}
</style>
