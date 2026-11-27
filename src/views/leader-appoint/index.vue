<script setup lang="ts">
/**
 * 家族管理（租户管理员入口）：首次开通为 0 成员，先上传家族成员表建档，
 * 再从已建档成员中设置家族身份。两步串行，避免「无成员却要任命」的空转。
 */
import { computed, onMounted, ref } from 'vue'
import { Modal, Upload, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import StatusTag from '@/components/StatusTag.vue'
import AppointModal from '@/components/modal/AppointModal.vue'
import {
  appointFamilyMember,
  listLeaderCandidates,
  importFamilyMembers,
  type LeaderCandidate,
} from '@/api/leaderAppoint'
import {
  parseMemberExcel,
  computeDiff,
  type ExcelMemberRow,
  type ImportDiff,
} from '@/api/excelMembers'
import type { Member } from '@/types'

const candidates = ref<LeaderCandidate[]>([])
const keyword = ref('')
const loading = ref(false)
const pending = ref<LeaderCandidate | null>(null)

const importOpen = ref(false)
const importFileName = ref('')
const importError = ref('')
const parsedRows = ref<ExcelMemberRow[]>([])
const importDiff = ref<ImportDiff | null>(null)
const importing = ref(false)

const memberCount = computed(() => candidates.value.length)
const hasMembers = computed(() => memberCount.value > 0)

/** 管理员可设置的身份：标准身份 + 家族成员表里已出现的自定义身份 */
const STANDARD_IDENTITIES = ['族长', '副族长', '长老', '豪杰', '精英', '新锐', '成员']
const identityOptions = computed(() => {
  const roleCodes = ['leader', 'vice', 'elder', 'member']
  const extra = candidates.value
    .map((c) => c.identity)
    .filter((identity) => identity && !roleCodes.includes(identity))
  return [...new Set([...STANDARD_IDENTITIES, ...extra])]
})

/** 已任命的族长固定排在列表最前，其余保持后端返回顺序 */
function sortRank(identity: string): number {
  return identity === '族长' || identity === 'leader' ? 0 : 1
}

/** 身份标签色调：管理职位用品牌色，荣誉身份用灰色 */
function tagTone(identity: string): string {
  if (identity === '族长' || identity === 'leader') return 'leader'
  if (identity === '副族长' || identity === 'vice') return 'vice'
  if (identity === '长老' || identity === 'elder') return 'elder'
  return 'member'
}

async function load(): Promise<void> {
  loading.value = true
  try {
    const list = await listLeaderCandidates(keyword.value.trim())
    candidates.value = list.sort((a, b) => sortRank(a.identity) - sortRank(b.identity))
  } catch (error) {
    message.error(error instanceof Error ? error.message : '加载成员失败')
  } finally {
    loading.value = false
  }
}

onMounted(load)

async function confirm(identity: string): Promise<void> {
  const target = pending.value
  pending.value = null
  if (!target) return
  try {
    const result = await appointFamilyMember(target.id, identity)
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) await load()
  } catch (error) {
    message.error(error instanceof Error ? error.message : '任命失败')
  }
}

function openImport(): void {
  importError.value = ''
  importFileName.value = ''
  parsedRows.value = []
  importDiff.value = null
  importOpen.value = true
}

function recalcDiff(): void {
  // 候选人列表即当前家族成员的权威视图，用于计算新增/退出差异
  const current = candidates.value.map((c) => ({
    id: c.id,
    account: c.uid,
    name: c.name,
    nameDisplay: c.name,
  }) as Member)
  importDiff.value = computeDiff(parsedRows.value, current)
}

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
  message.success(`已解析成员表 ${parsed.rows.length} 行`)
  return false
}

