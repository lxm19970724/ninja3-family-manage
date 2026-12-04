<<<<<<< HEAD
<script setup lang="ts">
/** 成员管理（画板 03）：搜索筛选排序 + 任命/身份 + 导入差异确认 + 100 人上限 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Select, Modal, message, Upload } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import AppointModal from '@/components/modal/AppointModal.vue'
import AttendanceDrawer from '@/components/AttendanceDrawer.vue'
import { useDemo } from '@/stores/demo'
import { appointableRoles, ROLE_LABEL, useSession } from '@/stores/session'
import { appointMember, fetchAttendanceWarnings, fetchRoleLimits, importMembersDiff, transferLeader } from '@/services/members'
import type { AttendanceWarning, RoleLimitItem } from '@/api/members'
import { parseMemberExcel, parseUidSheet, mergeByUid, computeDiff, type ExcelMemberRow, type ImportDiff } from '@/api/excelMembers'
import { displayName } from '@/utils/displayName'
import { clearToken } from '@/api/token'

const demo = useDemo()
const session = useSession()
const route = useRoute()

const keyword = ref(String(route.query.q ?? ''))
watch(() => route.query.q, (value) => { keyword.value = String(value ?? '') })
const roleFilter = ref('all')
const statusFilter = ref('all')
const sortDesc = ref(false)

const appointed = ref<string | null>(null)
const roleLimits = ref<Record<string, RoleLimitItem>>({})
const transferTarget = ref<string | null>(null)
const transferring = ref(false)
const importOpen = ref(false)
const importing = ref(false)
const parsedRows = ref<ExcelMemberRow[]>([])
const abyssRows = ref<{ uid: string; name: string }[]>([])
const abyssFileName = ref('')
const importFileName = ref('')
const importError = ref('')
const importDiff = ref<ImportDiff | null>(null)
/** 出勤预警：按 UID 统计本月请假（未参与 / 混三）次数 */
const attendanceWarnings = ref<Map<string, AttendanceWarning>>(new Map())
/** 出勤档案抽屉：点击预警胶囊打开，默认展示跨月累计视图 */
const attendanceDrawer = ref<{
  open: boolean
  memberId: string
  name: string
  uid: string
  warning: AttendanceWarning | null
}>({ open: false, memberId: '', name: '', uid: '', warning: null })

function openAttendance(record: Record<string, unknown>): void {
  const uid = String(record.account ?? '')
  attendanceDrawer.value = {
    open: true,
    memberId: String(record.id ?? ''),
    name: String(record.name ?? ''),
    uid,
    warning: attendanceWarnings.value.get(uid) ?? null,
  }
}

/** 战绩表拆分预览：展示「昵称（UID：xxx）」拆分后的独立两列 */
const abyssPreview = computed(() => abyssRows.value.slice(0, 6))

const HONORARY_IDENTITIES = ['豪杰', '精英']
const allIdentities = computed(() => ['族长', '副族长', '长老', ...HONORARY_IDENTITIES, '族员'])
const roleOptions = computed(() => [
  { value: 'all', label: '全部身份' },
  ...allIdentities.value.map((identity) => ({ value: identity, label: identity })),
])
/** 当前操作人可设置的身份：按现有任命权限层级过滤 */
const identityOptions = computed(() => {
  const codes = appointableRoles(session.role) as string[]
  const list: string[] = []
  if (codes.includes('leader')) list.push('族长')
  if (codes.includes('vice')) list.push('副族长')
  if (codes.includes('elder')) list.push('长老')
  if (codes.includes('member')) list.push(...HONORARY_IDENTITIES, '族员')
  return list
})
const statusOptions = [
  { value: 'all', label: '全部状态' },
  { value: 'active', label: '在家族' },
  { value: 'left', label: '已退出' },
  { value: 'removed', label: '已清退' },
]

const STATUS_LABEL: Record<string, string> = { active: '在家族', left: '已退出', removed: '已清退' }

const columns: DataTableColumn[] = [
  { title: '昵称', dataIndex: 'name', width: 190 },
  { title: 'UID', dataIndex: 'account', width: 130 },
  { title: '加入时间', dataIndex: 'join', width: 120 },
  { title: '身份', dataIndex: 'role', width: 160 },
  { title: '出勤预警', dataIndex: 'attendance', width: 130 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '操作', dataIndex: 'actions', width: 170 },
]

/** 唯一身份：管理职位写入 title，普通荣誉也写入 title；未设置时按 role 兜底 */
function identityOf(member: { role: string; title?: string | null }): string {
  return member.title || ROLE_LABEL[member.role as keyof typeof ROLE_LABEL] || member.role
}

/** 身份排序优先级：族长 → 副族长 → 长老 → 固定荣誉身份 → 成员/其他 */
function identityRank(member: { role: string; title?: string | null }): number {
  const identity = identityOf(member)
  const management = ['族长', '副族长', '长老']
  const idx = management.indexOf(identity)
  if (idx >= 0) return idx
  const honoraryIdx = HONORARY_IDENTITIES.indexOf(identity)
  if (honoraryIdx >= 0) return management.length + honoraryIdx
  return management.length + HONORARY_IDENTITIES.length
}

