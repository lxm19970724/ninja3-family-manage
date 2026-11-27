<script setup lang="ts">
/** 积分管理：成员积分列表（勾选批量操作 + 待审核徽标）+ 积分处理 + 单成员积分详情时间轴 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { InputNumber, Input, Modal, Select, Timeline, Badge, Button, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession, can, ROLE_LABEL } from '@/stores/session'
import { adjustPoints } from '@/services/points'
import { loadManageApplications, loadManageItems } from '@/services/pointApply'
import { loadDeductItems } from '@/services/pointDeduct'
import type { PointApplication, PointApplyItem, PointDeductItem } from '@/types'

const demo = useDemo()
const session = useSession()
const router = useRouter()
const selected = ref<string[]>([])
/** 跨页选择范围：表格搜索过滤后的全部成员 key（不受分页影响） */
const selectableKeys = ref<string[]>([])
const allSelected = computed(() => selectableKeys.value.length > 0 && selectableKeys.value.every((key) => selected.value.includes(key)))
const canManage = computed(() => can('points', session))

/** 跨页全选 / 清空：与表头「选本页」共存，操作范围为当前搜索结果 */
function selectAllPages(): void {
  selected.value = [...new Set([...selected.value, ...selectableKeys.value])]
}
function clearSelection(): void {
  selected.value = []
}

/** 流水里的操作人账号 → 昵称 + 职位（家族称号），与成员变动页口径一致 */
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
const adjustTargetIds = ref<string[]>([])
const adjustDirection = ref<'add' | 'deduct'>('add')
const adjustAmount = ref(50)
const adjustReason = ref('')
/** 生效中的加分项/减分项，供积分处理弹窗下拉选择 */
const applyItems = ref<PointApplyItem[]>([])
const deductItems = ref<PointDeductItem[]>([])
const adjustItemId = ref<string | undefined>(undefined)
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

// ---- 成员积分详情 ----
const detailOpen = ref(false)
const detailMemberId = ref('')

// ---- 加分申请待审徽标（审批统一在「审批管理」页处理） ----
const applications = ref<PointApplication[]>([])
async function refreshApplications(): Promise<void> {
  applications.value = await loadManageApplications('pending')
}
onMounted(() => { void refreshApplications() })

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
  { title: '可用积分', dataIndex: 'points', width: 100 },
  { title: '冻结积分', dataIndex: 'frozen', width: 100 },
  { title: '待审核', dataIndex: 'pending', width: 110 },
  { title: '操作', dataIndex: 'action', width: 150 },
]
const memberRows = computed<Record<string, unknown>[]>(() => demo.members.map((m) => ({
  id: m.id,
  name: m.nameDisplay || m.name,
  account: m.account,
  points: m.points,
  frozen: m.frozen,
  pending: pendingByUid.value.get(m.account) ?? 0,
})))

/** 打开积分处理弹窗：传入成员 ID 列表，批量或单成员共用 */
async function openAdjustModal(ids: string[]): Promise<void> {
  const targets = [...new Set(ids.filter(Boolean))]
  if (!targets.length) { message.warning('请先勾选成员'); return }
  const [apply, deduct] = await Promise.all([loadManageItems(true), loadDeductItems(true)])
  applyItems.value = apply
  deductItems.value = deduct
  adjustTargetIds.value = targets
  adjustDirection.value = 'add'
  adjustItemId.value = undefined
  adjustAmount.value = 50
  adjustReason.value = ''
  adjustOpen.value = true
}

async function submitAdjust(): Promise<void> {
  const value = Number(adjustAmount.value)
  if (!Number.isInteger(value) || value <= 0 || value > 1000) {
    message.warning('请输入 1–1000 之间的积分值')
    return
  }
  const signedAmount = adjustDirection.value === 'add' ? value : -value
  const defaultReason = `${adjustTargetIds.value.length > 1 ? '批量' : '单成员'}${adjustDirection.value === 'add' ? '加分' : '扣分'}`
  const reason = adjustReason.value.trim() || defaultReason
  const count = await adjustPoints(adjustTargetIds.value, signedAmount, reason, session.account || '演示管理员')
  if (count) {
    message.success(`已对 ${count} 名成员${adjustDirection.value === 'add' ? '加' : '扣'} ${value} 分`)
    adjustOpen.value = false
    adjustItemId.value = undefined
    selected.value = selected.value.filter((id) => !adjustTargetIds.value.includes(id))
  } else {
    message.error('调整未生效：请检查权限、成员选择与变动值')
  }
}

/** 单成员详情：查看该成员积分变更记录 */
const detailMember = computed(() => demo.members.find((m) => m.id === detailMemberId.value))
const detailEntries = computed(() => [...demo.ledger]
  .filter((item) => item.memberId === detailMemberId.value)
  .sort((a, b) => b.time.localeCompare(a.time)))
const LEDGER_TYPE_LABEL: Record<string, string> = {
  rule: '战报结算', manual: '手动调整', redeem: '兑换扣减', refund: '积分退回', init: '初始积分', deduct: '扣分登记', appeal: '申诉返还',
}
function openMemberDetail(id: string): void {
  detailMemberId.value = id
  detailOpen.value = true
}

</script>

