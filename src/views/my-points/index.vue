<script setup lang="ts">
/** 成员空间 · 我的积分：可用 / 累计兑换、流水、申请加分 */
import { computed, onMounted, ref } from 'vue'
import { Modal, Select, Input, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { getMyProfile } from '@/api/members'
import { getMyLedger } from '@/api/points'
import { getMyApplyItems, uploadApplicationImage } from '@/api/pointApply'
import { adaptMember, fmtTime } from '@/api/adapters'
import { ApiError } from '@/api/http'
import { apply } from '@/services/pointApply'
import { submitLedgerAppeal } from '@/services/points'
import { loadMyDeductions, appealDeduction } from '@/services/pointDeduct'
import { splitNameUid } from '@/utils/displayName'
import type { Member, PointApplyItem, PointDeduction, PointLedger } from '@/types'

const demo = useDemo()
const session = useSession()

// 申请加分弹窗
const applyOpen = ref(false)
const applyItems = ref<PointApplyItem[]>([])
const applyBlockedReason = ref('')
const selectedItemId = ref<string | undefined>(undefined)
const applyReason = ref('')
const applying = ref(false)

/** 申请附件：上传后立即拿到 URL，提交时随申请一并保存 */
interface ApplyImage { key: string; url: string; name: string }
const applyImages = ref<ApplyImage[]>([])
const uploadingImages = ref(0)
const fileInput = ref<HTMLInputElement | null>(null)
const MAX_IMAGES = 3
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

async function uploadImages(files: FileList | File[], target: ApplyImage[], counter: { value: number }): Promise<void> {
  const list = Array.from(files)
  const room = MAX_IMAGES - target.length
  if (room <= 0) { message.warning(`最多上传 ${MAX_IMAGES} 张图片`); return }
  if (list.length > room) message.warning(`最多上传 ${MAX_IMAGES} 张图片，已忽略多余图片`)
  for (const file of list.slice(0, room)) {
    if (!IMAGE_TYPES.includes(file.type)) { message.error('仅支持 jpg / png / gif / webp 图片'); continue }
    if (file.size > MAX_IMAGE_BYTES) { message.error('每张图片不能超过 2MB'); continue }
    counter.value++
    try {
      const { url } = await uploadApplicationImage(file)
      target.push({ key: `${Date.now()}-${Math.random()}`, url, name: file.name })
    } catch (e) {
      message.error((e as Error).message || '图片上传失败，请重试')
    } finally {
      counter.value--
    }
  }
}
function addImages(files: FileList | File[]): Promise<void> {
  return uploadImages(files, applyImages.value, uploadingImages)
}

function openFilePicker(): void {
  if (applyImages.value.length < MAX_IMAGES) fileInput.value?.click()
}
function onPickImages(e: Event): void {
  const input = e.target as HTMLInputElement
  if (input.files?.length) void addImages(input.files)
  input.value = ''
}
function onDropImages(e: DragEvent): void {
  if (e.dataTransfer?.files?.length) void addImages(e.dataTransfer.files)
}
function removeImage(key: string): void {
  applyImages.value = applyImages.value.filter((img) => img.key !== key)
}

/** 直接读成员端加分项接口，区分「地区未录入」与「暂无加分项」两种禁用原因 */
async function loadApplyItems(): Promise<void> {
  try {
    applyItems.value = await getMyApplyItems()
    applyBlockedReason.value = applyItems.value.length ? '' : '家族尚未配置可用的加分项，请联系管理端在「积分规则」中添加。'
  } catch (e) {
    applyItems.value = []
    applyBlockedReason.value = e instanceof ApiError && e.code === 4282
      ? '请先录入所在地区后再申请加分。'
      : '加分项加载失败，请稍后重试。'
  }
}

// 扣分记录与申诉弹窗
const deductions = ref<PointDeduction[]>([])
const appealOpen = ref(false)
const appealId = ref('')
const appealReason = ref('')
const appealing = ref(false)

async function loadDeductions(): Promise<void> {
  deductions.value = (await loadMyDeductions()).map((d) => ({
    ...d,
    createdAt: fmtTime(d.createdAt),
    appealedAt: d.appealedAt ? fmtTime(d.appealedAt) : d.appealedAt,
  }))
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

/** 手动加减分流水的申诉：与减分项登记分开，支持理由 + 凭证图片 */
const ledgerAppealOpen = ref(false)
const ledgerAppealId = ref('')
const ledgerAppealReason = ref('')
const ledgerAppealImages = ref<ApplyImage[]>([])
const ledgerUploading = ref(0)
const ledgerFileInput = ref<HTMLInputElement | null>(null)
const ledgerAppealing = ref(false)

function openLedgerAppeal(id: string): void {
  ledgerAppealId.value = id
  ledgerAppealReason.value = ''
  ledgerAppealImages.value = []
  ledgerUploading.value = 0
  ledgerAppealOpen.value = true
}
function openLedgerFilePicker(): void {
  if (ledgerAppealImages.value.length < MAX_IMAGES) ledgerFileInput.value?.click()
}
function onPickLedgerImages(e: Event): void {
  const input = e.target as HTMLInputElement
  if (input.files?.length) void uploadImages(input.files, ledgerAppealImages.value, ledgerUploading)
  input.value = ''
}
function onDropLedgerImages(e: DragEvent): void {
  if (e.dataTransfer?.files?.length) void uploadImages(e.dataTransfer.files, ledgerAppealImages.value, ledgerUploading)
}
function removeLedgerImage(key: string): void {
  ledgerAppealImages.value = ledgerAppealImages.value.filter((img) => img.key !== key)
}
async function submitLedgerAppealForm(): Promise<void> {
  if (!ledgerAppealReason.value.trim()) { message.warning('请填写申诉理由'); return }
  if (ledgerUploading.value > 0) { message.warning('图片还在上传中，请稍候'); return }
  ledgerAppealing.value = true
  const result = await submitLedgerAppeal(
    ledgerAppealId.value,
    ledgerAppealReason.value,
    ledgerAppealImages.value.map((img) => img.url),
  )
  ledgerAppealing.value = false
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) { ledgerAppealOpen.value = false; await loadLedger() }
}

async function openApply(): Promise<void> {
  await loadApplyItems()
  if (!applyItems.value.length) return
  selectedItemId.value = undefined
  applyReason.value = ''
  applyImages.value = []
  uploadingImages.value = 0
  applyOpen.value = true
}

async function submitApply(): Promise<void> {
  if (!selectedItemId.value) { message.warning('请选择加分项'); return }
  if (uploadingImages.value > 0) { message.warning('图片还在上传中，请稍候'); return }
  applying.value = true
  const result = await apply(selectedItemId.value, applyReason.value, applyImages.value.map((img) => img.url))
  applying.value = false
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) {
    applyOpen.value = false
    await loadMyProfile()
    await loadLedger()
  }
}

