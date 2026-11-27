<script setup lang="ts">
/** 成员空间 · 我的积分：可用 / 冻结积分、流水、申请加分 */
import { computed, onMounted, ref } from 'vue'
import { Modal, Select, Input, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { loadMemberItems, apply } from '@/services/pointApply'
import { loadMyDeductions, appealDeduction } from '@/services/pointDeduct'
import { refreshDemo } from '@/stores/demo'
import type { PointApplyItem, PointDeduction } from '@/types'

const demo = useDemo()
const session = useSession()

// 申请加分弹窗
const applyOpen = ref(false)
const applyItems = ref<PointApplyItem[]>([])
const selectedItemId = ref<string | undefined>(undefined)
const applyReason = ref('')
const applying = ref(false)

// 扣分记录与申诉弹窗
const deductions = ref<PointDeduction[]>([])
const appealOpen = ref(false)
const appealId = ref('')
const appealReason = ref('')
const appealing = ref(false)

async function loadDeductions(): Promise<void> {
  deductions.value = await loadMyDeductions()
}

function openAppeal(id: string): void {
  appealId.value = id
  appealReason.value = ''
  appealOpen.value = true
}

async function submitAppeal(): Promise<void> {
  if (!appealId.value) return
  appealing.value = true
  const result = await appealDeduction(appealId.value, appealReason.value)
  appealing.value = false
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) { appealOpen.value = false; await loadDeductions() }
}

async function openApply(): Promise<void> {
  applyItems.value = await loadMemberItems()
  selectedItemId.value = undefined
  applyReason.value = ''
  applyOpen.value = true
}

async function submitApply(): Promise<void> {
  if (!selectedItemId.value) { message.warning('请选择加分项'); return }
  applying.value = true
  const result = await apply(selectedItemId.value, applyReason.value)
  applying.value = false
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) {
    applyOpen.value = false
    await refreshDemo()
  }
}

onMounted(() => { void loadMemberItems(); void loadDeductions() })

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const myLedger = computed(() => demo.ledger
  .filter((item) => item.memberId === me.value?.id)
  .sort((a, b) => b.time.localeCompare(a.time)))
const earned = computed(() => myLedger.value.reduce((sum, item) => sum + item.amount, 0))

