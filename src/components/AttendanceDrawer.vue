<script setup lang="ts">
/** 出勤档案抽屉：本月预警 + 累计档案（跨月只读统计，不参与扣分 / 预警等级） */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Drawer } from 'ant-design-vue'
import { fetchAttendanceHistory } from '@/services/members'
import type { AttendanceHistory, AttendanceWarning } from '@/api/members'
import { displayName } from '@/utils/displayName'

interface Props {
  open: boolean
  memberId: string
  name?: string
  uid?: string
  warning?: AttendanceWarning | null
}
const props = withDefaults(defineProps<Props>(), {
  name: '',
  uid: '',
  warning: null,
})
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const router = useRouter()

const tab = ref<'history' | 'month'>('history')
const history = ref<AttendanceHistory | null>(null)
const loading = ref(false)
const failed = ref(false)

async function load(): Promise<void> {
  if (!props.memberId) return
  loading.value = true
  failed.value = false
  try {
    const data = await fetchAttendanceHistory(props.memberId)
    history.value = data
    failed.value = data === null
  } finally {
    loading.value = false
  }
}

watch(() => props.open, (open) => {
  if (!open) return
  tab.value = 'history'
  void load()
})
watch(() => props.memberId, () => { if (props.open) void load() })

const title = computed(() => displayName(props.name || history.value?.name || '') || props.uid || '成员')

const MARK_LABEL: Record<string, string> = { leave: '请假', unexcused: '未请假', none: '未标记' }
const REASON_TONE: Record<string, string> = {
  未参与: 'gray', 混三: 'yellow', 未达标: 'coral', 手动标记: 'purple',
}

const cards = computed(() => {
  const s = history.value?.summary
  return [
    { key: 'absences', label: '累计缺勤', value: s?.absences ?? 0, tone: 'purple', hint: `共 ${s?.totalSessions ?? 0} 期战报` },
    { key: 'approved', label: '已报备请假', value: s?.approvedLeave ?? 0, tone: 'success', hint: '缺勤已报备' },
    { key: 'unexcused', label: '未请假', value: s?.unexcusedLeave ?? 0, tone: 'danger', hint: '缺勤未报备' },
    { key: 'unmarked', label: '未标记', value: s?.unmarkedLeave ?? 0, tone: 'muted', hint: '尚待处理' },
  ]
})

const monthMax = computed(() => Math.max(1, ...(history.value?.byMonth.map((m) => m.absences) ?? [])))

const warningTip = computed(() => {
  const w = props.warning
  if (!w) return '本月暂无缺勤记录'
  const base = `本月缺勤 ${w.leaveCount}/${w.totalSessions} 次（请假 ${w.approvedLeaveCount} 次 / 未请假 ${w.unexcusedLeaveCount} 次 / 未标记 ${w.unmarkedLeaveCount} 次），单周最多 ${w.weeklyLeaveCount} 次（上限 ${w.weeklyThreshold}）`
  return w.level === 'normal'
    ? `${base}，再缺勤 ${Math.max(0, w.threshold - w.leaveCount)} 次达到自动扣分线 ${w.threshold} 次`
    : `${base}，已达扣分线 ${w.threshold} 次；次数过多可能被家族清退`
})

function openReport(record: AttendanceHistory['records'][number]): void {
  if (!record.reportId) return
  emit('update:open', false)
  void router.push({
    name: 'Records',
    query: { report: record.reportId, uid: props.uid || history.value?.uid || '' },
  })
}
</script>