onMounted(() => { void loadMyProfile(); void loadLedger(); void loadApplyItems(); void loadDeductions() })

/** 本人档案：成员端不加载 members 列表，必须用 /me 直取真实积分（在地区拦截白名单内） */
const myProfile = ref<Member | null>(null)
async function loadMyProfile(): Promise<void> {
  try {
    myProfile.value = adaptMember(await getMyProfile() as unknown as Record<string, unknown>)
  } catch {
    myProfile.value = null
  }
}
const me = computed(() => myProfile.value
  ?? demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
/** 成员端不加载全量 ledger（管理接口 403），本人流水走 /me/point-ledger */
const myLedger = ref<PointLedger[]>([])
async function loadLedger(): Promise<void> {
  try {
    const page = await getMyLedger({ page: 1, size: 200 })
    myLedger.value = (page.list ?? [])
      .map((item) => ({ ...item, time: fmtTime(item.time) }))
      .sort((a, b) => b.time.localeCompare(a.time))
  } catch {
    myLedger.value = []
  }
}

const deductStatusLabel: Record<string, string> = {
  active: '扣分生效', appealed: '申诉待审核', revoked: '申诉通过已返还', rejected: '申诉驳回',
}

interface UnifiedLedgerRow {
  id: string
  time: string
  amount: number
  type: string
  reason: string
  operator: string
  operatorName?: string
  operatorRole?: string
  deductionId?: string
  deductStatus?: PointDeduction['status']
  appealReason?: string
  appealStatus?: string
  appealAttachments?: string[]
  appealReviewNote?: string
}
type LedgerFilter = 'all' | 'gain' | 'loss'
const ledgerFilter = ref<LedgerFilter>('all')

/**
 * 加分、减分合并为一条时间线：管理员扣分以扣分记录行呈现（带申诉状态与入口），
 * 因此过滤掉流水中同一次扣分的重复行；其余正负流水原样保留。
 */
const unifiedRows = computed<UnifiedLedgerRow[]>(() => {
  const fromLedger: UnifiedLedgerRow[] = myLedger.value
    .filter((item) => item.type !== 'deduct')
    .map((item) => ({
      id: item.id,
      time: item.time,
      amount: item.amount,
      type: item.type,
      reason: item.reason,
      operator: item.operator,
      operatorName: item.operatorName,
      operatorRole: item.operatorRole,
      appealStatus: item.appealStatus,
      appealReason: item.appealReason,
      appealAttachments: item.appealAttachments,
      appealReviewNote: item.appealReviewNote,
    }))
  const fromDeductions: UnifiedLedgerRow[] = deductions.value.map((d) => ({
    id: d.id,
    time: d.createdAt,
    amount: -d.points,
    type: 'deduct',
    reason: `扣分登记（${d.itemName}）${d.reason ? ' · ' + d.reason : ''}`,
    operator: d.operator,
    operatorName: d.operatorName,
    deductionId: d.id,
    deductStatus: d.status,
    appealReason: d.appealReason,
  }))
  return [...fromLedger, ...fromDeductions].sort((a, b) => b.time.localeCompare(a.time))
})

const filteredRows = computed(() => unifiedRows.value.filter((row) =>
  ledgerFilter.value === 'all' || (ledgerFilter.value === 'gain' ? row.amount > 0 : row.amount < 0)))

const filterOptions = computed<{ value: LedgerFilter; label: string; count: number }[]>(() => [
  { value: 'all', label: '全部', count: unifiedRows.value.length },
  { value: 'gain', label: '加分', count: unifiedRows.value.filter((row) => row.amount > 0).length },
  { value: 'loss', label: '减分', count: unifiedRows.value.filter((row) => row.amount < 0).length },
])

const earned = computed(() => unifiedRows.value.reduce((sum, item) => sum + item.amount, 0))
/** 累计兑换：兑换在提交时即扣减，驳回时返还，不再有冻结积分 */
const redeemed = computed(() => unifiedRows.value
  .filter((item) => item.type === 'redeem')
  .reduce((sum, item) => sum + Math.abs(Number(item.amount)), 0))

/** 操作人只显示昵称：后端回填名优先，旧后端按账号/本人档案兜底，绝不展示裸 UID */
function operatorLabel(row: UnifiedLedgerRow): string {
  const fromBackend = row.operatorName ? splitNameUid(row.operatorName).name : ''
  if (fromBackend) return fromBackend
  const fromRaw = row.operator ? splitNameUid(row.operator).name : ''
  if (fromRaw) return fromRaw
  const op = String(row.operator ?? '')
  const found = demo.members.find((item) => item.account === op || item.id === op)
  if (found) return splitNameUid(found.nameDisplay).name || found.name
  if (myProfile.value && (op === session.account || op === myProfile.value.id)) {
    return splitNameUid(myProfile.value.nameDisplay).name || myProfile.value.name
  }
  return !op || op === 'system' || op === '系统' ? '系统' : '管理员'
}

const TYPE_LABEL: Record<string, string> = {
  rule: '战报结算', auto: '深渊自动加分', redeem: '兑换扣减', refund: '积分退回', init: '初始积分',
  apply: '申请加分', deduct: '减分项扣分', appeal: '申诉返还',
}

/** 手动加减分按实际正负与操作人角色区分，避免笼统显示「管理员调整」 */
function typeLabel(row: Record<string, unknown>): string {
  if (row.type === 'manual') {
    const role = String(row.operatorRole || '管理员')
    return `${role}${Number(row.amount) >= 0 ? '加分' : '减分'}`
  }
  return TYPE_LABEL[String(row.type)] ?? String(row.type)
}
function typeTone(row: Record<string, unknown>): 'purple' | 'coral' | 'yellow' | 'green' | 'gray' | 'blue' {
  if (row.type === 'refund' || row.type === 'appeal' || row.type === 'approved') return 'green'
  if (row.type === 'redeem' || row.type === 'deduct' || Number(row.amount) < 0) return 'coral'
  return 'purple'
}
function appealImages(row: Record<string, unknown>): string[] {
  return Array.isArray(row.appealAttachments) ? row.appealAttachments as string[] : []
}

const columns: DataTableColumn[] = [
  { title: '时间', dataIndex: 'time', width: 150 },
  { title: '类型', dataIndex: 'type', width: 170 },
  { title: '积分变动', dataIndex: 'amount', width: 100, align: 'right' },
  { title: '事由', dataIndex: 'reason' },
  { title: '操作人', dataIndex: 'operator', width: 100 },
  { title: '操作', dataIndex: 'action', width: 80 },
]
const rows = computed<Record<string, unknown>[]>(() => filteredRows.value.map((row) => ({
  ...row,
  operator: operatorLabel(row),
})))
</script>

<template>
  <main class="my-points">
    <PageHeader compact title="我的积分" :subtitle="`${me?.nameDisplay ?? '家族成员'} · 可用 ${me?.points ?? 0} 分`" eyebrow="MY POINTS">
      <template #actions>
        <span v-if="applyBlockedReason" class="my-points__apply-hint">{{ applyBlockedReason }}</span>
        <button type="button" class="my-points__apply-btn" :disabled="applyItems.length === 0" @click="openApply">申请加分</button>
      </template>
    </PageHeader>

    <section class="my-points__kpis">
      <KpiCard label="可用积分" :value="me?.points ?? 0" tone="purple" hint="可兑换" />
      <KpiCard label="累计兑换" :value="redeemed" tone="coral" hint="已扣积分" />
      <KpiCard label="累计变动" :value="earned" tone="yellow" hint="流水合计" />
      <KpiCard label="流水笔数" :value="unifiedRows.length" tone="success" />
    </section>

    <section class="my-points__panel my-points__panel--ledger">
      <h2>积分流水</h2>
      <p class="my-points__hint">加分与减分统一展示。对管理员手动减分或减分项登记有异议，可在对应流水中点击「申诉」并上传凭证，审核通过后积分自动返还。</p>
      <DataTable :columns="columns" :rows="rows" search-placeholder="搜索事由 / 操作人" :page-size="6">
        <template #toolbar>
          <div class="my-points__filters" role="group" aria-label="积分流水筛选">
            <button v-for="option in filterOptions" :key="option.value" type="button"
              :class="{ 'is-active': ledgerFilter === option.value }"
              @click="ledgerFilter = option.value">
              {{ option.label }}<span>{{ option.count }}</span>
            </button>
          </div>
        </template>
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'type'">
            <span class="my-points__type-cell">
              <StatusTag :value="String(record.type)" :label="typeLabel(record)" :tone="typeTone(record)" />
              <StatusTag v-if="record.deductStatus"
                :value="String(record.deductStatus)"
                :label="deductStatusLabel[String(record.deductStatus)] ?? String(record.deductStatus)"
                :tone="record.deductStatus === 'revoked' ? 'green' : record.deductStatus === 'appealed' ? 'yellow' : record.deductStatus === 'rejected' ? 'gray' : 'coral'" />
              <StatusTag v-else-if="record.appealStatus && record.appealStatus !== 'none'"
                :value="String(record.appealStatus)"
                :label="{ appealed: '申诉待审核', approved: '申诉通过已返还', rejected: '申诉驳回' }[String(record.appealStatus)] ?? String(record.appealStatus)"
                :tone="record.appealStatus === 'approved' ? 'green' : record.appealStatus === 'appealed' ? 'yellow' : 'gray'" />
            </span>
          </template>
          <template v-else-if="column.dataIndex === 'amount'">
            <strong class="font-number" :class="Number(record.amount) > 0 ? 'is-plus' : Number(record.amount) < 0 ? 'is-minus' : 'is-neutral'">{{ Number(record.amount) > 0 ? '+' : '' }}{{ record.amount }}</strong>
          </template>
          <template v-else-if="column.dataIndex === 'reason'">
            <span>{{ record.reason }}</span>
            <small v-if="record.appealReason" class="my-points__appeal-note">申诉：{{ record.appealReason }}</small>
            <small v-if="record.appealReviewNote" class="my-points__appeal-note">审核：{{ record.appealReviewNote }}</small>
            <span v-if="appealImages(record).length" class="my-points__appeal-thumbs">
              <a v-for="(img, idx) in appealImages(record)" :key="img" :href="img" target="_blank" rel="noopener" :title="`查看申诉凭证 ${idx + 1}`">
                <img :src="img" :alt="`申诉凭证 ${idx + 1}`" />
              </a>
            </span>
          </template>
          <template v-else-if="column.dataIndex === 'action'">
            <button v-if="record.deductionId && (record.deductStatus === 'active' || record.deductStatus === 'rejected')"
              type="button" class="my-points__appeal-btn" @click="openAppeal(String(record.deductionId))">申诉</button>
            <button v-else-if="record.type === 'manual' && Number(record.amount) < 0 && (!record.appealStatus || record.appealStatus === 'none' || record.appealStatus === 'rejected')"
              type="button" class="my-points__appeal-btn" @click="openLedgerAppeal(String(record.id))">
              {{ record.appealStatus === 'rejected' ? '重新申诉' : '申诉' }}
            </button>
            <span v-else-if="record.type === 'manual' && Number(record.amount) < 0 && record.appealStatus === 'appealed'" class="my-points__muted">审核中</span>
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

    <Modal v-model:open="ledgerAppealOpen" title="积分调整申诉"
      :confirm-loading="ledgerAppealing || ledgerUploading > 0" ok-text="提交申诉" @ok="submitLedgerAppealForm">
      <p class="my-points__hint">对管理员手动减分有异议可在此申诉，请说明情况并上传凭证；审核通过后积分自动返还。</p>
      <label class="my-points__field">
        <span>申诉理由 <em>*</em></span>
        <Input.TextArea v-model:value="ledgerAppealReason" :rows="4" :maxlength="500" show-count
          placeholder="如：该次扣分事由与实际不符，已补充证明材料" />
      </label>
      <div class="my-points__field">
        <span>凭证图片（选填，最多 3 张）</span>
        <input ref="ledgerFileInput" type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp"
          class="my-points__file-input" @change="onPickLedgerImages" />
        <div class="my-points__uploader" :class="{ 'is-full': ledgerAppealImages.length >= MAX_IMAGES }"
          @click="openLedgerFilePicker" @dragover.prevent @drop.prevent="onDropLedgerImages">
          <span class="my-points__upload-icon">＋</span>
          <span>{{ ledgerUploading > 0 ? '图片上传中…' : (ledgerAppealImages.length >= MAX_IMAGES ? '已达 3 张上限' : '点击或拖拽上传凭证图片') }}</span>
          <small>jpg / png / gif / webp · 每张不超过 2MB</small>
        </div>
        <div v-if="ledgerAppealImages.length" class="my-points__thumbs">
          <div v-for="img in ledgerAppealImages" :key="img.key" class="my-points__thumb" :title="img.name">
            <img :src="img.url" :alt="img.name" />
            <button type="button" aria-label="移除图片" @click="removeLedgerImage(img.key)">×</button>
          </div>
        </div>
      </div>
    </Modal>

    <Modal v-model:open="applyOpen" title="申请加分" :confirm-loading="applying || uploadingImages > 0" ok-text="提交申请" @ok="submitApply">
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
      <div class="my-points__field">
        <span>凭证图片（选填，最多 3 张）</span>
        <input ref="fileInput" type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp"
          class="my-points__file-input" @change="onPickImages" />
        <div class="my-points__uploader" :class="{ 'is-full': applyImages.length >= MAX_IMAGES }"
          @click="openFilePicker" @dragover.prevent @drop.prevent="onDropImages">
          <span class="my-points__upload-icon">＋</span>
          <span>{{ uploadingImages > 0 ? '图片上传中…' : (applyImages.length >= MAX_IMAGES ? '已达 3 张上限' : '点击或拖拽上传凭证图片') }}</span>
          <small>jpg / png / gif / webp · 每张不超过 2MB</small>
        </div>
        <div v-if="applyImages.length" class="my-points__thumbs">
          <div v-for="img in applyImages" :key="img.key" class="my-points__thumb" :title="img.name">
            <img :src="img.url" :alt="img.name" />
            <button type="button" aria-label="移除图片" @click="removeImage(img.key)">×</button>
          </div>
        </div>
      </div>
      <p v-if="applyItems.length === 0" class="my-points__hint">{{ applyBlockedReason || '当前暂无可用的加分项，请联系家族管理配置。' }}</p>
    </Modal>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.my-points {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: _tokens.$sp-3;
  &__kpis {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-3;
    flex-shrink: 0;
    :deep(.kpi-card) { padding: _tokens.$sp-3 _tokens.$sp-4; }
    :deep(.kpi-card__value) { margin-top: _tokens.$sp-1; font-size: 24px; }
    :deep(.kpi-card__foot) { margin-top: _tokens.$sp-1; }
  }
  &__panel { @include _mixins.card; padding: _tokens.$sp-4; h2 { font-size: 15px; margin-bottom: _tokens.$sp-3; } }
  &__panel--ledger {
    display: flex; flex-direction: column; flex: 1; min-height: 0;
    // 表格内容区撑满卡片剩余高度：不留白、不出内部滚动条；分页位置只由视口决定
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
  &__apply-btn { padding: 8px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; &:disabled { opacity: .5; cursor: not-allowed; } }
  &__apply-hint { color: _tokens.$text-muted; font-size: 11px; }
  &__appeal-btn { padding: 4px 10px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; }
  &__muted { color: _tokens.$text-muted; }
  &__hint { color: _tokens.$text-muted; font-size: 12px; line-height: 1.6; margin-bottom: _tokens.$sp-3; }
  &__filters { display: flex; flex-wrap: wrap; gap: 6px;
    button { display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px;
      border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-pill;
      background: _tokens.$card-white; color: _tokens.$text-secondary; font-size: 12px;
      transition: border-color .15s, background .15s, color .15s;
      span { font-size: 10px; color: _tokens.$text-muted; }
      &:hover { border-color: _tokens.$brand-purple; }
      &.is-active { border-color: _tokens.$brand-purple; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-weight: 600;
        span { color: _tokens.$brand-purple; }
      }
    }
  }
  &__type-cell { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  &__appeal-note { display: block; margin-top: 2px; color: _tokens.$text-muted; font-size: 11px; }
  &__appeal-thumbs { display: inline-flex; gap: 4px; margin-top: 4px;
    a { display: block; width: 30px; height: 30px; overflow: hidden; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-sm; }
    img { display: block; width: 100%; height: 100%; object-fit: cover; }
  }
  &__field { display: block; margin-bottom: _tokens.$sp-4; > span { display: block; margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary;
    em { color: _tokens.$color-danger; font-style: normal; }
  } }
  &__file-input { display: none; }
  &__uploader { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
    padding: _tokens.$sp-3; border: 1px dashed _tokens.$border-color; border-radius: _tokens.$radius-md;
    background: _tokens.$bg-page; color: _tokens.$text-muted; font-size: 12px; text-align: center; cursor: pointer;
    transition: border-color .15s, color .15s;
    &:hover { border-color: _tokens.$brand-purple; color: _tokens.$brand-purple; }
    &.is-full { opacity: .6; cursor: not-allowed; }
    small { font-size: 10px; }
  }
  &__upload-icon { font-size: 18px; line-height: 1; color: _tokens.$brand-purple; }
  &__thumbs { display: flex; flex-wrap: wrap; gap: _tokens.$sp-2; margin-top: _tokens.$sp-2; }
  &__thumb { position: relative; width: 56px; height: 56px; overflow: hidden; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-sm;
    img { display: block; width: 100%; height: 100%; object-fit: cover; }
    button { position: absolute; top: 2px; right: 2px; width: 16px; height: 16px; padding: 0; border-radius: 50%;
      background: rgba(0, 0, 0, .55); color: #fff; font-size: 11px; line-height: 16px; text-align: center; }
  }
}
.is-plus { color: _tokens.$color-success; }
.is-minus { color: _tokens.$brand-coral; }
.is-neutral { color: _tokens.$text-muted; }
@media (max-width: 1100px) { .my-points__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
