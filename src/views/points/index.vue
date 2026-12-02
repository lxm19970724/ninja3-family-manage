<script setup lang="ts">
/** 积分管理：成员积分列表（弹窗内选人批量处理 + 待审核徽标）+ 积分处理 + 单成员积分详情时间轴 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { InputNumber, Input, Modal, Select, Timeline, Badge, Button, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession, can, ROLE_LABEL } from '@/stores/session'
import { adjustPoints } from '@/services/points'
import { loadManageApplications, loadManageItems } from '@/services/pointApply'
import { loadDeductItems } from '@/services/pointDeduct'
import type { PointApplication, PointApplyItem, PointDeductItem, PointLedger, PointRule } from '@/types'

const demo = useDemo()
const session = useSession()
const router = useRouter()
const canManage = computed(() => can('points', session))

/** 流水里的操作人账号 → 昵称 + 职位（家族身份），与成员变动页口径一致 */
function displayOperator(account: string): string {
  if (!account) return account
  const member = demo.members.find((m) => m.account === account)
  if (member) {
    const name = member.nameDisplay || member.name
    return member.title ? `${name}（${member.title}）` : name
  }
  if (session.account === account) {
    const name = session.name || account
    const position = session.identity || ROLE_LABEL[session.role]
    return position ? `${name}（${position}）` : name
  }
  return account
}

// ---- 批量 / 单成员积分处理 ----
const adjustOpen = ref(false)
/** batch：弹窗内自行选择成员（默认全选在家族成员）；single：列表行内单人处理 */
const adjustMode = ref<'batch' | 'single'>('batch')
const adjustTargetIds = ref<string[]>([])
const adjustSingleId = ref('')
const adjustKeyword = ref('')
const adjustDirection = ref<'add' | 'deduct'>('add')
const adjustAmount = ref(50)
const adjustReason = ref('')
/** 生效中的加分项/减分项，供积分处理弹窗下拉选择 */
const applyItems = ref<PointApplyItem[]>([])
const deductItems = ref<PointDeductItem[]>([])
const adjustItemId = ref<string | undefined>(undefined)

/** 在家族成员：批量积分处理的可选范围（按可用积分降序） */
const activeMembers = computed(() => demo.members
  .filter((m) => m.status === 'active')
  .sort((a, b) => b.points - a.points || (a.nameDisplay || a.name).localeCompare(b.nameDisplay || b.name, 'zh-CN')))
const activeMemberIds = computed(() => activeMembers.value.map((m) => m.id))
const adjustCandidates = computed(() => {
  const keyword = adjustKeyword.value.trim().toLowerCase()
  if (!keyword) return activeMembers.value
  return activeMembers.value.filter((m) =>
    (m.nameDisplay || m.name).toLowerCase().includes(keyword) || m.account.toLowerCase().includes(keyword))
})
const allActiveSelected = computed(() => activeMemberIds.value.length > 0
  && activeMemberIds.value.every((id) => adjustTargetIds.value.includes(id)))
const adjustSingleMember = computed(() => demo.members.find((m) => m.id === adjustSingleId.value))

function selectAllActive(): void {
  adjustTargetIds.value = [...activeMemberIds.value]
}
function clearAdjustTargets(): void {
  adjustTargetIds.value = []
}
function toggleAdjustTarget(id: string, event: Event): void {
  const checked = (event.target as HTMLInputElement).checked
  adjustTargetIds.value = checked
    ? [...new Set([...adjustTargetIds.value, id])]
    : adjustTargetIds.value.filter((entry) => entry !== id)
}