const rows = computed<Record<string, unknown>[]>(() => {
  // 按 UID 去重：同一账号只保留一条（优先保留在职 / 信息更全的记录）
  const seen = new Set<string>()
  const deduped = [...demo.members]
    .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1))
    .filter((member) => {
      const uid = member.account
      if (!uid) return true
      if (seen.has(uid)) return false
      seen.add(uid)
      return true
    })
  const list = deduped.filter((member) => {
    if (roleFilter.value !== 'all' && identityOf(member) !== roleFilter.value) return false
    if (statusFilter.value !== 'all' && member.status !== statusFilter.value) return false
    const query = keyword.value.trim().toLowerCase()
    return !query || [member.name, member.account, member.title, member.team ?? ''].some((value) => value.toLowerCase().includes(query))
  })
  /** 排序：身份优先级为主，请假次数在同身份组内作为次要键；退出成员始终排最后 */
  const sorted = [...list].sort((a, b) => {
    const statusDiff = (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1)
    if (statusDiff) return statusDiff
    const rankDiff = identityRank(a) - identityRank(b)
    if (rankDiff) return rankDiff
    if (sortDesc.value) {
      return (attendanceWarnings.value.get(b.account)?.leaveCount ?? 0)
        - (attendanceWarnings.value.get(a.account)?.leaveCount ?? 0)
    }
    return 0
  })
  return sorted.map((member) => {
    const warning = attendanceWarnings.value.get(member.account)
    return {
      id: member.id,
      name: member.nameDisplay,
      avatar: member.avatar,
      account: member.account,
      join: member.join,
      role: member.role,
      displayTitle: identityOf(member),
      title: member.title,
      leaveCount: warning?.leaveCount ?? 0,
      approvedLeave: warning?.approvedLeaveCount ?? 0,
      unexcusedLeave: warning?.unexcusedLeaveCount ?? 0,
      unmarkedLeave: warning?.unmarkedLeaveCount ?? 0,
      leaveTotal: warning?.totalSessions ?? 0,
      weeklyLeaveCount: warning?.weeklyLeaveCount ?? 0,
      weeklyThreshold: warning?.weeklyThreshold ?? 1,
      leaveLevel: warning?.level ?? 'normal',
      leaveThreshold: warning?.threshold ?? 0,
      leaveRuleName: warning?.ruleName ?? '',
      status: member.status,
      canTransfer: session.role === 'leader' && member.status === 'active'
        && member.account !== session.account && member.role !== 'leader' && member.role !== 'admin',
      actions: 'actions',
    }
  })
})

/** 出勤预警悬浮说明：缺勤总数 + 请假 / 未请假 / 未标记拆分 + 扣分线 */
function warningTip(record: Record<string, unknown>): string {
  const leave = Number(record.leaveCount ?? 0)
  const total = Number(record.leaveTotal ?? 0)
  const weekly = Number(record.weeklyLeaveCount ?? 0)
  const weeklyLimit = Number(record.weeklyThreshold ?? 1)
  const threshold = Number(record.leaveThreshold ?? 0)
  const base = `本月缺勤 ${leave}/${total} 次（请假 ${Number(record.approvedLeave ?? 0)} 次 / 未请假 ${Number(record.unexcusedLeave ?? 0)} 次 / 未标记 ${Number(record.unmarkedLeave ?? 0)} 次），单周最多 ${weekly} 次（上限 ${weeklyLimit}）`
  return record.leaveLevel === 'normal'
    ? `${base}，再缺勤 ${Math.max(0, threshold - leave)} 次达到自动扣分线 ${threshold} 次`
    : `${base}，已达扣分线 ${threshold} 次；次数过多可能被家族清退`
}

/** 页头摘要：按 UID 去重后统计在家族 / 退出人数（与列表口径一致） */
const memberCounts = computed(() => {
  const seen = new Set<string>()
  let active = 0
  let left = 0
  for (const member of demo.members) {
    const key = member.account || member.id
    if (seen.has(key)) continue
    seen.add(key)
    if (member.status === 'active') active++
    else if (member.status === 'left') left++
  }
  return { active, left }
})

function memberById(id: unknown): typeof demo.members[number] | null {
  return demo.members.find((member) => member.id === id) ?? null
}

async function loadRoleLimits(): Promise<void> {
  roleLimits.value = await fetchRoleLimits()
}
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
  const toolbar = heightOf('.members__toolbar')
  const thead = heightOf('.ant-table-thead')
  const pagination = heightOf('.ant-pagination')
  const row = heightOf('.ant-table-tbody tr') || 42
  // 工具栏下边距 16px + 分页上边距 12px
  const available = el.clientHeight - padding - toolbar - thead - pagination - 28
  const next = Math.max(3, Math.min(20, Math.floor(available / row)))
  if (next !== pageSize.value) pageSize.value = next
}

onMounted(async () => {
  await Promise.all([loadRoleLimits(), fetchAttendanceWarnings().then((map) => { attendanceWarnings.value = map })])
  await nextTick()
  fitPageSize()
  if (panelRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => fitPageSize())
    resizeObserver.observe(panelRef.value)
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())

async function onAppoint(identity: string): Promise<void> {
  const member = memberById(appointed.value)
  appointed.value = null
  if (!member) return
  const result = await appointMember(member.id, identity, session.account || '演示管理员')
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await loadRoleLimits()
}

/** 族长转让：二次确认后提交，成功后清本地会话引导双方重新登录 */
async function onTransferLeader(): Promise<void> {
  const member = memberById(transferTarget.value)
  if (!member) { transferring.value = false; return }
  transferring.value = true
  try {
    const result = await transferLeader(member.id)
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) {
      transferTarget.value = null
      clearToken()
      window.setTimeout(() => { window.location.href = '/login' }, 800)
    }
  } finally {
    transferring.value = false
  }
}

function openImport(): void {
  parsedRows.value = []
  abyssRows.value = []
  abyssFileName.value = ''
  importDiff.value = null
  importFileName.value = ''
  importError.value = ''
  importOpen.value = true
}

/** 重新计算差异：用户表 + 战绩表按 UID 合并去重后与现有成员比对 */
function recalcDiff(): void {
  const merged = mergeByUid(parsedRows.value, abyssRows.value)
  importDiff.value = computeDiff(merged, demo.members)
}

/** 选择用户表：解析后立即计算差异（不含写操作） */
async function onPickFile(file: File): Promise<boolean> {
  importError.value = ''
  const parsed = await parseMemberExcel(file)
  if (parsed.error) {
    importError.value = parsed.error
    message.error(parsed.error)
    return false
  }
  importFileName.value = parsed.fileName
  parsedRows.value = parsed.rows
  recalcDiff()
  message.success(`已解析用户表 ${parsed.rows.length} 行：新增 ${importDiff.value?.toAdd.length ?? 0} / 退出 ${importDiff.value?.toRemove.length ?? 0}`)
  return false
}