async function onConfirmImport(): Promise<void> {
  if (!importDiff.value) { message.warning('请先上传家族成员表 Excel'); return }
  const { toAdd, toRemove } = importDiff.value
  if (toAdd.length === 0 && toRemove.length === 0) {
    message.info('成员表与当前名单无差异，无需导入')
    importOpen.value = false
    return
  }
  importing.value = true
  try {
    const result = await importFamilyMembers(
      toAdd.map((r) => ({ ...r })),
      toRemove.map((m) => m.id),
      importDiff.value.allUids,
      importFileName.value,
    )
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) {
      importOpen.value = false
      await load()
    }
  } catch (error) {
    message.error(error instanceof Error ? error.message : '导入失败')
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <main class="family-manage">
    <PageHeader title="家族管理" eyebrow="FAMILY CONSOLE"
      subtitle="首次开通请先上传家族成员表建档，再从成员中设置家族身份">
      <template #actions>
        <button type="button" class="family-manage__btn" @click="openImport">
          {{ hasMembers ? '更新成员表' : '上传家族成员表' }}
        </button>
      </template>
    </PageHeader>

    <section v-if="!hasMembers && !loading" class="family-manage__onboard">
      <div class="family-manage__onboard-icon">↑</div>
      <div class="family-manage__onboard-copy">
        <strong>家族成员为 0，先建档再任命</strong>
        <p>上传家族成员表后，成员会自动入库，届时即可从中设置家族身份。</p>
      </div>
      <button type="button" class="family-manage__btn family-manage__btn--primary" @click="openImport">
        立即上传成员表
      </button>
    </section>

    <section class="family-manage__panel">
      <div class="family-manage__toolbar">
        <div>
          <h2 class="family-manage__heading">任命管理</h2>
          <p class="family-manage__hint">当前在册成员 {{ memberCount }} 人</p>
        </div>
        <div class="family-manage__tools">
          <input
            v-model="keyword"
            class="family-manage__search"
            placeholder="搜索昵称 / UID"
            :disabled="!hasMembers"
            @keyup.enter="load"
          />
          <button type="button" class="family-manage__btn" :disabled="loading || !hasMembers" @click="load">
            {{ loading ? '加载中…' : '搜索' }}
          </button>
        </div>
      </div>

      <p v-if="!hasMembers && !loading" class="family-manage__empty">暂无成员，请先上传家族成员表建档。</p>
      <p v-else-if="!loading && candidates.length === 0" class="family-manage__empty">没有匹配的在家族成员</p>

      <div v-for="candidate in candidates" :key="candidate.id" class="family-manage__row">
        <div class="family-manage__left">
          <AvatarBubble :name="candidate.name" :size="32" />
          <div class="family-manage__who">
            <div class="family-manage__name-line">
              <strong>{{ candidate.name }}</strong>
              <StatusTag :value="tagTone(candidate.identity)" :label="candidate.identity" />
            </div>
            <span>UID {{ candidate.uid }}</span>
          </div>
        </div>
        <button type="button" class="family-manage__btn family-manage__btn--edit" @click="pending = candidate">
          编辑
        </button>
      </div>
    </section>

    <AppointModal
      :open="pending !== null"
      :member-name="pending?.name ?? ''"
      :identities="identityOptions"
      :current-identity="pending?.identity"
      @confirm="confirm"
      @cancel="pending = null"
    />

    <Modal
      :open="importOpen"
      title="上传家族成员表"
      :ok-text="`确认导入${importDiff ? `（新增 ${importDiff.toAdd.length} / 退出 ${importDiff.toRemove.length}）` : ''}`"
      cancel-text="取消"
      :confirm-loading="importing"
      :ok-button-props="{ disabled: !importDiff || (importDiff.toAdd.length === 0 && importDiff.toRemove.length === 0) }"
      width="640px"
      @ok="onConfirmImport"
      @cancel="importOpen = false"
    >
      <div class="family-manage__import">
        <Upload.Dragger :show-upload-list="false" :before-upload="onPickFile" accept=".xlsx,.xls,.csv">
          <p class="family-manage__upload-icon">↑</p>
          <p>{{ importFileName || '点击或拖拽家族成员表 Excel 到此处' }}</p>
          <p class="family-manage__upload-hint">表头需包含「UID」「昵称」等列；支持 .xlsx / .xls / .csv</p>
        </Upload.Dragger>

        <p v-if="importError" class="family-manage__error">{{ importError }}</p>

        <div v-if="importDiff" class="family-manage__diff">
          <span>解析 {{ parsedRows.length }} 行 · 当前 {{ importDiff.existingCount }} 人</span>
          <span class="family-manage__add">新增 {{ importDiff.toAdd.length }}</span>
          <span class="family-manage__remove">退出 {{ importDiff.toRemove.length }}</span>
        </div>
      </div>
    </Modal>
  </main>
</template>

<style scoped>
.family-manage { padding: 20px; }
.family-manage__btn {
  padding: 7px 14px;
  border: 1px solid #6c4cf0;
  border-radius: 6px;
  background: #fff;
  color: #6c4cf0;
  font-size: 12px;
  cursor: pointer;
}
.family-manage__btn--primary { background: #6c4cf0; color: #fff; }
.family-manage__btn:disabled { opacity: .55; cursor: not-allowed; }
.family-manage__onboard {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
  padding: 18px 20px;
  border-radius: 8px;
  background: rgba(108, 76, 240, .07);
  border: 1px solid rgba(108, 76, 240, .22);
}
.family-manage__onboard-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(108, 76, 240, .12);
  color: #6c4cf0;
  font-size: 22px;
  flex-shrink: 0;
}
.family-manage__onboard-copy { flex: 1; }
.family-manage__onboard-copy strong { display: block; margin-bottom: 4px; font-size: 14px; color: #222; }
.family-manage__onboard-copy p { margin: 0; font-size: 12px; color: #666; }
.family-manage__panel { padding: 18px; border-radius: 8px; background: #fff; }
.family-manage__toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.family-manage__heading { margin: 0 0 4px; font-size: 15px; color: #222; }
.family-manage__hint { margin: 0; font-size: 12px; color: #8a8fa6; }
.family-manage__tools { display: flex; align-items: center; gap: 10px; }
.family-manage__search {
  width: 220px;
  padding: 7px 10px;
  border: 1px solid #e3e5ee;
  border-radius: 6px;
  font-size: 12px;
  outline: none;
}
.family-manage__search:focus { border-color: #6c4cf0; }
.family-manage__empty { padding: 32px 0; text-align: center; font-size: 12px; color: #8a8fa6; }
.family-manage__row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-top: 1px solid #f0f1f6; }
.family-manage__left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.family-manage__who { min-width: 0; }
.family-manage__btn--edit { flex-shrink: 0; padding: 5px 16px; background: #fff; color: #6c4cf0; }
.family-manage__name-line { display: flex; align-items: center; gap: 8px; }
.family-manage__who strong { font-size: 13px; color: #222; }
.family-manage__who span { font-size: 11px; color: #8a8fa6; }
.family-manage__import { display: grid; gap: 14px; }
.family-manage__upload-icon { margin: 0; font-size: 24px; color: #6c4cf0; }
.family-manage__upload-hint { margin: 6px 0 0; font-size: 11px; color: #8a8fa6; }
.family-manage__error { margin: 0; font-size: 12px; color: #e5484d; }
.family-manage__diff { display: flex; gap: 16px; font-size: 12px; color: #666; }
.family-manage__add { color: #16a34a; }
.family-manage__remove { color: #e5484d; }
</style>