const TYPE_LABEL: Record<string, string> = {
  rule: '战报结算', manual: '管理员调整', redeem: '兑换扣减', refund: '积分退回', init: '初始积分',
  apply: '加分申请', deduct: '管理员扣分', appeal: '申诉返还',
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

const deductStatusLabel: Record<string, string> = {
  active: '扣分生效', appealed: '申诉待审核', revoked: '申诉通过已返还', rejected: '申诉驳回',
}
const deductColumns: DataTableColumn[] = [
  { title: '扣分时间', dataIndex: 'createdAt', width: 160 },
  { title: '扣分项目', dataIndex: 'itemName', width: 140 },
  { title: '分值', dataIndex: 'points', width: 90, align: 'right' },
  { title: '状态', dataIndex: 'status', width: 130 },
  { title: '事由 / 申诉', dataIndex: 'displayReason' },
  { title: '操作', dataIndex: 'action', width: 80 },
]
const deductionRows = computed<Record<string, unknown>[]>(() => deductions.value.map((d) => ({
  ...d,
  displayReason: d.appealReason ? `扣分：${d.reason || '—'} · 申诉：${d.appealReason}` : (d.reason || '—'),
})))
</script>

<template>
  <main class="my-points">
    <PageHeader title="我的积分" :subtitle="`${me?.nameDisplay ?? '家族成员'} · 可用 ${me?.points ?? 0} / 冻结 ${me?.frozen ?? 0}`" eyebrow="MY POINTS">
      <template #actions>
        <button type="button" class="my-points__apply-btn" :disabled="applyItems.length === 0" @click="openApply">申请加分</button>
      </template>
    </PageHeader>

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
            <StatusTag :value="String(record.type)" :label="TYPE_LABEL[String(record.type)] ?? String(record.type)" :tone="record.type === 'refund' || record.type === 'appeal' ? 'green' : record.type === 'redeem' || record.type === 'deduct' ? 'coral' : 'purple'" />
          </template>
          <template v-else-if="column.dataIndex === 'amount'">
            <strong class="font-number" :class="Number(record.amount) >= 0 ? 'is-plus' : 'is-minus'">{{ Number(record.amount) >= 0 ? '+' : '' }}{{ record.amount }}</strong>
          </template>
        </template>
      </DataTable>
    </section>

    <section class="my-points__panel">
      <h2>我的扣分记录</h2>
      <p class="my-points__hint">扣分由管理员直接登记并即时生效。对扣分有异议可发起申诉，由管理员审核；通过后积分自动返还。</p>
      <DataTable :columns="deductColumns" :rows="deductionRows" search-placeholder="搜索扣分项目 / 事由" :page-size="8">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'points'">
            <strong class="font-number is-minus">-{{ record.points }}</strong>
          </template>
          <template v-else-if="column.dataIndex === 'status'">
            <StatusTag :value="String(record.status)"
              :label="deductStatusLabel[String(record.status)] ?? String(record.status)"
              :tone="record.status === 'revoked' ? 'green' : record.status === 'appealed' ? 'coral' : record.status === 'rejected' ? 'gray' : 'purple'" />
          </template>
          <template v-else-if="column.dataIndex === 'action'">
            <button v-if="record.status === 'active' || record.status === 'rejected'" type="button"
              class="my-points__appeal-btn" @click="openAppeal(String(record.id))">申诉</button>
            <span v-else class="my-points__muted">—</span>
          </template>
        </template>
      </DataTable>
    </section>

    <Modal v-model:open="appealOpen" title="扣分申诉" :confirm-loading="appealing" ok-text="提交申诉" @ok="submitAppeal">
      <p class="my-points__hint">请说明申诉理由，提交后由家族管理审核。审核通过将返还本次扣除的积分。</p>
      <label class="my-points__field">
        <span>申诉理由</span>
        <Input.TextArea v-model:value="appealReason" :rows="4" placeholder="如：该次未参与已提前请假" />
      </label>
    </Modal>

    <Modal v-model:open="applyOpen" title="申请加分" :confirm-loading="applying" ok-text="提交申请" @ok="submitApply">
      <p class="my-points__hint">选择加分项并说明理由，提交后由家族管理审核，通过后积分自动到账。</p>
      <label class="my-points__field">
        <span>加分项</span>
        <Select v-model:value="selectedItemId" placeholder="请选择加分项" style="width:100%">
          <Select.Option v-for="item in applyItems" :key="item.id" :value="item.id">
            {{ item.name }} · +{{ item.points }} 分
          </Select.Option>
        </Select>
      </label>
      <label class="my-points__field">
        <span>申请理由（选填）</span>
        <Input.TextArea v-model:value="applyReason" :rows="3" placeholder="补充说明加分事由" />
      </label>
      <p v-if="applyItems.length === 0" class="my-points__hint">当前暂无可用的加分项，请联系家族管理配置。</p>
    </Modal>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.my-points {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-6; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; h2 { font-size: 15px; margin-bottom: _tokens.$sp-4; } }
  &__apply-btn { padding: 8px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; &:disabled { opacity: .5; cursor: not-allowed; } }
  &__appeal-btn { padding: 4px 10px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; }
  &__muted { color: _tokens.$text-muted; }
  &__hint { color: _tokens.$text-muted; font-size: 12px; line-height: 1.6; margin-bottom: _tokens.$sp-3; }
  &__field { display: block; margin-bottom: _tokens.$sp-4; span { display: block; margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; } }
}
.is-plus { color: _tokens.$color-success; }
.is-minus { color: _tokens.$brand-coral; }
@media (max-width: 1100px) { .my-points__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