/** 选择深渊战绩表：提取 UID 按 UID 去重合并，新 UID 标记新加入，旧表缺失标记退出家族 */
async function onPickAbyssFile(file: File): Promise<boolean> {
  importError.value = ''
  const parsed = await parseUidSheet(file)
  if (parsed.error) {
    importError.value = parsed.error
    message.error(parsed.error)
    return false
  }
  abyssFileName.value = parsed.fileName
  abyssRows.value = parsed.rows
  recalcDiff()
  message.success(`已解析战绩表 ${parsed.rows.length} 个 UID，按 UID 去重合并：新增 ${importDiff.value?.toAdd.length ?? 0} / 退出 ${importDiff.value?.toRemove.length ?? 0}`)
  return false
}

async function onConfirmImport(): Promise<void> {
  if (!importDiff.value) { message.warning('请先上传成员表 Excel'); return }
  const { toAdd, toRemove } = importDiff.value
  if (toAdd.length === 0 && toRemove.length === 0) {
    message.info('成员表与当前名单无差异，无需导入')
    importOpen.value = false
    return
  }
  importing.value = true
  try {
    const result = await importMembersDiff(
      toAdd.map((r) => ({ ...r })),
      toRemove.map((m) => m.id),
      importDiff.value.allUids,
      importFileName.value,
    )
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) importOpen.value = false
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <main class="members">
    <PageHeader title="成员管理" :subtitle="`在家族 ${memberCounts.active} 人 · 退出 ${memberCounts.left} 人`" eyebrow="MEMBERS">
      <template #actions>
        <button type="button" class="members__btn" @click="openImport">导入成员表</button>
      </template>
    </PageHeader>

    <section ref="panelRef" class="members__panel">
      <div class="members__toolbar">
        <input v-model="keyword" class="members__search" placeholder="搜索昵称 / UID / 身份" />
        <Select v-model:value="roleFilter" :options="roleOptions" class="members__select" />
        <Select v-model:value="statusFilter" :options="statusOptions" class="members__select" />
        <button type="button" class="members__sort" @click="sortDesc = !sortDesc">请假{{ sortDesc ? '↓' : '↑' }}</button>
        <span class="members__count">共 {{ rows.length }} 人</span>
      </div>

      <DataTable :columns="columns" :rows="rows" :searchable="false" :page-size="pageSize">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <div class="members__name">
              <AvatarBubble :name="String(record.name)" :avatar="record.avatar" :size="28" />
              <span>{{ record.name }}</span>
            </div>
          </template>
          <template v-else-if="column.dataIndex === 'role'">
            <strong>{{ record.displayTitle }}</strong>
          </template>
          <template v-else-if="column.dataIndex === 'attendance'">
            <a-tooltip
              v-if="record.leaveCount > 0"
              :title="`${warningTip(record)}｜点击查看累计出勤档案`"
            >
              <button type="button" class="members__attendance" :class="`is-${record.leaveLevel}`" @click="openAttendance(record)">
                <i class="members__attendance-dot" />
                缺勤 {{ record.leaveCount }} 次
              </button>
            </a-tooltip>
            <button v-else type="button" class="members__muted members__attendance-empty" title="查看出勤档案" @click="openAttendance(record)">—</button>
          </template>
          <template v-else-if="column.dataIndex === 'status'">
            <StatusTag :value="String(record.status)" :label="STATUS_LABEL[String(record.status)] ?? String(record.status)" />
          </template>
          <template v-else-if="column.dataIndex === 'actions'">
            <div class="members__actions">
              <button type="button" :disabled="identityOptions.length === 0" @click="appointed = String(record.id)">设置身份</button>
              <button v-if="record.canTransfer" type="button" class="members__transfer" @click="transferTarget = String(record.id)">转让族长</button>
            </div>
          </template>
        </template>
      </DataTable>
    </section>

    <AppointModal
      :open="appointed !== null"
      :member-name="memberById(appointed)?.nameDisplay ?? ''"
      :identities="identityOptions"
      :quotas="roleLimits"
      :current-identity="memberById(appointed)?.title ?? memberById(appointed)?.role ?? ''"
      @confirm="onAppoint"
      @cancel="appointed = null"
    />

    <Modal
      :open="transferTarget !== null"
      title="确认转让族长"
      ok-text="确认转让"
      cancel-text="取消"
      :confirm-loading="transferring"
      :ok-button-props="{ danger: true }"
      width="480px"
      @ok="onTransferLeader"
      @cancel="transferTarget = null"
    >
      <div class="members__transfer-tip">
        <p>确定将族长位置转让给 <b>{{ displayName(memberById(transferTarget)?.nameDisplay) }}</b> 吗？</p>
        <p>转让后你将<b>降为普通成员</b>，对方成为新族长。双方当前登录都会失效，需要重新登录。</p>
        <p class="members__transfer-warn">此操作会立即生效，请谨慎确认。</p>
      </div>
    </Modal>

    <Modal
      :open="importOpen"
      title="导入成员表 Excel"
      :ok-text="`确认导入${importDiff ? `（新增 ${importDiff.toAdd.length} / 退出 ${importDiff.toRemove.length}）` : ''}`"
      :confirm-loading="importing"
      :ok-button-props="{ disabled: !importDiff || (importDiff.toAdd.length === 0 && importDiff.toRemove.length === 0) }"
      width="640px"
      @ok="onConfirmImport"
      @cancel="importOpen = false"
    >
      <div class="members__import">
        <Upload.Dragger
          :show-upload-list="false"
          :before-upload="onPickFile"
          accept=".xlsx,.xls,.csv"
        >
          <p class="members__upload-icon">↑</p>
          <p>点击或拖拽成员表 Excel 到此处（.xlsx / .xls / .csv）</p>
          <p class="members__upload-hint">表头需包含「UID」「昵称」「成员加入时间」等列；未匹配的列将忽略</p>
        </Upload.Dragger>

        <div class="members__second-upload">
          <p class="members__upload-title">② 再上传深渊战绩表（可选，按 UID 合并去重）</p>
          <Upload.Dragger :show-upload-list="false" :before-upload="onPickAbyssFile" accept=".xlsx,.xls,.csv">
            <p class="members__upload-icon">↑</p>
            <p>{{ abyssFileName || '点击或拖拽深渊挑战战绩表（提取 UID 合并）' }}</p>
            <p class="members__upload-hint">自动识别标题行下的「名次 / 昵称（UID：） / 伤害」表头，将昵称与 UID 拆成两列后按 UID 去重</p>
          </Upload.Dragger>
          <div v-if="abyssPreview.length" class="members__uid-preview">
            <p class="members__uid-preview-title">拆分预览（前 {{ abyssPreview.length }} 行 · 共 {{ abyssRows.length }} 个 UID）</p>
            <div class="members__uid-preview-head"><span>昵称</span><span>UID</span></div>
            <div v-for="row in abyssPreview" :key="row.uid" class="members__uid-preview-row">
              <span>{{ row.name || '—' }}</span><span class="font-number">{{ row.uid }}</span>
            </div>
          </div>
        </div>

        <p v-if="importError" class="members__import-error">{{ importError }}</p>

        <template v-if="importDiff">
          <div class="members__diff-summary">
            <span>文件：<b>{{ importFileName }}</b></span>
            <span>解析 {{ parsedRows.length }} 行 · 当前 {{ importDiff.existingCount }} 人</span>
            <span class="members__diff-add">新增 {{ importDiff.toAdd.length }}</span>
            <span class="members__diff-remove">退出 {{ importDiff.toRemove.length }}</span>
          </div>
          <div v-if="importDiff.toAdd.length" class="members__diff-block">
            <h4>将新增（前 8 行）</h4>
            <ul>
              <li v-for="(r, i) in importDiff.toAdd.slice(0, 8)" :key="i">
                {{ displayName(r.name || r.uid) }} <small v-if="r.uid">· UID {{ r.uid }}</small>
                <small v-if="r.join"> · {{ r.join }}</small>
              </li>
            </ul>
            <p v-if="importDiff.toAdd.length > 8" class="members__upload-hint">… 其余 {{ importDiff.toAdd.length - 8 }} 人</p>
          </div>
          <div v-if="importDiff.toRemove.length" class="members__diff-block">
            <h4>将标记退出（前 8 行）</h4>
            <ul>
              <li v-for="m in importDiff.toRemove.slice(0, 8)" :key="m.id">{{ m.nameDisplay }} · UID {{ m.account }}</li>
            </ul>
            <p v-if="importDiff.toRemove.length > 8" class="members__upload-hint">… 其余 {{ importDiff.toRemove.length - 8 }} 人</p>
          </div>
          <p class="members__upload-hint">确认后写入后端。</p>
        </template>
      </div>
    </Modal>

    <AttendanceDrawer
      :open="attendanceDrawer.open"
      :member-id="attendanceDrawer.memberId"
      :name="attendanceDrawer.name"
      :uid="attendanceDrawer.uid"
      :warning="attendanceDrawer.warning"
      @update:open="attendanceDrawer.open = $event"
    />
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.members {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  :deep(.page-header) { flex-shrink: 0; }

  &__btn, &__sort { padding: 8px 14px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; }
  &__sort { background: _tokens.$card-white; color: _tokens.$brand-purple; border: 1px solid _tokens.$border-color; }
  &__panel {
    @include _mixins.card;
    display: flex; flex-direction: column; flex: 1; min-height: 0;
    padding: _tokens.$sp-4;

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
  &__toolbar { @include _mixins.flex-between; gap: _tokens.$sp-3; margin-bottom: _tokens.$sp-4; flex-shrink: 0; flex-wrap: wrap; }
  &__search { width: 240px; padding: 7px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 12px; }
  &__select { width: 130px; }
  &__count { color: _tokens.$text-muted; font-size: 12px; }
  &__name { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; }
  &__actions { display: flex; gap: _tokens.$sp-2; flex-wrap: wrap; button { padding: 3px 9px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &:disabled { opacity: .4; cursor: not-allowed; } } }
  &__transfer { background: rgba(_tokens.$color-danger, .1) !important; color: _tokens.$color-danger !important; }
  &__transfer-tip { font-size: 13px; line-height: 1.7; p { margin: 6px 0; } }
  &__transfer-warn { color: _tokens.$color-danger; }
  &__title-select { width: 100%; }
  &__import { padding: 4px 0; }
  &__upload-icon { font-size: 30px; color: _tokens.$brand-purple; margin: 0; }
  &__upload-hint { color: _tokens.$text-muted; font-size: 11px; margin: 4px 0 0; }
  &__import-error { color: #cf1322; font-size: 12px; margin: 10px 0 0; }
  &__diff-summary { display: flex; gap: 16px; flex-wrap: wrap; margin: 14px 0; font-size: 12px; align-items: center; }
  &__diff-add { color: #389e0d; font-weight: 600; }
  &__diff-remove { color: #cf1322; font-weight: 600; }
  &__second-upload { margin-top: _tokens.$sp-4; padding-top: _tokens.$sp-4; border-top: 1px dashed _tokens.$border-color; }
  &__uid-preview { margin-top: _tokens.$sp-3; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; overflow: hidden; font-size: 11px; }
  &__uid-preview-title { margin: 0; padding: 6px 10px; background: _tokens.$bg-page; color: _tokens.$text-muted; }
  &__uid-preview-head, &__uid-preview-row { display: grid; grid-template-columns: 1fr 1fr; gap: _tokens.$sp-2; padding: 5px 10px; }
  &__uid-preview-head { color: _tokens.$text-muted; border-bottom: 1px solid _tokens.$border-color; }
  &__uid-preview-row + &__uid-preview-row { border-top: 1px solid _tokens.$border-color; }
  &__upload-title { margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; font-weight: 600; }
  &__attendance {
    display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px;
    border: none; border-radius: 999px;
    font-size: 11px; font-weight: 600; white-space: nowrap; cursor: pointer;
    &-empty { border: none; background: transparent; cursor: pointer; }
    &-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
    &.is-normal { background: rgba(_tokens.$text-secondary, .1); color: _tokens.$text-secondary; }
    &.is-warning { background: rgba(_tokens.$brand-yellow, .16); color: #8a6d00; }
    &.is-danger { background: rgba(_tokens.$color-danger, .12); color: _tokens.$color-danger; }
  }
  &__muted { color: _tokens.$text-muted; }
  &__diff-block {
    margin: 10px 0; padding: 10px 12px; background: _tokens.$card-white; border-radius: _tokens.$radius-md;
    h4 { margin: 0 0 6px; font-size: 12px; }
    ul { margin: 0; padding-left: 18px; font-size: 12px; max-height: 150px; overflow: auto; }
    li { padding: 1px 0; small { color: _tokens.$text-muted; } }
  }
}
</style>
=======
<script setup lang="ts">
/** 成员管理（画板 03）：搜索筛选排序 + 任命/身份 + 导入差异确认 + 100 人上限 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Select, Modal, message, Upload } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import AppointModal from '@/components/modal/AppointModal.vue'
import { useDemo } from '@/stores/demo'
import { appointableRoles, ROLE_LABEL, useSession } from '@/stores/session'
import { appointMember, fetchAttendanceWarnings, fetchRoleLimits, importMembersDiff, transferLeader } from '@/services/members'
import type { AttendanceWarning, RoleLimitItem } from '@/api/members'
import { parseMemberExcel, parseUidSheet, mergeByUid, computeDiff, type ExcelMemberRow, type ImportDiff } from '@/api/excelMembers'
import { displayName } from '@/utils/displayName'
import { clearToken } from '@/api/token'

const demo = useDemo()
const session = useSession()
const route = useRoute()

const keyword = ref(String(route.query.q ?? ''))
watch(() => route.query.q, (value) => { keyword.value = String(value ?? '') })
const roleFilter = ref('all')
const statusFilter = ref('all')
const sortDesc = ref(false)

const appointed = ref<string | null>(null)
const roleLimits = ref<Record<string, RoleLimitItem>>({})
const transferTarget = ref<string | null>(null)
const transferring = ref(false)
const importOpen = ref(false)
const importing = ref(false)
const parsedRows = ref<ExcelMemberRow[]>([])
const abyssRows = ref<{ uid: string; name: string }[]>([])
const abyssFileName = ref('')
const importFileName = ref('')
const importError = ref('')
const importDiff = ref<ImportDiff | null>(null)
/** 出勤预警：按 UID 统计本月请假（未参与 / 混三）次数 */
const attendanceWarnings = ref<Map<string, AttendanceWarning>>(new Map())

/** 战绩表拆分预览：展示「昵称（UID：xxx）」拆分后的独立两列 */
const abyssPreview = computed(() => abyssRows.value.slice(0, 6))

const HONORARY_IDENTITIES = ['豪杰', '精英']
const allIdentities = computed(() => ['族长', '副族长', '长老', ...HONORARY_IDENTITIES, '族员'])
const roleOptions = computed(() => [
  { value: 'all', label: '全部身份' },
  ...allIdentities.value.map((identity) => ({ value: identity, label: identity })),
])
/** 当前操作人可设置的身份：按现有任命权限层级过滤 */
const identityOptions = computed(() => {
  const codes = appointableRoles(session.role) as string[]
  const list: string[] = []
  if (codes.includes('leader')) list.push('族长')
  if (codes.includes('vice')) list.push('副族长')
  if (codes.includes('elder')) list.push('长老')
  if (codes.includes('member')) list.push(...HONORARY_IDENTITIES, '族员')
  return list
})
const statusOptions = [
  { value: 'all', label: '全部状态' },
  { value: 'active', label: '在家族' },
  { value: 'left', label: '已退出' },
  { value: 'removed', label: '已清退' },
]

const STATUS_LABEL: Record<string, string> = { active: '在家族', left: '已退出', removed: '已清退' }

const columns: DataTableColumn[] = [
  { title: '昵称', dataIndex: 'name', width: 190 },
  { title: 'UID', dataIndex: 'account', width: 130 },
  { title: '加入时间', dataIndex: 'join', width: 120 },
  { title: '身份', dataIndex: 'role', width: 160 },
  { title: '出勤预警', dataIndex: 'attendance', width: 130 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '操作', dataIndex: 'actions', width: 170 },
]

/** 唯一身份：管理职位写入 title，普通荣誉也写入 title；未设置时按 role 兜底 */
function identityOf(member: { role: string; title?: string | null }): string {
  return member.title || ROLE_LABEL[member.role as keyof typeof ROLE_LABEL] || member.role
}

/** 身份排序优先级：族长 → 副族长 → 长老 → 固定荣誉身份 → 成员/其他 */
function identityRank(member: { role: string; title?: string | null }): number {
  const identity = identityOf(member)
  const management = ['族长', '副族长', '长老']
  const idx = management.indexOf(identity)
  if (idx >= 0) return idx
  const honoraryIdx = HONORARY_IDENTITIES.indexOf(identity)
  if (honoraryIdx >= 0) return management.length + honoraryIdx
  return management.length + HONORARY_IDENTITIES.length
}

const rows = computed<Record<string, unknown>[]>(() => {
  // 按 UID 去重：同一账号只保留一条（优先保留在职 / 信息更全的记录）
  const seen = new Set<string>()
  const deduped = [...demo.members]
    .sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1))
    .filter((member) => {
      const uid = member.account
      if (!uid) return true
      if (seen.has(uid)) return false
      seen.add(uid)
      return true
    })
  const list = deduped.filter((member) => {
    if (roleFilter.value !== 'all' && identityOf(member) !== roleFilter.value) return false
    if (statusFilter.value !== 'all' && member.status !== statusFilter.value) return false
    const query = keyword.value.trim().toLowerCase()
    return !query || [member.name, member.account, member.title, member.team ?? ''].some((value) => value.toLowerCase().includes(query))
  })
  /** 排序：身份优先级为主，请假次数在同身份组内作为次要键；退出成员始终排最后 */
  const sorted = [...list].sort((a, b) => {
    const statusDiff = (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1)
    if (statusDiff) return statusDiff
    const rankDiff = identityRank(a) - identityRank(b)
    if (rankDiff) return rankDiff
    if (sortDesc.value) {
      return (attendanceWarnings.value.get(b.account)?.leaveCount ?? 0)
        - (attendanceWarnings.value.get(a.account)?.leaveCount ?? 0)
    }
    return 0
  })
  return sorted.map((member) => {
    const warning = attendanceWarnings.value.get(member.account)
    return {
      id: member.id,
      name: member.nameDisplay,
      avatar: member.avatar,
      account: member.account,
      join: member.join,
      role: member.role,
      displayTitle: identityOf(member),
      title: member.title,
      leaveCount: warning?.leaveCount ?? 0,
      leaveTotal: warning?.totalSessions ?? 0,
      weeklyLeaveCount: warning?.weeklyLeaveCount ?? 0,
      weeklyThreshold: warning?.weeklyThreshold ?? 1,
      leaveLevel: warning?.level ?? 'normal',
      leaveThreshold: warning?.threshold ?? 0,
      leaveRuleName: warning?.ruleName ?? '',
      status: member.status,
      canTransfer: session.role === 'leader' && member.status === 'active'
        && member.account !== session.account && member.role !== 'leader' && member.role !== 'admin',
      actions: 'actions',
    }
  })
})

/** 页头摘要：按 UID 去重后统计在家族 / 退出人数（与列表口径一致） */
const memberCounts = computed(() => {
  const seen = new Set<string>()
  let active = 0
  let left = 0
  for (const member of demo.members) {
    const key = member.account || member.id
    if (seen.has(key)) continue
    seen.add(key)
    if (member.status === 'active') active++
    else if (member.status === 'left') left++
  }
  return { active, left }
})

function memberById(id: unknown): typeof demo.members[number] | null {
  return demo.members.find((member) => member.id === id) ?? null
}

async function loadRoleLimits(): Promise<void> {
  roleLimits.value = await fetchRoleLimits()
}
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
  const toolbar = heightOf('.members__toolbar')
  const thead = heightOf('.ant-table-thead')
  const pagination = heightOf('.ant-pagination')
  const row = heightOf('.ant-table-tbody tr') || 42
  // 工具栏下边距 16px + 分页上边距 12px
  const available = el.clientHeight - padding - toolbar - thead - pagination - 28
  const next = Math.max(3, Math.min(20, Math.floor(available / row)))
  if (next !== pageSize.value) pageSize.value = next
}

onMounted(async () => {
  await Promise.all([loadRoleLimits(), fetchAttendanceWarnings().then((map) => { attendanceWarnings.value = map })])
  await nextTick()
  fitPageSize()
  if (panelRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => fitPageSize())
    resizeObserver.observe(panelRef.value)
  }
})
onBeforeUnmount(() => resizeObserver?.disconnect())

async function onAppoint(identity: string): Promise<void> {
  const member = memberById(appointed.value)
  appointed.value = null
  if (!member) return
  const result = await appointMember(member.id, identity, session.account || '演示管理员')
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await loadRoleLimits()
}

/** 族长转让：二次确认后提交，成功后清本地会话引导双方重新登录 */
async function onTransferLeader(): Promise<void> {
  const member = memberById(transferTarget.value)
  if (!member) { transferring.value = false; return }
  transferring.value = true
  try {
    const result = await transferLeader(member.id)
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) {
      transferTarget.value = null
      clearToken()
      window.setTimeout(() => { window.location.href = '/login' }, 800)
    }
  } finally {
    transferring.value = false
  }
}

function openImport(): void {
  parsedRows.value = []
  abyssRows.value = []
  abyssFileName.value = ''
  importDiff.value = null
  importFileName.value = ''
  importError.value = ''
  importOpen.value = true
}

/** 重新计算差异：用户表 + 战绩表按 UID 合并去重后与现有成员比对 */
function recalcDiff(): void {
  const merged = mergeByUid(parsedRows.value, abyssRows.value)
  importDiff.value = computeDiff(merged, demo.members)
}

/** 选择用户表：解析后立即计算差异（不含写操作） */
async function onPickFile(file: File): Promise<boolean> {
  importError.value = ''
  const parsed = await parseMemberExcel(file)
  if (parsed.error) {
    importError.value = parsed.error
    message.error(parsed.error)
    return false
  }
  importFileName.value = parsed.fileName
  parsedRows.value = parsed.rows
  recalcDiff()
  message.success(`已解析用户表 ${parsed.rows.length} 行：新增 ${importDiff.value?.toAdd.length ?? 0} / 退出 ${importDiff.value?.toRemove.length ?? 0}`)
  return false
}

/** 选择深渊战绩表：提取 UID 按 UID 去重合并，新 UID 标记新加入，旧表缺失标记退出家族 */
async function onPickAbyssFile(file: File): Promise<boolean> {
  importError.value = ''
  const parsed = await parseUidSheet(file)
  if (parsed.error) {
    importError.value = parsed.error
    message.error(parsed.error)
    return false
  }
  abyssFileName.value = parsed.fileName
  abyssRows.value = parsed.rows
  recalcDiff()
  message.success(`已解析战绩表 ${parsed.rows.length} 个 UID，按 UID 去重合并：新增 ${importDiff.value?.toAdd.length ?? 0} / 退出 ${importDiff.value?.toRemove.length ?? 0}`)
  return false
}

async function onConfirmImport(): Promise<void> {
  if (!importDiff.value) { message.warning('请先上传成员表 Excel'); return }
  const { toAdd, toRemove } = importDiff.value
  if (toAdd.length === 0 && toRemove.length === 0) {
    message.info('成员表与当前名单无差异，无需导入')
    importOpen.value = false
    return
  }
  importing.value = true
  try {
    const result = await importMembersDiff(
      toAdd.map((r) => ({ ...r })),
      toRemove.map((m) => m.id),
      importDiff.value.allUids,
      importFileName.value,
    )
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) importOpen.value = false
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <main class="members">
    <PageHeader title="成员管理" :subtitle="`在家族 ${memberCounts.active} 人 · 退出 ${memberCounts.left} 人`" eyebrow="MEMBERS">
      <template #actions>
        <button type="button" class="members__btn" @click="openImport">导入成员表</button>
      </template>
    </PageHeader>

    <section ref="panelRef" class="members__panel">
      <div class="members__toolbar">
        <input v-model="keyword" class="members__search" placeholder="搜索昵称 / UID / 身份" />
        <Select v-model:value="roleFilter" :options="roleOptions" class="members__select" />
        <Select v-model:value="statusFilter" :options="statusOptions" class="members__select" />
        <button type="button" class="members__sort" @click="sortDesc = !sortDesc">请假{{ sortDesc ? '↓' : '↑' }}</button>
        <span class="members__count">共 {{ rows.length }} 人</span>
      </div>

      <DataTable :columns="columns" :rows="rows" :searchable="false" :page-size="pageSize">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'name'">
            <div class="members__name">
              <AvatarBubble :name="String(record.name)" :avatar="record.avatar" :size="28" />
              <span>{{ record.name }}</span>
            </div>
          </template>
          <template v-else-if="column.dataIndex === 'role'">
            <strong>{{ record.displayTitle }}</strong>
          </template>
          <template v-else-if="column.dataIndex === 'attendance'">
            <a-tooltip
              v-if="record.leaveCount > 0"
              :title="record.leaveLevel === 'normal'
                ? `本月缺勤 ${record.leaveCount}/${record.leaveTotal} 次（未参与或挑战不足），单周最多 ${record.weeklyLeaveCount} 次（上限 ${record.weeklyThreshold}），再缺勤 ${Math.max(0, record.leaveThreshold - record.leaveCount)} 次达到自动扣分线 ${record.leaveThreshold} 次`
                : `本月缺勤 ${record.leaveCount}/${record.leaveTotal} 次（未参与或挑战不足），单周最多 ${record.weeklyLeaveCount} 次（上限 ${record.weeklyThreshold}），已达扣分线 ${record.leaveThreshold} 次；次数过多可能被家族清退`"
            >
              <span class="members__attendance" :class="`is-${record.leaveLevel}`">
                <i class="members__attendance-dot" />
                缺勤 {{ record.leaveCount }} 次
              </span>
            </a-tooltip>
            <span v-else class="members__muted">—</span>
          </template>
          <template v-else-if="column.dataIndex === 'status'">
            <StatusTag :value="String(record.status)" :label="STATUS_LABEL[String(record.status)] ?? String(record.status)" />
          </template>
          <template v-else-if="column.dataIndex === 'actions'">
            <div class="members__actions">
              <button type="button" :disabled="identityOptions.length === 0" @click="appointed = String(record.id)">设置身份</button>
              <button v-if="record.canTransfer" type="button" class="members__transfer" @click="transferTarget = String(record.id)">转让族长</button>
            </div>
          </template>
        </template>
      </DataTable>
    </section>

    <AppointModal
      :open="appointed !== null"
      :member-name="memberById(appointed)?.nameDisplay ?? ''"
      :identities="identityOptions"
      :quotas="roleLimits"
      :current-identity="memberById(appointed)?.title ?? memberById(appointed)?.role ?? ''"
      @confirm="onAppoint"
      @cancel="appointed = null"
    />

    <Modal
      :open="transferTarget !== null"
      title="确认转让族长"
      ok-text="确认转让"
      cancel-text="取消"
      :confirm-loading="transferring"
      :ok-button-props="{ danger: true }"
      width="480px"
      @ok="onTransferLeader"
      @cancel="transferTarget = null"
    >
      <div class="members__transfer-tip">
        <p>确定将族长位置转让给 <b>{{ displayName(memberById(transferTarget)?.nameDisplay) }}</b> 吗？</p>
        <p>转让后你将<b>降为普通成员</b>，对方成为新族长。双方当前登录都会失效，需要重新登录。</p>
        <p class="members__transfer-warn">此操作会立即生效，请谨慎确认。</p>
      </div>
    </Modal>

    <Modal
      :open="importOpen"
      title="导入成员表 Excel"
      :ok-text="`确认导入${importDiff ? `（新增 ${importDiff.toAdd.length} / 退出 ${importDiff.toRemove.length}）` : ''}`"
      :confirm-loading="importing"
      :ok-button-props="{ disabled: !importDiff || (importDiff.toAdd.length === 0 && importDiff.toRemove.length === 0) }"
      width="640px"
      @ok="onConfirmImport"
      @cancel="importOpen = false"
    >
      <div class="members__import">
        <Upload.Dragger
          :show-upload-list="false"
          :before-upload="onPickFile"
          accept=".xlsx,.xls,.csv"
        >
          <p class="members__upload-icon">↑</p>
          <p>点击或拖拽成员表 Excel 到此处（.xlsx / .xls / .csv）</p>
          <p class="members__upload-hint">表头需包含「UID」「昵称」「成员加入时间」等列；未匹配的列将忽略</p>
        </Upload.Dragger>

        <div class="members__second-upload">
          <p class="members__upload-title">② 再上传深渊战绩表（可选，按 UID 合并去重）</p>
          <Upload.Dragger :show-upload-list="false" :before-upload="onPickAbyssFile" accept=".xlsx,.xls,.csv">
            <p class="members__upload-icon">↑</p>
            <p>{{ abyssFileName || '点击或拖拽深渊挑战战绩表（提取 UID 合并）' }}</p>
            <p class="members__upload-hint">自动识别标题行下的「名次 / 昵称（UID：） / 伤害」表头，将昵称与 UID 拆成两列后按 UID 去重</p>
          </Upload.Dragger>
          <div v-if="abyssPreview.length" class="members__uid-preview">
            <p class="members__uid-preview-title">拆分预览（前 {{ abyssPreview.length }} 行 · 共 {{ abyssRows.length }} 个 UID）</p>
            <div class="members__uid-preview-head"><span>昵称</span><span>UID</span></div>
            <div v-for="row in abyssPreview" :key="row.uid" class="members__uid-preview-row">
              <span>{{ row.name || '—' }}</span><span class="font-number">{{ row.uid }}</span>
            </div>
          </div>
        </div>

        <p v-if="importError" class="members__import-error">{{ importError }}</p>

        <template v-if="importDiff">
          <div class="members__diff-summary">
            <span>文件：<b>{{ importFileName }}</b></span>
            <span>解析 {{ parsedRows.length }} 行 · 当前 {{ importDiff.existingCount }} 人</span>
            <span class="members__diff-add">新增 {{ importDiff.toAdd.length }}</span>
            <span class="members__diff-remove">退出 {{ importDiff.toRemove.length }}</span>
          </div>
          <div v-if="importDiff.toAdd.length" class="members__diff-block">
            <h4>将新增（前 8 行）</h4>
            <ul>
              <li v-for="(r, i) in importDiff.toAdd.slice(0, 8)" :key="i">
                {{ displayName(r.name || r.uid) }} <small v-if="r.uid">· UID {{ r.uid }}</small>
                <small v-if="r.join"> · {{ r.join }}</small>
              </li>
            </ul>
            <p v-if="importDiff.toAdd.length > 8" class="members__upload-hint">… 其余 {{ importDiff.toAdd.length - 8 }} 人</p>
          </div>
          <div v-if="importDiff.toRemove.length" class="members__diff-block">
            <h4>将标记退出（前 8 行）</h4>
            <ul>
              <li v-for="m in importDiff.toRemove.slice(0, 8)" :key="m.id">{{ m.nameDisplay }} · UID {{ m.account }}</li>
            </ul>
            <p v-if="importDiff.toRemove.length > 8" class="members__upload-hint">… 其余 {{ importDiff.toRemove.length - 8 }} 人</p>
          </div>
          <p class="members__upload-hint">确认后写入后端。</p>
        </template>
      </div>
    </Modal>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.members {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  :deep(.page-header) { flex-shrink: 0; }

  &__btn, &__sort { padding: 8px 14px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; }
  &__sort { background: _tokens.$card-white; color: _tokens.$brand-purple; border: 1px solid _tokens.$border-color; }
  &__panel {
    @include _mixins.card;
    display: flex; flex-direction: column; flex: 1; min-height: 0;
    padding: _tokens.$sp-4;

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
  &__toolbar { @include _mixins.flex-between; gap: _tokens.$sp-3; margin-bottom: _tokens.$sp-4; flex-shrink: 0; flex-wrap: wrap; }
  &__search { width: 240px; padding: 7px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 12px; }
  &__select { width: 130px; }
  &__count { color: _tokens.$text-muted; font-size: 12px; }
  &__name { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; }
  &__actions { display: flex; gap: _tokens.$sp-2; flex-wrap: wrap; button { padding: 3px 9px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &:disabled { opacity: .4; cursor: not-allowed; } } }
  &__transfer { background: rgba(_tokens.$color-danger, .1) !important; color: _tokens.$color-danger !important; }
  &__transfer-tip { font-size: 13px; line-height: 1.7; p { margin: 6px 0; } }
  &__transfer-warn { color: _tokens.$color-danger; }
  &__title-select { width: 100%; }
  &__import { padding: 4px 0; }
  &__upload-icon { font-size: 30px; color: _tokens.$brand-purple; margin: 0; }
  &__upload-hint { color: _tokens.$text-muted; font-size: 11px; margin: 4px 0 0; }
  &__import-error { color: #cf1322; font-size: 12px; margin: 10px 0 0; }
  &__diff-summary { display: flex; gap: 16px; flex-wrap: wrap; margin: 14px 0; font-size: 12px; align-items: center; }
  &__diff-add { color: #389e0d; font-weight: 600; }
  &__diff-remove { color: #cf1322; font-weight: 600; }
  &__second-upload { margin-top: _tokens.$sp-4; padding-top: _tokens.$sp-4; border-top: 1px dashed _tokens.$border-color; }
  &__uid-preview { margin-top: _tokens.$sp-3; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; overflow: hidden; font-size: 11px; }
  &__uid-preview-title { margin: 0; padding: 6px 10px; background: _tokens.$bg-page; color: _tokens.$text-muted; }
  &__uid-preview-head, &__uid-preview-row { display: grid; grid-template-columns: 1fr 1fr; gap: _tokens.$sp-2; padding: 5px 10px; }
  &__uid-preview-head { color: _tokens.$text-muted; border-bottom: 1px solid _tokens.$border-color; }
  &__uid-preview-row + &__uid-preview-row { border-top: 1px solid _tokens.$border-color; }
  &__upload-title { margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; font-weight: 600; }
  &__attendance {
    display: inline-flex; align-items: center; gap: 5px; padding: 2px 8px; border-radius: 999px;
    font-size: 11px; font-weight: 600; white-space: nowrap; cursor: help;
    &-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
    &.is-normal { background: rgba(_tokens.$text-secondary, .1); color: _tokens.$text-secondary; }
    &.is-warning { background: rgba(_tokens.$brand-yellow, .16); color: #8a6d00; }
    &.is-danger { background: rgba(_tokens.$color-danger, .12); color: _tokens.$color-danger; }
  }
  &__muted { color: _tokens.$text-muted; }
  &__diff-block {
    margin: 10px 0; padding: 10px 12px; background: _tokens.$card-white; border-radius: _tokens.$radius-md;
    h4 { margin: 0 0 6px; font-size: 12px; }
    ul { margin: 0; padding-left: 18px; font-size: 12px; max-height: 150px; overflow: auto; }
    li { padding: 1px 0; small { color: _tokens.$text-muted; } }
  }
}
</style>
>>>>>>> e2e07b26207a1e52bee349957622245eb21488bf
