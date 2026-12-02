<script setup lang="ts">
/** 审批管理：加分申请、扣分申诉、兑换申请统一入口 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Input, Modal, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { loadManageApplications, review as reviewApply } from '@/services/pointApply'
import { loadDeductions, reviewDeductAppeal } from '@/services/pointDeduct'
import { loadLedgerAppeals, reviewLedgerAppeal } from '@/services/points'
import { reviewRedemption } from '@/services/redemptions'
import { refreshApprovals } from '@/stores/approvals'
import { fmtTime } from '@/api/adapters'
import type { PointApplication, PointDeduction, PointLedger } from '@/types'

type ApprovalType = 'all' | 'point' | 'deduct' | 'adjust' | 'redemption'

const demo = useDemo()
const session = useSession()
const route = useRoute()
const activeType = ref<ApprovalType>('all')
const focusId = ref('')

const applications = ref<PointApplication[]>([])
const appStatus = ref('pending')
const deductions = ref<PointDeduction[]>([])
const deductStatus = ref('appealed')
const ledgerAppeals = ref<PointLedger[]>([])
const ledgerAppealStatus = ref('appealed')
const redeemStatus = ref('pending')

const canPoint = computed(() => can('points', session))
const canRedeem = computed(() => can('redemptions', session))

const pointPending = computed(() => applications.value.filter((a) => a.status === 'pending').length)
const deductPending = computed(() => deductions.value.filter((d) => d.status === 'appealed').length)
const ledgerPending = computed(() => ledgerAppeals.value.filter((a) => a.appealStatus === 'appealed').length)
const redeemPending = computed(() => demo.redemptions.filter((r) => r.status === 'pending').length)
const totalPending = computed(() => pointPending.value + deductPending.value + ledgerPending.value + redeemPending.value)

const shownApplications = computed(() => applications.value.filter((a) => activeType.value !== 'all' ? a.status === appStatus.value : a.status === 'pending'))
const shownDeductions = computed(() => deductions.value.filter((d) => activeType.value !== 'all' ? d.status === deductStatus.value : d.status === 'appealed'))
const shownLedgerAppeals = computed(() => ledgerAppeals.value.filter((a) => activeType.value !== 'all' ? a.appealStatus === ledgerAppealStatus.value : a.appealStatus === 'appealed'))
const shownRedemptions = computed(() => demo.redemptions.filter((r) => activeType.value !== 'all' ? r.status === redeemStatus.value : r.status === 'pending'))

function memberName(id: string): string {
  return demo.members.find((m) => m.id === id)?.nameDisplay ?? id
}

async function refreshAll(): Promise<void> {
  const results = await Promise.all([
    canPoint.value ? loadManageApplications('all') : Promise.resolve([]),
    canPoint.value ? loadDeductions('all') : Promise.resolve([]),
    canPoint.value ? loadLedgerAppeals('all') : Promise.resolve([]),
  ])
  applications.value = results[0]
  deductions.value = results[1]
  ledgerAppeals.value = results[2]
  await refreshApprovals()
}

/** 通用驳回弹窗：加分申请与兑换申请共用，原因必填 */
type RejectKind = 'application' | 'redemption' | 'ledger'
const rejectOpen = ref(false)
const rejectKind = ref<RejectKind>('application')
const rejectId = ref('')
const rejectReason = ref('')
const rejectSubmitting = ref(false)

function openReject(kind: RejectKind, id: string): void {
  rejectKind.value = kind
  rejectId.value = id
  rejectReason.value = ''
  rejectOpen.value = true
}

async function submitReject(): Promise<void> {
  const reason = rejectReason.value.trim()
  if (!reason) { message.warning('请填写驳回原因'); return }
  rejectSubmitting.value = true
  try {
    const result = rejectKind.value === 'application'
      ? await reviewApply(rejectId.value, 'reject', reason)
      : rejectKind.value === 'ledger'
        ? await reviewLedgerAppeal(rejectId.value, 'reject', reason)
        : await reviewRedeem(rejectId.value, 'reject', reason)
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) { rejectOpen.value = false; await refreshAll() }
  } finally {
    rejectSubmitting.value = false
  }
}