<template>
  <main class="points">
    <PageHeader title="积分管理" eyebrow="POINTS" />

    <section class="points__panel">
      <div class="points__toolbar">
        <h2>成员积分列表</h2>
        <div class="points__toolbar-right">
          <span class="points__selected">已选 {{ selected.length }} 人</span>
          <button v-if="!allSelected" type="button" class="points__link" @click="selectAllPages">
            选择全部 {{ selectableKeys.length }} 人
          </button>
          <button v-if="selected.length" type="button" class="points__link" @click="clearSelection">清空选择</button>
          <button type="button" class="points__submit" @click="openAdjustModal(selected)">批量积分处理</button>
        </div>
      </div>
      <DataTable :columns="memberColumns" :rows="memberRows" search-placeholder="搜索成员 / UID" :page-size="12" selectable
        v-model:selected-row-keys="selected" @update:filtered-row-keys="selectableKeys = $event.map(String)">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <span>{{ record.name }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'points'">
            <strong class="font-number" :class="Number(record.points) >= 0 ? 'points__plus' : 'points__minus'">
              {{ Number(record.points) > 0 ? '+' : '' }}{{ record.points }}
            </strong>
          </template>
          <template v-else-if="column.dataIndex === 'frozen'">
            <span class="font-number points__minus">{{ record.frozen }}</span>
          </template>
          <template v-else-if="column.dataIndex === 'pending'">
            <Badge v-if="Number(record.pending) > 0" :count="Number(record.pending)" :offset="[14, -6]">
              <Button size="small" type="primary" danger @click="openReview(String(record.account))">待审核</Button>
            </Badge>
            <span v-else class="points__muted">—</span>
          </template>
          <template v-else-if="column.dataIndex === 'action'">
            <div class="points__row-actions">
              <button type="button" @click="openMemberDetail(String(record.id))">详情</button>
              <button v-if="canManage" type="button" class="is-primary"
                @click="openAdjustModal([String(record.id)])">积分处理</button>
            </div>
          </template>
        </template>
      </DataTable>
    </section>

    <Modal v-model:open="adjustOpen"
      :title="adjustTargetIds.length > 1 ? `批量积分处理（${adjustTargetIds.length} 人）` : '成员积分处理'" ok-text="确认处理"
      @ok="submitAdjust">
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
    </Modal>

    <Modal v-model:open="detailOpen" :title="`${detailMember?.nameDisplay ?? detailMember?.name ?? '成员'} · 积分详情`"
      :footer="null" :width="760">
      <p class="points__hint">当前可用 {{ detailMember?.points ?? 0 }} 分 · 冻结 {{ detailMember?.frozen ?? 0 }} 分</p>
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
                <template v-if="Number(entry.amount) >= 0"><strong>{{ LEDGER_TYPE_LABEL[String(entry.type)] ??
                    entry.type }}</strong>&emsp;</template>
                {{ displayOperator(entry.operator) }} · {{ entry.time }}&emsp;
                <template v-if="Number(entry.amount) < 0"> <strong>{{ LEDGER_TYPE_LABEL[String(entry.type)] ??
                    entry.type }}</strong></template>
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
  &__panel {
    @include _mixins.card;
    padding: _tokens.$sp-5;
    margin-bottom: _tokens.$sp-4;

    h2 {
      font-family: _tokens.$font-title;
      font-size: 16px;
      margin-bottom: _tokens.$sp-4;
    }
  }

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

  &__selected {
    color: _tokens.$brand-purple;
    font-size: 12px;
  }

  &__link {
    padding: 0;
    border: none;
    background: none;
    color: _tokens.$brand-purple;
    font-size: 12px;
    text-decoration: underline;
    cursor: pointer;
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

      &.is-primary {
        background: rgba(_tokens.$brand-purple, .1);
        color: _tokens.$brand-purple;
      }
    }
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

  &__app-tabs {
    display: flex;
    gap: _tokens.$sp-2;
    margin-bottom: _tokens.$sp-4;

    button {
      padding: 6px 14px;
      border-radius: _tokens.$radius-pill;
      background: _tokens.$bg-page;
      color: _tokens.$text-secondary;
      font-size: 12px;

      &.is-active {
        background: _tokens.$brand-purple;
        color: _tokens.$text-inverse;
      }
    }
  }

  &__apps {
    display: grid;
    gap: _tokens.$sp-3;
  }

  &__app {
    padding: _tokens.$sp-4;
    border: 1px solid _tokens.$border-color;
    border-radius: _tokens.$radius-md;

    &.is-focused {
      border-color: _tokens.$brand-purple;
      box-shadow: 0 0 0 3px rgba(_tokens.$brand-purple, .12);
    }
  }

  &__app-head {
    @include _mixins.flex-between;

    div {
      @include _mixins.flex-center;
      justify-content: flex-start;
      gap: _tokens.$sp-2;
    }

    strong {
      font-size: 13px;
    }
  }

  &__app-points {
    color: _tokens.$brand-purple;
    font-size: 12px;
    font-weight: 600;
  }

  &__deduct-points {
    color: _tokens.$color-danger;
    font-size: 12px;
    font-weight: 600;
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

  &__app-member {
    color: _tokens.$text-muted;
    font-size: 11px;
  }

  &__app-meta {
    margin-top: _tokens.$sp-2;
    color: _tokens.$text-secondary;
    font-size: 11px;
  }

  &__app-actions {
    margin-top: _tokens.$sp-3;
    display: flex;
    gap: _tokens.$sp-2;

    button {
      padding: 4px 12px;
      border-radius: _tokens.$radius-sm;
      background: rgba(_tokens.$brand-purple, .08);
      color: _tokens.$brand-purple;
      font-size: 11px;

      &.is-danger {
        color: _tokens.$color-danger;
        background: rgba(_tokens.$color-danger, .08);
      }
    }
  }

  &__app-review {
    margin-top: _tokens.$sp-2;
    color: _tokens.$text-muted;
    font-size: 10px;
  }

  &__review-row {
    @include _mixins.flex-between;
    gap: _tokens.$sp-3;
    padding: _tokens.$sp-3 0;
    border-bottom: 1px solid _tokens.$border-color;
    font-size: 12px;

    div {
      display: flex;
      gap: _tokens.$sp-2;
    }
  }
}
</style>