const adjustRuleItems = computed(() => adjustDirection.value === 'add' ? applyItems.value : deductItems.value)
watch(adjustDirection, () => {
  adjustItemId.value = undefined
  adjustAmount.value = 50
  adjustReason.value = ''
})
watch(adjustItemId, (id) => {
  const item = adjustRuleItems.value.find((entry) => entry.id === id)
  if (!item) return
  adjustAmount.value = Math.abs(item.points) || 1
  adjustReason.value = item.description ? `${item.name}（${item.description}）` : item.name
})
/** 操作摘要：提交前明确「对几人加/扣多少分」，与真正写入的值同源 */
const adjustSummary = computed(() => {
  const value = Number(adjustAmount.value)
  const isAdd = adjustDirection.value === 'add'
  return {
    isAdd,
    verb: isAdd ? '加' : '扣',
    sign: isAdd ? '+' : '−',
    count: adjustTargetIds.value.length,
    value: Number.isFinite(value) ? value : 0,
  }
})

// ---- 成员积分详情 ----
const detailOpen = ref(false)
const detailMemberId = ref('')

// ---- 加分申请待审徽标（审批统一在「审批管理」页处理） ----
const applications = ref<PointApplication[]>([])
async function refreshApplications(): Promise<void> {
  applications.value = await loadManageApplications('pending')
}
onMounted(async () => {
  await refreshApplications()
  await nextTick()
  fitPageSize()
  if (panelRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => fitPageSize())
    resizeObserver.observe(panelRef.value)
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())

/** UID → 待审核次数 */
const pendingByUid = computed(() => {
  const map = new Map<string, number>()
  applications.value.forEach((a) => {
    const member = demo.members.find((m) => m.id === a.memberId)
    if (!member) return
    map.set(member.account, (map.get(member.account) ?? 0) + 1)
  })
  return map
})

/** 点击待审核徽标，跳转审批管理页并定位到该成员的首条加分申请 */
function openReview(uid: string): void {
  const member = demo.members.find((m) => m.account === uid)
  const app = applications.value.find((a) => !member || a.memberId === member.id)
  void router.push({ path: '/approvals', query: { type: 'point', ...(app ? { focus: app.id } : {}) } })
}

// ---- 成员积分列表 ----
const memberColumns: DataTableColumn[] = [
  { title: '成员', dataIndex: 'name', width: 170 },
  { title: 'UID', dataIndex: 'account', width: 130 },
  { title: '可用积分', dataIndex: 'points', width: 120 },
  { title: '待审核', dataIndex: 'pending', width: 110 },
  { title: '操作', dataIndex: 'action', width: 150 },
]
const memberRows = computed<Record<string, unknown>[]>(() => demo.members
  .map((m) => ({
    id: m.id,
    name: m.nameDisplay || m.name,
    avatar: m.avatar ?? '',
    account: m.account,
    points: m.points,
    pending: pendingByUid.value.get(m.account) ?? 0,
  }))
  .sort((a, b) => Number(b.points) - Number(a.points) || String(a.name).localeCompare(String(b.name), 'zh-CN')))

/** 表格区高度固定（由视口决定），每页条数按实际可用高度自适应，避免留白与滚动条 */
const panelRef = ref<HTMLElement | null>(null)
const pageSize = ref(8)
let resizeObserver: ResizeObserver | null = null

function fitPageSize(): void {
  const el = panelRef.value
  if (!el) return
  const style = getComputedStyle(el)
  const padding = parseFloat(style.paddingTop || '0') + parseFloat(style.paddingBottom || '0')
  const heightOf = (selector: string): number => el.querySelector(selector)?.getBoundingClientRect().height ?? 0
  const toolbar = heightOf('.points__toolbar')
  const thead = heightOf('.ant-table-thead')
  const pagination = heightOf('.ant-pagination')
  const row = heightOf('.ant-table-tbody tr') || 42
  // 工具栏 h2 下边距 16px + 分页上边距 12px
  const available = el.clientHeight - padding - toolbar - thead - pagination - 28
  const next = Math.max(3, Math.min(20, Math.floor(available / row)))
  if (next !== pageSize.value) pageSize.value = next
}

/** 打开积分处理弹窗：批量默认全选在家族成员，单成员模式沿用行内目标 */
async function openAdjustModal(mode: 'batch' | 'single', ids: string[] = []): Promise<void> {
  const targets = [...new Set(ids.filter(Boolean))]
  if (mode === 'batch' && !activeMemberIds.value.length) {
    message.warning('当前没有在家族成员')
    return
  }
  if (mode === 'single' && !targets.length) {
    message.warning('未找到该成员')
    return
  }
  const [apply, deduct] = await Promise.all([loadManageItems(true), loadDeductItems(true)])
  applyItems.value = apply
  deductItems.value = deduct
  adjustMode.value = mode
  adjustSingleId.value = mode === 'single' ? targets[0] : ''
  adjustTargetIds.value = mode === 'batch' ? [...activeMemberIds.value] : targets
  adjustKeyword.value = ''
  adjustDirection.value = 'add'
  adjustItemId.value = undefined
  adjustAmount.value = 50
  adjustReason.value = ''
  adjustOpen.value = true
}

async function submitAdjust(): Promise<void> {
  if (!adjustTargetIds.value.length) {
    message.warning('请至少选择 1 名成员')
    return
  }
  const value = Number(adjustAmount.value)
  if (!Number.isInteger(value) || value <= 0 || value > 1000) {
    message.warning('请输入 1–1000 之间的积分值')
    return
  }
  // 提示文案必须与真正写入的正负值同源，避免「实际扣分却提示加分」
  const signedAmount = adjustDirection.value === 'add' ? value : -value
  const actionLabel = signedAmount >= 0 ? '加' : '扣'
  const defaultReason = `${adjustTargetIds.value.length > 1 ? '批量' : '单成员'}${actionLabel}分`
  const reason = adjustReason.value.trim() || defaultReason
  const count = await adjustPoints(adjustTargetIds.value, signedAmount, reason, session.account || '演示管理员')
  if (count) {
    message.success(`已对 ${count} 名成员${actionLabel} ${value} 分${reason ? `（${reason}）` : ''}`)
    adjustOpen.value = false
    adjustItemId.value = undefined
  } else {
    message.error('调整未生效：请检查权限、成员选择与变动值')
  }
}

/** 单成员详情：查看该成员积分变更记录 */
const detailMember = computed(() => demo.members.find((m) => m.id === detailMemberId.value))
const detailEntries = computed(() => [...demo.ledger]
  .filter((item) => item.memberId === detailMemberId.value)
  .sort((a, b) => b.time.localeCompare(a.time))
  .map((item) => ({ ...item, rule: ruleOfEntry(item) })))
const LEDGER_TYPE_LABEL: Record<string, string> = {
  rule: '战报结算', auto: '深渊自动加分', apply: '申请加分', manual: '手动调整', redeem: '兑换扣减', refund: '积分退回', init: '初始积分', deduct: '扣分登记', appeal: '申诉返还',
}
/** 自动加分流水的事由里带规则名，回查当前规则以便点击定位到「积分规则」页 */
function ruleOfEntry(entry: PointLedger): PointRule | undefined {
  if (String(entry.type) !== 'auto') return undefined
  const reason = String(entry.reason ?? '')
  return demo.tenant.rules.find((rule) => rule.name && reason.includes(rule.name))
}
function openRule(rule: PointRule): void {
  detailOpen.value = false
  void router.push({ path: '/rules', query: { focus: rule.id } })
}
function openMemberDetail(id: string): void {
  detailMemberId.value = id
  detailOpen.value = true
}

</script>

<template>
  <main class="points">
    <PageHeader title="积分管理" eyebrow="POINTS" />

    <section ref="panelRef" class="points__panel">
      <div class="points__toolbar">
        <h2>成员积分列表</h2>
        <div class="points__toolbar-right">
          <button type="button" class="points__submit" @click="openAdjustModal('batch')">批量积分处理</button>
        </div>
      </div>
      <DataTable :columns="memberColumns" :rows="memberRows" search-placeholder="搜索成员 / UID" :page-size="pageSize">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <span class="points__member">
              <AvatarBubble :name="String(record.name)" :avatar="String(record.avatar ?? '')" :size="26" />
              <span>{{ record.name }}</span>
            </span>
          </template>
          <template v-else-if="column.dataIndex === 'points'">
            <strong class="font-number" :class="Number(record.points) >= 0 ? 'points__plus' : 'points__minus'">
              {{ record.points }}
            </strong>
          </template>
          <template v-else-if="column.dataIndex === 'pending'">
            <Badge v-if="Number(record.pending) > 0" :count="Number(record.pending)" :offset="[14, -6]">
              <Button size="small" type="primary" danger @click="openReview(String(record.account))">待审核</Button>
            </Badge>
            <span v-else class="points__muted">—</span>
          </template>
          <template v-else-if="column.dataIndex === 'action'">
            <div class="points__row-actions">
              <button type="button" class="is-detail" @click="openMemberDetail(String(record.id))">详情</button>
              <button v-if="canManage" type="button" class="is-primary"
                @click="openAdjustModal('single', [String(record.id)])">积分处理</button>
            </div>
          </template>
        </template>
      </DataTable>
    </section>

    <Modal v-model:open="adjustOpen" :width="720"
      :title="adjustMode === 'batch' ? `批量积分处理（已选 ${adjustTargetIds.length} 人）` : `成员积分处理 · ${adjustSingleMember?.nameDisplay ?? adjustSingleMember?.name ?? ''}`"
      ok-text="确认处理" @ok="submitAdjust">
      <div v-if="adjustMode === 'batch'" class="points__picker">
        <div class="points__picker-head">
          <strong>选择处理成员</strong>
          <div class="points__picker-actions">
            <span class="points__picker-count">已选 {{ adjustTargetIds.length }} / 在家族 {{ activeMembers.length }} 人</span>
            <button type="button" :disabled="allActiveSelected" @click="selectAllActive">全选在家族成员</button>
            <button type="button" :disabled="!adjustTargetIds.length" @click="clearAdjustTargets">清空</button>
          </div>
        </div>
        <Input v-model:value="adjustKeyword" placeholder="搜索昵称 / UID" allow-clear class="points__picker-search" />
        <div class="points__member-list">
          <label v-for="member in adjustCandidates" :key="member.id" class="points__member-option">
            <input type="checkbox" :checked="adjustTargetIds.includes(member.id)"
              @change="toggleAdjustTarget(member.id, $event)" />
            <AvatarBubble :name="member.nameDisplay || member.name" :avatar="member.avatar ?? ''" :size="24" />
            <span class="points__member-name">{{ member.nameDisplay || member.name }}</span>
            <span class="points__member-uid">{{ member.account }}</span>
            <strong class="points__member-points">{{ member.points }} 分</strong>
          </label>
          <p v-if="!adjustCandidates.length" class="points__hint">没有匹配的在家族成员</p>
        </div>
        <p class="points__picker-tip">默认已全选在家族成员；可清空后只勾选需要处理的成员。</p>
      </div>
      <div v-else class="points__single-target">
        <AvatarBubble :name="adjustSingleMember?.nameDisplay ?? adjustSingleMember?.name ?? ''"
          :avatar="adjustSingleMember?.avatar ?? ''" :size="28" />
        <strong>{{ adjustSingleMember?.nameDisplay ?? adjustSingleMember?.name }}</strong>
        <span>UID {{ adjustSingleMember?.account }}</span>
        <span class="points__member-points">{{ adjustSingleMember?.points ?? 0 }} 分</span>
      </div>
      <p class="points__hint">可下拉选择积分规则中的加分项 / 减分项自动带入分值与事由，也可手动填写；确认后立即生效并写入积分变更记录。</p>
      <div class="points__direction">
        <button type="button" :class="{ 'is-active': adjustDirection === 'add' }"
          @click="adjustDirection = 'add'">加分</button>
        <button type="button" :class="{ 'is-active': adjustDirection === 'deduct' }"
          @click="adjustDirection = 'deduct'">扣分</button>
      </div>
      <label class="points__field"><span>积分项（可选）</span>
        <Select v-model:value="adjustItemId" :placeholder="adjustDirection === 'add' ? '选择加分项' : '选择减分项'" allow-clear
          show-search option-filter-prop="label" style="width:100%">
          <Select.Option v-for="item in adjustRuleItems" :key="item.id" :value="item.id" :label="item.name">
            {{ item.name }} · {{ adjustDirection === 'add' ? '+' : '-' }}{{ Math.abs(item.points) }} 分
          </Select.Option>
        </Select>
      </label>
      <p v-if="!adjustRuleItems.length" class="points__hint">
        当前无启用的{{ adjustDirection === 'add' ? '加分项' : '减分项' }}，可手动填写分值与事由，或到「积分规则」页配置。
      </p>
      <label class="points__field"><span>积分值</span>
        <InputNumber v-model:value="adjustAmount" :min="1" :max="1000" style="width:100%" addon-after="分" />
      </label>
      <label class="points__field"><span>事由（选填）</span>
        <Input v-model:value="adjustReason" placeholder="填写加分/扣分事由" />
      </label>
      <div class="points__summary" :class="adjustSummary.isAdd ? 'is-add' : 'is-deduct'">
        <span class="points__summary-label">操作预览</span>
        对 <strong>{{ adjustSummary.count }}</strong> 名成员
        <strong>{{ adjustSummary.verb }} {{ adjustSummary.value }} 分</strong>
        <span class="points__summary-sign">{{ adjustSummary.sign }}{{ adjustSummary.value }}</span>
      </div>
    </Modal>

    <Modal v-model:open="detailOpen" :title="`${detailMember?.nameDisplay ?? detailMember?.name ?? '成员'} · 积分详情`"
      :footer="null" :width="760">
      <p class="points__hint">当前可用 {{ detailMember?.points ?? 0 }} 分</p>
      <div class="points__detail-list">
        <Timeline mode="alternate">
          <Timeline.Item v-for="entry in detailEntries" :key="entry.id"
            :position="Number(entry.amount) < 0 ? 'right' : 'left'">
            <template #dot>
              <span class="points__detail-dot" :class="Number(entry.amount) >= 0 ? 'is-plus' : 'is-minus'">
                {{ Number(entry.amount) >= 0 ? '+' : '−' }}
              </span>
            </template>
            <div class="points__detail-body">
              <p class="points__detail-meta">
                <strong>{{ LEDGER_TYPE_LABEL[String(entry.type)] ?? entry.type }}</strong>
                <template v-if="entry.rule">
                  · <button type="button" class="points__rule-link" @click="openRule(entry.rule!)">{{ entry.rule.name }}</button>
                </template>
                &emsp;{{ displayOperator(entry.operator) }} · {{ entry.time }}&emsp;
              </p>
              <p class="points__detail-amount font-number"
                :class="Number(entry.amount) >= 0 ? 'points__plus' : 'points__minus'">
                {{ Number(entry.amount) >= 0 ? '+' : '' }}{{ entry.amount }} 分
              </p>
              <p class="points__detail-reason">{{ entry.reason }}</p>
            </div>
          </Timeline.Item>
        </Timeline>
        <p v-if="!detailEntries.length" class="points__hint">暂无积分变更记录。</p>
      </div>
    </Modal>

  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;

.points {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  :deep(.page-header) { flex-shrink: 0; }

  &__panel {
    @include _mixins.card;
    display: flex; flex-direction: column; flex: 1; min-height: 0;
    padding: _tokens.$sp-4;

    h2 {
      font-family: _tokens.$font-title;
      font-size: 16px;
      margin-bottom: _tokens.$sp-4;
    }

    // 表格区撑满卡片剩余高度：翻页不跳动，页面与表格都不出滚动条
    :deep(.data-table),
    :deep(.ant-table-wrapper),
    :deep(.ant-spin-nested-loading),
    :deep(.ant-spin-container),
    :deep(.ant-table),
    :deep(.ant-table-container) { display: flex; flex-direction: column; flex: 1; min-height: 0; }
    :deep(.ant-table-content) { flex: 1; min-height: 0; }
    :deep(.ant-table-thead > tr > th) { padding: 8px _tokens.$sp-3; }
    :deep(.ant-table-tbody > tr > td) { padding: 8px _tokens.$sp-3; }
    :deep(.ant-pagination) { margin: _tokens.$sp-3 0 0; flex-shrink: 0; }
  }

  &__member { display: inline-flex; align-items: center; gap: #{_tokens.$sp-2}; }

  &__submit {
    padding: 8px 16px;
    border-radius: _tokens.$radius-md;
    font-size: 12px;
    background: _tokens.$brand-purple;
    color: _tokens.$text-inverse;

    &:disabled {
      opacity: .45;
      cursor: not-allowed;
    }
  }

  &__toolbar-right {
    @include _mixins.flex-center;
    gap: _tokens.$sp-3;
  }

  &__hint {
    margin: _tokens.$sp-2 0 _tokens.$sp-3;
    color: _tokens.$text-muted;
    font-size: 11px;
  }

  &__toolbar {
    @include _mixins.flex-between;
  }

  &__picker {
    padding: _tokens.$sp-3;
    border: 1px solid _tokens.$border-color;
    border-radius: _tokens.$radius-md;
    background: _tokens.$bg-page;
  }

  &__picker-head {
    @include _mixins.flex-between;
    margin-bottom: _tokens.$sp-2;
    font-size: 12px;

    strong { color: _tokens.$text-primary; }
  }

  &__picker-actions {
    @include _mixins.flex-center;
    gap: _tokens.$sp-2;

    button {
      padding: 3px 8px;
      border: 1px solid rgba(_tokens.$brand-purple, .28);
      border-radius: _tokens.$radius-sm;
      background: _tokens.$card-white;
      color: _tokens.$brand-purple;
      font-size: 11px;
      cursor: pointer;

      &:disabled { opacity: .45; cursor: not-allowed; }
    }
  }

  &__picker-count {
    color: _tokens.$text-secondary;
    font-size: 11px;
  }

  &__picker-search { max-width: 100%; }

  &__member-list {
    display: grid;
    gap: _tokens.$sp-1;
    max-height: 216px;
    margin-top: _tokens.$sp-2;
    padding-right: _tokens.$sp-1;
    overflow-y: auto;
  }

  &__member-option {
    @include _mixins.flex-center;
    gap: _tokens.$sp-2;
    padding: 5px _tokens.$sp-2;
    border-radius: _tokens.$radius-sm;
    background: _tokens.$card-white;
    font-size: 12px;
    cursor: pointer;

    &:hover { background: rgba(_tokens.$brand-purple, .06); }
    input { accent-color: _tokens.$brand-purple; cursor: pointer; }
  }

  &__member-name { color: _tokens.$text-primary; }
  &__member-uid { color: _tokens.$text-muted; font-size: 10px; margin-left: auto; }
  &__member-points { min-width: 52px; text-align: right; color: _tokens.$brand-purple; font-size: 11px; }

  &__picker-tip {
    margin: _tokens.$sp-2 0 0;
    color: _tokens.$text-muted;
    font-size: 10px;
  }

  &__single-target {
    @include _mixins.flex-center;
    gap: _tokens.$sp-2;
    margin-bottom: _tokens.$sp-4;
    padding: _tokens.$sp-3;
    border: 1px solid _tokens.$border-color;
    border-radius: _tokens.$radius-md;
    background: _tokens.$bg-page;
    font-size: 12px;

    span { color: _tokens.$text-muted; font-size: 11px; }
  }

  &__plus {
    color: _tokens.$color-success;
  }

  &__minus {
    color: _tokens.$color-danger;
  }

  &__muted {
    color: _tokens.$text-muted;
  }

  &__row-actions {
    display: flex;
    gap: _tokens.$sp-2;

    button {
      padding: 4px 10px;
      border-radius: _tokens.$radius-sm;
      background: _tokens.$bg-page;
      color: _tokens.$text-secondary;
      font-size: 11px;

      &.is-detail {
        border: 1px solid rgba(_tokens.$brand-purple, .28);
        background: _tokens.$card-white;
        color: _tokens.$brand-purple;
        &:hover { background: rgba(_tokens.$brand-purple, .08); }
      }

      &.is-primary {
        background: _tokens.$brand-purple;
        color: _tokens.$text-inverse;
        &:hover { opacity: .88; }
      }
    }
  }

  &__rule-link {
    padding: 0; border: none; background: none;
    color: _tokens.$brand-purple; font-size: 11px;
    text-decoration: underline; cursor: pointer;
  }

  &__direction {
    display: flex;
    gap: _tokens.$sp-2;
    margin-bottom: _tokens.$sp-4;

    button {
      flex: 1;
      padding: 9px;
      border: 1px solid _tokens.$border-color;
      border-radius: _tokens.$radius-md;
      color: _tokens.$text-secondary;
      font-size: 12px;

      &.is-active {
        border-color: _tokens.$brand-purple;
        background: rgba(_tokens.$brand-purple, .1);
        color: _tokens.$brand-purple;
      }
    }
  }

  &__summary {
    @include _mixins.flex-center;
    gap: 4px;
    flex-wrap: wrap;
    padding: 10px 14px;
    border-radius: _tokens.$radius-md;
    font-size: 12px;
    color: _tokens.$text-secondary;
    background: rgba(_tokens.$brand-purple, .06);
    border: 1px solid rgba(_tokens.$brand-purple, .14);

    strong { color: _tokens.$brand-purple; }
    &-label { margin-right: _tokens.$sp-2; color: _tokens.$text-muted; font-size: 11px; }
    &-sign {
      margin-left: auto;
      font-family: _tokens.$font-number;
      font-size: 16px;
      font-weight: 700;
      color: _tokens.$brand-purple;
    }
    &.is-deduct {
      background: rgba(_tokens.$color-danger, .06);
      border-color: rgba(_tokens.$color-danger, .16);
      strong, &-sign { color: _tokens.$color-danger; }
    }
  }

  &__detail-list {
    max-height: 420px;
    overflow-y: auto;
    overflow-x: hidden;
    padding: _tokens.$sp-4 _tokens.$sp-2 0;
  }

  &__detail-dot {
    @include _mixins.flex-center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    font-size: 12px;
    font-weight: 700;
    color: #fff;
    background: _tokens.$color-success;

    &.is-minus {
      background: _tokens.$color-danger;
    }
  }

  &__detail-body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    word-break: break-word;
  }

  &__detail-meta {
    color: _tokens.$text-secondary;
    font-size: 11px;

    strong {
      color: _tokens.$text-primary;
      font-size: 12px;
    }
  }

  &__detail-amount {
    font-size: 12px;
    font-weight: 600;
  }

  &__detail-reason {
    color: _tokens.$text-muted;
    font-size: 10px;
    word-break: break-word;
  }

  &__field {
    display: block;
    margin-bottom: _tokens.$sp-4;

    span {
      display: block;
      margin-bottom: _tokens.$sp-2;
      font-size: 12px;
      color: _tokens.$text-secondary;
    }
  }

}
</style>