<template>
  <Drawer
    :open="open"
    :width="720"
    :title="`${title} · 出勤档案`"
    @update:open="emit('update:open', $event)"
  >
    <div class="attendance-drawer">
      <div class="attendance-drawer__tabs">
        <button type="button" :class="{ 'is-active': tab === 'history' }" @click="tab = 'history'">累计档案</button>
        <button type="button" :class="{ 'is-active': tab === 'month' }" @click="tab = 'month'">本月预警</button>
      </div>

      <p v-if="loading" class="attendance-drawer__loading">正在加载出勤档案…</p>
      <p v-else-if="failed" class="attendance-drawer__error">出勤档案加载失败，请稍后重试。</p>

      <template v-else-if="tab === 'history'">
        <div class="attendance-drawer__cards">
          <div v-for="card in cards" :key="card.key" class="attendance-drawer__card" :class="`is-${card.tone}`">
            <span class="attendance-drawer__card-label">{{ card.label }}</span>
            <strong class="attendance-drawer__card-value">{{ card.value }}</strong>
            <small class="attendance-drawer__card-hint">{{ card.hint }}</small>
          </div>
        </div>

        <section class="attendance-drawer__section">
          <h4>月度分布</h4>
          <div v-if="!history?.byMonth.length" class="attendance-drawer__empty">暂无战报数据</div>
          <div v-for="m in history?.byMonth ?? []" :key="m.month" class="attendance-drawer__month">
            <span class="attendance-drawer__month-label">{{ m.month }}</span>
            <div class="attendance-drawer__bar">
              <i :style="{ width: `${Math.round((m.absences / monthMax) * 100)}%` }" />
            </div>
            <span class="attendance-drawer__month-value">缺勤 {{ m.absences }}/{{ m.totalSessions }}</span>
          </div>
        </section>

        <section class="attendance-drawer__section">
          <h4>逐次明细</h4>
          <div v-if="!history?.records.length" class="attendance-drawer__empty">系统内暂无该成员的缺勤记录</div>
          <table v-else class="attendance-drawer__table">
            <thead>
              <tr><th>战报日期</th><th>出勤状态</th><th>报备标记</th><th>挑战</th><th>操作</th></tr>
            </thead>
            <tbody>
              <tr v-for="record in history?.records ?? []" :key="`${record.reportId}-${record.friday}`">
                <td class="font-number">{{ record.friday }}</td>
                <td>
                  <span class="attendance-drawer__reason" :class="`is-${REASON_TONE[record.reason] ?? 'gray'}`">
                    {{ record.reason }}
                  </span>
                </td>
                <td>
                  <span class="attendance-drawer__mark" :class="`is-${record.mark}`">
                    {{ MARK_LABEL[record.mark] ?? '未标记' }}
                  </span>
                </td>
                <td class="font-number">{{ record.challenges }}</td>
                <td>
                  <button type="button" class="attendance-drawer__link" :disabled="!record.reportId" @click="openReport(record)">
                    查看战报
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <p class="attendance-drawer__footnote">
          统计范围：系统内战报<span v-if="history?.since">（自 {{ history.since }} 起）</span>。同日重复上传按最新一期计一次；累计档案仅供查阅，不参与扣分与预警等级。
        </p>
      </template>

      <template v-else>
        <div class="attendance-drawer__month-panel" :class="`is-${warning?.level ?? 'normal'}`">
          <div class="attendance-drawer__month-head">
            <span>本月缺勤</span>
            <strong>{{ warning?.leaveCount ?? 0 }}<small> / {{ warning?.totalSessions ?? 0 }} 次</small></strong>
          </div>
          <p>{{ warningTip }}</p>
        </div>
        <div class="attendance-drawer__split">
          <div><span>已报备请假</span><strong>{{ warning?.approvedLeaveCount ?? 0 }} 次</strong></div>
          <div><span>未请假</span><strong>{{ warning?.unexcusedLeaveCount ?? 0 }} 次</strong></div>
          <div><span>未标记</span><strong>{{ warning?.unmarkedLeaveCount ?? 0 }} 次</strong></div>
        </div>
        <p class="attendance-drawer__footnote">
          本月预警按「未参与 + 混三 + 显式标记」口径统计，达到扣分线会触发自动扣分。规则：{{ warning?.ruleName || '请假自动扣分' }}
        </p>
      </template>
    </div>
  </Drawer>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_tokens.scss' as _tokens;