async function reviewApplication(id: string, action: 'approve' | 'reject'): Promise<void> {
  const result = await reviewApply(id, action)
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await refreshAll()
}

const appealReviewOpen = ref(false)
const appealId = ref('')
const appealAction = ref<'approve' | 'reject'>('approve')
const appealNote = ref('')
function openAppealReview(id: string, action: 'approve' | 'reject'): void {
  appealId.value = id
  appealAction.value = action
  appealNote.value = ''
  appealReviewOpen.value = true
}
async function submitAppealReview(): Promise<void> {
  if (!appealId.value) return
  const result = await reviewDeductAppeal(appealId.value, appealAction.value, appealNote.value)
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) { appealReviewOpen.value = false; await refreshAll() }
}

async function approveLedgerAppeal(id: string): Promise<void> {
  const result = await reviewLedgerAppeal(id, 'approve', '')
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await refreshAll()
}

async function reviewRedeem(id: string, action: 'approve' | 'reject' | 'fulfill', reviewNote = ''): Promise<{ ok: boolean; message: string }> {
  const result = await reviewRedemption(id, action, session.account || '管理端', reviewNote)
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await refreshAll()
  return result
}

async function focusItem(id: string): Promise<void> {
  if (!id) return
  await nextTick()
  const el = document.querySelector(`[data-approval-id="${CSS.escape(id)}"]`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function applyRouteQuery(): void {
  const type = String(route.query.type ?? 'all') as ApprovalType
  activeType.value = ['all', 'point', 'deduct', 'adjust', 'redemption'].includes(type) ? type : 'all'
  if (activeType.value === 'point') appStatus.value = 'pending'
  if (activeType.value === 'deduct') deductStatus.value = 'appealed'
  if (activeType.value === 'adjust') ledgerAppealStatus.value = 'appealed'
  if (activeType.value === 'redemption') redeemStatus.value = 'pending'
  focusId.value = String(route.query.focus ?? '')
  void focusItem(focusId.value)
}

onMounted(() => { void refreshAll().then(applyRouteQuery) })
watch(() => [route.query.type, route.query.focus], applyRouteQuery)
</script>

<template>
  <main class="approvals">
    <PageHeader title="审批管理" :subtitle="`待处理 ${totalPending} 项 · 加分申请 / 减分项申诉 / 管理员调整申诉 / 兑换申请`" eyebrow="APPROVALS" />

    <section class="approvals__kpis">
      <KpiCard label="加分申请待审核" :value="pointPending" tone="purple" />
      <KpiCard label="减分项申诉待审核" :value="deductPending" tone="coral" />
      <KpiCard label="管理员调整申诉待审核" :value="ledgerPending" tone="yellow" />
      <KpiCard label="兑换申请待审核" :value="redeemPending" tone="success" />
    </section>

    <div class="approvals__tabs">
      <button type="button" :class="{ 'is-active': activeType === 'all' }" @click="activeType = 'all'">全部待办 <span>{{ totalPending }}</span></button>
      <button v-if="canPoint" type="button" :class="{ 'is-active': activeType === 'point' }" @click="activeType = 'point'">加分申请 <span>{{ pointPending }}</span></button>
      <button v-if="canPoint" type="button" :class="{ 'is-active': activeType === 'deduct' }" @click="activeType = 'deduct'">减分项申诉 <span>{{ deductPending }}</span></button>
      <button v-if="canPoint" type="button" :class="{ 'is-active': activeType === 'adjust' }" @click="activeType = 'adjust'">管理员调整申诉 <span>{{ ledgerPending }}</span></button>
      <button v-if="canRedeem" type="button" :class="{ 'is-active': activeType === 'redemption' }" @click="activeType = 'redemption'">兑换申请 <span>{{ redeemPending }}</span></button>
    </div>

    <template v-if="activeType === 'all' || activeType === 'point'">
      <section v-if="canPoint" class="approvals__panel">
        <div class="approvals__head">
          <h2>加分申请</h2>
          <div v-if="activeType === 'point'" class="approvals__filters">
            <button v-for="tab in [{ key: 'pending', label: '待审核' }, { key: 'approved', label: '已通过' }, { key: 'rejected', label: '已驳回' }, { key: 'all', label: '全部' }]"
              :key="tab.key" type="button" :class="{ 'is-active': appStatus === tab.key }"
              @click="appStatus = tab.key; void refreshAll()">{{ tab.label }}</button>
          </div>
        </div>
        <div v-if="shownApplications.length" class="approvals__list">
          <article v-for="app in shownApplications" :key="app.id" :data-approval-id="app.id" class="approvals__card"
            :class="{ 'is-focused': app.id === focusId }">
            <div class="approvals__card-head">
              <div>
                <strong>{{ app.itemName }}</strong>
                <span class="approvals__points">+{{ app.points }} 分</span>
                <span class="approvals__member">{{ memberName(app.memberId) }}</span>
              </div>
              <StatusTag :value="app.status" :label="{ pending: '待审核', approved: '已通过', rejected: '已驳回' }[app.status] ?? app.status"
                :tone="app.status === 'approved' ? 'green' : app.status === 'rejected' ? 'gray' : 'coral'" />
            </div>
            <p class="approvals__meta">{{ fmtTime(app.appliedAt) }} · {{ app.reason || '未填写理由' }}</p>
            <div v-if="app.attachments?.length" class="approvals__images">
              <a v-for="(img, idx) in app.attachments" :key="img" :href="img" target="_blank" rel="noopener"
                class="approvals__thumb" :title="`查看凭证图片 ${idx + 1}`">
                <img :src="img" :alt="`申请凭证 ${idx + 1}`" />
              </a>
              <span class="approvals__image-note">凭证 {{ app.attachments.length }} 张 · 点击查看</span>
            </div>
            <div v-if="app.status === 'pending'" class="approvals__actions">
              <button type="button" class="is-primary" @click="reviewApplication(app.id, 'approve')">通过并发放</button>
              <button type="button" class="is-danger" @click="openReject('application', app.id)">驳回</button>
            </div>
            <p v-else class="approvals__review">
              {{ app.reviewer }} · {{ fmtTime(app.reviewedAt) }}
              <span v-if="app.reviewNote" class="approvals__note">驳回原因：{{ app.reviewNote }}</span>
            </p>
          </article>
        </div>
        <p v-else class="approvals__empty">当前筛选下暂无加分申请。</p>
      </section>
    </template>

    <template v-if="activeType === 'all' || activeType === 'deduct'">
      <section v-if="canPoint" class="approvals__panel">
        <div class="approvals__head">
          <h2>减分项申诉</h2>
          <div v-if="activeType === 'deduct'" class="approvals__filters">
            <button v-for="tab in [
              { key: 'appealed', label: '待审核' }, { key: 'active', label: '扣分生效' },
              { key: 'revoked', label: '已返还' }, { key: 'rejected', label: '申诉驳回' }, { key: 'all', label: '全部' }
            ]" :key="tab.key" type="button" :class="{ 'is-active': deductStatus === tab.key }"
              @click="deductStatus = tab.key; void refreshAll()">{{ tab.label }}</button>
          </div>
        </div>
        <div v-if="shownDeductions.length" class="approvals__list">
          <article v-for="record in shownDeductions" :key="record.id" :data-approval-id="record.id" class="approvals__card"
            :class="{ 'is-focused': record.id === focusId }">
            <div class="approvals__card-head">
              <div>
                <strong>{{ record.itemName }}</strong>
                <span class="approvals__deduct">-{{ record.points }} 分</span>
                <span class="approvals__member">{{ memberName(record.memberId) }}</span>
              </div>
              <StatusTag :value="record.status"
                :label="{ active: '扣分生效', appealed: '申诉待审核', revoked: '已返还', rejected: '申诉驳回' }[record.status] ?? record.status"
                :tone="record.status === 'revoked' ? 'green' : record.status === 'appealed' ? 'coral' : record.status === 'rejected' ? 'gray' : 'purple'" />
            </div>
            <p class="approvals__meta">{{ fmtTime(record.createdAt) }} · {{ record.operator }} · {{ record.reason || '未填写扣分事由' }}</p>
            <p v-if="record.appealReason" class="approvals__review">申诉理由：{{ record.appealReason }} · {{ fmtTime(record.appealedAt) }}</p>
            <div v-if="record.status === 'appealed'" class="approvals__actions">
              <button type="button" class="is-primary" @click="openAppealReview(record.id, 'approve')">通过并返还</button>
              <button type="button" class="is-danger" @click="openAppealReview(record.id, 'reject')">驳回申诉</button>
            </div>
            <p v-else-if="record.reviewer" class="approvals__review">{{ record.reviewer }} · {{ fmtTime(record.reviewedAt) }} · {{ record.reviewNote || '—' }}</p>
          </article>
        </div>
        <p v-else class="approvals__empty">当前筛选下暂无减分项申诉。管理员手动加减分的申诉请查看「管理员调整申诉」。</p>
      </section>
    </template>

    <template v-if="activeType === 'all' || activeType === 'adjust'">
      <section v-if="canPoint" class="approvals__panel">
        <div class="approvals__head">
          <h2>管理员调整申诉</h2>
          <div v-if="activeType === 'adjust'" class="approvals__filters">
            <button v-for="tab in [
              { key: 'appealed', label: '待审核' }, { key: 'approved', label: '已返还' },
              { key: 'rejected', label: '已驳回' }, { key: 'all', label: '全部' }
            ]" :key="tab.key" type="button" :class="{ 'is-active': ledgerAppealStatus === tab.key }"
              @click="ledgerAppealStatus = tab.key; void refreshAll()">{{ tab.label }}</button>
          </div>
        </div>
        <div v-if="shownLedgerAppeals.length" class="approvals__list">
          <article v-for="row in shownLedgerAppeals" :key="row.id" :data-approval-id="row.id" class="approvals__card"
            :class="{ 'is-focused': row.id === focusId }">
            <div class="approvals__card-head">
              <div>
                <strong>管理员手动减分</strong>
                <span class="approvals__deduct">{{ row.amount }} 分</span>
                <span class="approvals__member">{{ row.memberName || memberName(row.memberId) }} · {{ row.operatorName || row.operator }}（{{ row.operatorRole || '管理员' }}）</span>
              </div>
              <StatusTag :value="String(row.appealStatus)"
                :label="{ appealed: '申诉待审核', approved: '已返还', rejected: '申诉驳回' }[String(row.appealStatus)] ?? String(row.appealStatus)"
                :tone="row.appealStatus === 'approved' ? 'green' : row.appealStatus === 'rejected' ? 'gray' : 'coral'" />
            </div>
            <p class="approvals__meta">{{ fmtTime(row.time) }} · {{ row.reason || '未填写事由' }}</p>
            <p v-if="row.appealReason" class="approvals__review">申诉理由：{{ row.appealReason }} · {{ fmtTime(row.appealedAt) }}</p>
            <div v-if="row.appealAttachments?.length" class="approvals__images">
              <a v-for="(img, idx) in row.appealAttachments" :key="img" :href="img" target="_blank" rel="noopener"
                class="approvals__thumb" :title="`查看申诉凭证 ${idx + 1}`">
                <img :src="img" :alt="`申诉凭证 ${idx + 1}`" />
              </a>
              <span class="approvals__image-note">凭证 {{ row.appealAttachments.length }} 张 · 点击查看</span>
            </div>
            <div v-if="row.appealStatus === 'appealed'" class="approvals__actions">
              <button type="button" class="is-primary" @click="approveLedgerAppeal(row.id)">通过并返还</button>
              <button type="button" class="is-danger" @click="openReject('ledger', row.id)">驳回申诉</button>
            </div>
            <p v-else-if="row.appealReviewer" class="approvals__review">{{ row.appealReviewer }} · {{ fmtTime(row.appealReviewedAt) }} · {{ row.appealReviewNote || '—' }}</p>
          </article>
        </div>
        <p v-else class="approvals__empty">当前筛选下暂无管理员调整申诉。成员在「我的积分 → 积分流水」中对管理员手动减分提交的申诉会显示在这里。</p>
      </section>
    </template>

    <template v-if="activeType === 'all' || activeType === 'redemption'">
      <section v-if="canRedeem" class="approvals__panel">
        <div class="approvals__head">
          <h2>兑换申请</h2>
          <div v-if="activeType === 'redemption'" class="approvals__filters">
            <button v-for="tab in [{ key: 'pending', label: '待审核' }, { key: 'approved', label: '已通过' }, { key: 'fulfilled', label: '已发放' }, { key: 'rejected', label: '已驳回' }, { key: 'all', label: '全部' }]"
              :key="tab.key" type="button" :class="{ 'is-active': redeemStatus === tab.key }"
              @click="redeemStatus = tab.key">{{ tab.label }}</button>
          </div>
        </div>
        <div v-if="shownRedemptions.length" class="approvals__list">
          <article v-for="item in shownRedemptions" :key="item.id" :data-approval-id="item.id" class="approvals__card"
            :class="{ 'is-focused': item.id === focusId }">
            <div class="approvals__card-head">
              <div>
                <strong>{{ item.itemName }}</strong>
                <span class="approvals__points">{{ item.cost }} 积分</span>
                <span class="approvals__member">{{ memberName(item.memberId) }}</span>
              </div>
              <StatusTag :value="item.status"
                :label="{ pending: '待审核', approved: '已通过', fulfilled: '已发放', rejected: '已驳回' }[item.status] ?? item.status"
                :tone="item.status === 'fulfilled' ? 'green' : item.status === 'approved' ? 'purple' : item.status === 'rejected' ? 'gray' : 'coral'" />
            </div>
            <p class="approvals__meta">{{ fmtTime(item.applied) }} · {{ item.contact || item.note || '无备注' }}</p>
            <div v-if="item.status === 'pending'" class="approvals__actions">
              <button type="button" class="is-primary" @click="reviewRedeem(item.id, 'approve')">通过（待发放）</button>
              <button type="button" class="is-danger" @click="openReject('redemption', item.id)">驳回</button>
            </div>
            <div v-else-if="item.status === 'approved'" class="approvals__actions">
              <button type="button" class="is-primary" @click="reviewRedeem(item.id, 'fulfill')">确认发放</button>
            </div>
            <p v-if="item.status === 'rejected' && item.reviewNote" class="approvals__note">驳回原因：{{ item.reviewNote }}</p>
          </article>
        </div>
        <p v-else class="approvals__empty">当前筛选下暂无兑换申请。</p>
      </section>
    </template>

    <Modal v-model:open="appealReviewOpen" :title="appealAction === 'approve' ? '通过申诉并返还积分' : '驳回申诉'"
      :ok-text="appealAction === 'approve' ? '确认返还' : '确认驳回'" @ok="submitAppealReview">
      <label class="approvals__field"><span>审核说明（选填）</span>
        <Input.TextArea v-model:value="appealNote" :rows="3" placeholder="填写审核依据或说明" />
      </label>
      <p class="approvals__hint">{{ appealAction === 'approve' ? '通过后原扣分流水保留，同时写入一条等额返还流水。' : '驳回后维持原扣分，成员不可重复申诉。' }}</p>
    </Modal>

    <Modal v-model:open="rejectOpen" title="驳回申请" ok-text="确认驳回" :confirm-loading="rejectSubmitting" @ok="submitReject">
      <label class="approvals__field"><span>驳回原因 <em>*</em></span>
        <Input.TextArea v-model:value="rejectReason" :rows="3" :maxlength="500" show-count placeholder="请说明驳回原因，成员可见" />
      </label>
      <p class="approvals__hint">驳回原因将展示给申请人，作为后续修改依据。</p>
    </Modal>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.approvals {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-4; }
  &__tabs { display: flex; flex-wrap: wrap; gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-4;
    button { padding: 8px 16px; border-radius: _tokens.$radius-pill; background: _tokens.$bg-page; color: _tokens.$text-secondary; font-size: 12px;
      span { margin-left: 4px; color: _tokens.$brand-purple; }
      &.is-active { background: _tokens.$brand-purple; color: _tokens.$text-inverse; span { color: _tokens.$text-inverse; } }
    }
  }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; margin-bottom: _tokens.$sp-4;
    h2 { font-family: _tokens.$font-title; font-size: 16px; }
  }
  &__head { @include _mixins.flex-between; margin-bottom: _tokens.$sp-4; }
  &__filters { display: flex; flex-wrap: wrap; gap: _tokens.$sp-2;
    button { padding: 5px 12px; border-radius: _tokens.$radius-pill; background: _tokens.$bg-page; color: _tokens.$text-secondary; font-size: 11px; &.is-active { background: _tokens.$brand-purple; color: _tokens.$text-inverse; } }
  }
  &__list { display: grid; gap: _tokens.$sp-3; }
  &__card { padding: _tokens.$sp-4; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md;
    &.is-focused { border-color: _tokens.$brand-purple; box-shadow: 0 0 0 3px rgba(_tokens.$brand-purple, .12); }
  }
  &__card-head { @include _mixins.flex-between;
    div { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; flex-wrap: wrap; }
    strong { font-size: 13px; }
  }
  &__points, &__deduct { font-size: 12px; font-weight: 600; color: _tokens.$brand-purple; }
  &__deduct { color: _tokens.$color-danger; }
  &__member { color: _tokens.$text-muted; font-size: 11px; }
  &__meta { margin-top: _tokens.$sp-2; color: _tokens.$text-secondary; font-size: 11px; }
  &__images { @include _mixins.flex-center; justify-content: flex-start; flex-wrap: wrap; gap: _tokens.$sp-2; margin-top: _tokens.$sp-2; }
  &__thumb { display: block; width: 56px; height: 56px; overflow: hidden; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-sm;
    img { display: block; width: 100%; height: 100%; object-fit: cover; }
    &:hover { border-color: _tokens.$brand-purple; }
  }
  &__image-note { color: _tokens.$text-muted; font-size: 10px; }
  &__review { margin-top: _tokens.$sp-2; color: _tokens.$text-muted; font-size: 10px; }
  &__note { display: block; margin-top: 4px; color: _tokens.$color-danger; font-size: 11px;
    &::before { content: '↳ '; opacity: .6; }
  }
  &__actions { margin-top: _tokens.$sp-3; display: flex; gap: _tokens.$sp-2;
    button { padding: 6px 16px; border-radius: _tokens.$radius-sm; font-size: 12px; font-weight: 500; transition: all .16s ease;
      &.is-primary { background: _tokens.$brand-purple; color: _tokens.$text-inverse; box-shadow: 0 2px 6px rgba(_tokens.$brand-purple, .22);
        &:hover { filter: brightness(1.08); box-shadow: 0 4px 12px rgba(_tokens.$brand-purple, .3); }
      }
      &:not(.is-primary):not(.is-danger) { background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; }
      &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08);
        &:hover { background: rgba(_tokens.$color-danger, .16); }
      }
    }
  }
  &__empty, &__hint { margin: _tokens.$sp-2 0; color: _tokens.$text-muted; font-size: 11px; }
  &__field { display: block; margin-bottom: _tokens.$sp-4; span { display: block; margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary;
    em { color: _tokens.$color-danger; font-style: normal; }
  } }
}
</style>