.attendance-drawer {
  font-size: 13px;
  color: _tokens.$text-primary;

  &__tabs {
    display: flex;
    gap: _tokens.$sp-2;
    margin-bottom: _tokens.$sp-5;
    border-bottom: 1px solid _tokens.$border-color;

    button {
      margin-bottom: -1px;
      padding: 8px 16px;
      border: none;
      border-bottom: 2px solid transparent;
      background: transparent;
      color: _tokens.$text-secondary;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;

      &.is-active {
        color: _tokens.$brand-purple;
        border-bottom-color: _tokens.$brand-purple;
      }
    }
  }

  &__loading, &__error {
    padding: _tokens.$sp-8 0;
    text-align: center;
    color: _tokens.$text-muted;
  }
  &__error { color: _tokens.$color-danger; }

  &__cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-3; margin-bottom: _tokens.$sp-5; }
  &__card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: _tokens.$sp-3;
    background: _tokens.$bg-page;
    border: 1px solid _tokens.$border-color;
    border-radius: _tokens.$radius-md;
  }
  &__card-label { color: _tokens.$text-secondary; font-size: 11px; }
  &__card-value { font-family: _tokens.$font-number; font-size: 22px; line-height: 1.2; }
  &__card-hint { color: _tokens.$text-muted; font-size: 10px; }
  &__card.is-purple &__card-value { color: _tokens.$brand-purple; }
  &__card.is-success &__card-value { color: _tokens.$color-success; }
  &__card.is-danger &__card-value { color: _tokens.$color-danger; }
  &__card.is-muted &__card-value { color: _tokens.$text-secondary; }

  &__section { margin-bottom: _tokens.$sp-5; }
  &__section h4 { margin: 0 0 _tokens.$sp-3; font-size: 13px; font-weight: 700; }
  &__month {
    display: grid;
    grid-template-columns: 64px 1fr 92px;
    align-items: center;
    gap: _tokens.$sp-3;
    margin-bottom: _tokens.$sp-2;
    font-size: 12px;
  }
  &__month-label { color: _tokens.$text-secondary; }
  &__month-value { text-align: right; color: _tokens.$text-secondary; font-family: _tokens.$font-number; }
  &__bar {
    height: 8px;
    overflow: hidden;
    background: _tokens.$bg-page;
    border-radius: 999px;
    i { display: block; height: 100%; background: _tokens.$brand-purple; border-radius: 999px; }
  }

  &__table { width: 100%; border-collapse: collapse; font-size: 12px; }
  &__table th { padding: 8px; text-align: left; color: _tokens.$text-muted; font-weight: 500; border-bottom: 1px solid _tokens.$border-color; }
  &__table td { padding: 9px 8px; border-bottom: 1px solid _tokens.$border-color; }
  &__table tr:last-child td { border-bottom: none; }
  &__reason {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    &.is-gray { background: rgba(_tokens.$text-secondary, .1); color: _tokens.$text-secondary; }
    &.is-yellow { background: rgba(_tokens.$brand-yellow, .18); color: #8a6d00; }
    &.is-coral { background: rgba(_tokens.$brand-coral, .12); color: _tokens.$brand-coral; }
    &.is-purple { background: rgba(_tokens.$brand-purple, .1); color: _tokens.$brand-purple; }
  }
  &__mark { font-size: 11px; font-weight: 600; }
  &__mark.is-leave { color: _tokens.$color-success; }
  &__mark.is-unexcused { color: _tokens.$color-danger; }
  &__mark.is-none { color: _tokens.$text-muted; }
  &__link {
    padding: 3px 8px;
    background: rgba(_tokens.$brand-purple, .08);
    color: _tokens.$brand-purple;
    border-radius: _tokens.$radius-sm;
    font-size: 11px;
    cursor: pointer;
    &:disabled { opacity: .4; cursor: not-allowed; }
  }

  &__empty {
    padding: _tokens.$sp-5;
    text-align: center;
    background: _tokens.$bg-page;
    border-radius: _tokens.$radius-md;
    color: _tokens.$text-muted;
    font-size: 12px;
  }
  &__footnote { margin: _tokens.$sp-4 0 0; color: _tokens.$text-muted; font-size: 11px; line-height: 1.6; }

  &__month-panel { padding: _tokens.$sp-4; background: _tokens.$bg-page; border-radius: _tokens.$radius-md; }
  &__month-head { display: flex; align-items: baseline; justify-content: space-between; }
  &__month-head strong { font-family: _tokens.$font-number; font-size: 26px; color: _tokens.$brand-purple; }
  &__month-head small { font-size: 12px; color: _tokens.$text-muted; font-weight: 400; }
  &__month-panel p { margin: _tokens.$sp-2 0 0; color: _tokens.$text-secondary; font-size: 12px; line-height: 1.7; }
  &__month-panel.is-warning &__month-head strong { color: #8a6d00; }
  &__month-panel.is-danger &__month-head strong { color: _tokens.$color-danger; }
  &__split {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: _tokens.$sp-3;
    margin-top: _tokens.$sp-4;
    > div { display: flex; flex-direction: column; gap: 4px; padding: _tokens.$sp-3; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; }
    span { color: _tokens.$text-muted; font-size: 11px; }
    strong { font-family: _tokens.$font-number; font-size: 18px; }
  }
}
</style>
