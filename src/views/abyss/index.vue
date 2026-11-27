<script setup lang="ts">
/**
 * 深渊排班：依深渊规则，多支队伍并行挑战同一 BOSS、输出合计计入家族总伤害。
 * 管理端可增删改队伍、在编辑弹窗内一并维护成员与队长，每队上限固定 10 人。
 */
import { computed, h, onMounted, ref } from 'vue'
import { Modal, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import { useDemo } from '@/stores/demo'
import {
  fetchTeams, createTeam, renameTeam, removeTeam, assignMembers, setCaptain,
} from '@/services/abyssSchedule'
import type { TeamView } from '@/api/abyss'

const demo = useDemo()

/** 每队名额上限固定 10（含队长）；队长置顶展示，下限不限 */
const TEAM_SIZE_LIMIT = 10
const teams = ref<TeamView[]>([])
const loading = ref(false)

async function reload() {
  loading.value = true
  teams.value = await fetchTeams()
  loading.value = false
}
onMounted(reload)

/** 弹窗编辑中的队伍；新建时用虚拟占位，使成员下拉同样可用 */
const formTeam = computed<TeamView>(() => teams.value.find((t) => t.id === editingId.value) ?? {
  id: '__new__', name: formName.value, note: '', members: [], captain: null, count: 0, attendance: 0,
})

/** 穿梭框条目（a-transfer 要求每项含 key/title） */
interface TransferMemberItem {
  key: string
  title: string
  description: string
  disabled?: boolean
}

/** 可分配成员：在职且未在其他队伍（或已在当前队伍）；未编成员模式下仍保留当前队伍已选成员 */
function availableMembers(team: TeamView) {
  const taken = new Set(teams.value.flatMap((t) => t.id === team.id ? [] : t.members.map((m) => m.id)))
  return demo.members.filter((m) => m.status === 'active' && !taken.has(m.id))
}
// ---- 新增 / 编辑队伍（名称、备注、成员在同一弹窗维护）----
const formOpen = ref(false)
const editingId = ref<string | null>(null)
const formName = ref('')
const formNote = ref('')
const selectedIds = ref<string[]>([])
const formCaptainId = ref<string | undefined>(undefined)

/** 穿梭框数据源：左侧为所有可选成员，选中项自动进入右侧 */
const transferData = computed<TransferMemberItem[]>(() => availableMembers(formTeam.value).map((m) => ({
  key: m.id,
  title: m.nameDisplay || m.name,
  description: m.account,
})))

/** 每人仅可当队长一次，故切换即单值赋值；点当前队长则取消 */
function toggleCaptain(id: string) {
  if (!selectedIds.value.includes(id)) return
  formCaptainId.value = formCaptainId.value === id ? undefined : id
}

/** 自定义穿梭框条目：右侧入选成员尾部显示「设为队长」切换 */
function renderTransferItem(item: TransferMemberItem) {
  const inTeam = selectedIds.value.includes(item.key)
  const isCaptain = formCaptainId.value === item.key
  return h('div', { class: 'xfer-item' }, [
    h('span', { class: 'xfer-item__name' }, item.title),
    item.description ? h('span', { class: 'xfer-item__acct' }, item.description) : null,
    inTeam ? h('button', {
      type: 'button',
      class: ['xfer-item__captain', isCaptain ? 'is-captain' : ''],
      onClick: (e: MouseEvent) => { e.stopPropagation(); toggleCaptain(item.key) },
    }, isCaptain ? '★ 队长' : '☆ 设队长') : null,
  ])
}

/** 受控 change：超 10 人则拦截并回退（selectedIds 不变，组件自动还原） */
function onTransferChange(keys: string[]) {
  if (keys.length > TEAM_SIZE_LIMIT) {
    message.error(`每队最多 ${TEAM_SIZE_LIMIT} 人（含队长）`)
    return
  }
  selectedIds.value = keys
  if (formCaptainId.value && !keys.includes(formCaptainId.value)) formCaptainId.value = undefined
}

function openAdd() {
  editingId.value = null
  formName.value = ''
  formNote.value = ''
  selectedIds.value = []
  formCaptainId.value = undefined
  formOpen.value = true
}
function openEdit(team: TeamView) {
  editingId.value = team.id
  formName.value = team.name
  formNote.value = team.note
  selectedIds.value = team.members.map((m) => m.id)
  formCaptainId.value = team.captain?.id
  formOpen.value = true
}
async function submitTeam() {
  if (!formName.value.trim()) { message.warning('请填写队伍名称'); return }
  if (selectedIds.value.length > TEAM_SIZE_LIMIT) {
    message.error(`每队最多 ${TEAM_SIZE_LIMIT} 人（含队长）`)
    return
  }

  let savedId = editingId.value
  if (savedId) {
    if (!await renameTeam(savedId, formName.value.trim(), formNote.value.trim())) return
  } else {
    savedId = await createTeam(formName.value.trim(), formNote.value.trim())
    if (!savedId) { formOpen.value = false; await reload(); return }
  }

  // 成员分配与名称在同一弹窗内完成
  if (!await assignMembers(savedId, selectedIds.value)) { await reload(); return }
  // 队长必须在成员列表内，故放在分配成员之后设置
  if (formCaptainId.value && selectedIds.value.includes(formCaptainId.value)) {
    if (!await setCaptain(savedId, formCaptainId.value)) { await reload(); return }
  }
  formOpen.value = false
  await reload()
}

function confirmDelete(team: TeamView) {
  Modal.confirm({
    title: `删除「${team.name}」？`,
    content: '该队伍将被移除，队内成员的队伍归属与队长标记会清空，成员档案保留。',
    okType: 'danger',
    async onOk() {
      if (await removeTeam(team.id)) await reload()
    },
  })
}

async function changeCaptain(team: TeamView, memberId: string) {
  if (await setCaptain(team.id, memberId)) await reload()
}
</script>

<template>
  <main class="abyss">
    <PageHeader title="深渊排班" :subtitle="demo.abyssReport.title" eyebrow="ABYSS">
      <template #actions>
        <button type="button" class="abyss__btn abyss__btn--primary" @click="openAdd">+ 新增队伍</button>
      </template>
    </PageHeader>

    <section class="abyss__grid">
      <article v-for="team in teams" :key="team.id" class="abyss__team">
        <header>
          <h2>{{ team.name }}</h2>
          <span class="abyss__badge">{{ team.count }}/{{ TEAM_SIZE_LIMIT }} 人</span>
        </header>
        <!-- 队长单独醒目展示（深渊作战的指挥核心） -->
        <div class="abyss__captain-row">
          <AvatarBubble :name="team.captain?.name || '空'" :size="30" />
          <span class="abyss__captain-label">队长</span>
          <strong>{{ team.captain?.name || '未设置' }}</strong>
          <span v-if="!team.captain" class="abyss__captain-tip">在编辑中设置</span>
        </div>
        <div class="abyss__members">
          <div v-for="member in team.members.filter((m) => !m.captain).slice(0, TEAM_SIZE_LIMIT - 1)" :key="member.id" class="abyss__member">
            <AvatarBubble :name="member.name" :size="24" />
            <span class="abyss__member-name">{{ member.name }}</span>
            <button type="button" class="abyss__mini" @click="changeCaptain(team, member.id)">设队长</button>
          </div>
          <p v-if="team.members.length <= 1" class="abyss__note">暂无其他在编成员</p>
        </div>
        <footer class="abyss__ops">
          <button type="button" @click="openEdit(team)">编辑</button>
          <button type="button" class="abyss__danger" @click="confirmDelete(team)">删除</button>
        </footer>
      </article>
      <div v-if="!teams.length && !loading" class="abyss__empty">暂无队伍，点击右上角「+ 新增队伍」创建第一支队伍。</div>
    </section>

    <!-- 新增 / 编辑队伍弹窗（名称、备注、成员一并维护） -->
    <a-modal v-model:open="formOpen" :title="editingId ? '编辑队伍' : '新增队伍'" @ok="submitTeam" ok-text="保存" :width="960" destroy-on-close>
      <div class="abyss__form">
        <label>队伍名称 <a-input v-model:value="formName" placeholder="如：一队·星渊" maxlength="40" /></label>
        <label>备注 <a-input v-model:value="formNote" placeholder="选填" maxlength="80" /></label>
        <div class="abyss__form-transfer">
          <span class="abyss__form-transfer-title">出战成员 · 队长</span>
          <a-transfer
            class="abyss__transfer"
            :data-source="transferData"
            :target-keys="selectedIds"
            :render="renderTransferItem"
            :titles="['未选成员', `出战成员（${selectedIds.length}/${TEAM_SIZE_LIMIT}）`]"
            :show-search="true"
            :filter-option="(input: string, item: TransferMemberItem) => (item.title + item.description).toLowerCase().includes(input.toLowerCase())"
            :list-style="{ height: 420, width: 'calc(50% - 32px)' }"
            @change="onTransferChange"
          />
          <span class="abyss__form-hint">从左侧选择成员移到右侧，每队最多 {{ TEAM_SIZE_LIMIT }} 人。右侧成员点「设队长」指定队长，每队仅一名；已在其他队伍的成员不可重复分配。</span>
        </div>
      </div>
    </a-modal>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.abyss {
  &__btn { padding: 8px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px;
    &--primary { background: _tokens.$color-success; }
  }
  &__grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-4; }
  &__team { @include _mixins.card; padding: _tokens.$sp-5; header { @include _mixins.flex-between; h2 { font-family: _tokens.$font-title; font-size: 15px; } } }
  &__badge { padding: 3px 10px; border-radius: 999px; background: rgba(_tokens.$brand-purple, .1); color: _tokens.$brand-purple; font-size: 11px; }
  &__captain-row { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; margin: _tokens.$sp-2 0; padding: _tokens.$sp-2 _tokens.$sp-3;
    border-radius: _tokens.$radius-md; background: rgba(_tokens.$brand-purple, .06); border: 1px solid rgba(_tokens.$brand-purple, .14);
    strong { font-size: 13px; color: _tokens.$text-primary; }
  }
  &__captain-label { padding: 2px 8px; border-radius: 999px; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 10px; }
  &__captain-tip { margin-left: auto; font-size: 10px; color: _tokens.$text-muted; }
  &__note { margin: _tokens.$sp-2 0 _tokens.$sp-3; color: _tokens.$text-muted; font-size: 11px; }
  &__members { display: grid; gap: _tokens.$sp-2; }
  &__member { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; font-size: 11px; }
  &__member-name { @include _mixins.ellipsis; flex: 1; }
  &__mini { padding: 2px 6px; font-size: 10px; color: _tokens.$brand-purple; border: 1px solid _tokens.$brand-purple; border-radius: 4px;
    &:disabled { opacity: .35; cursor: default; }
  }
  &__ops { @include _mixins.flex-between; margin-top: _tokens.$sp-4; padding-top: _tokens.$sp-3; border-top: 1px solid _tokens.$border-color;
    button { font-size: 11px; color: _tokens.$text-secondary; &:hover { color: _tokens.$brand-purple; } }
    .abyss__danger { color: _tokens.$color-danger; }
  }
  &__empty { @include _mixins.card; grid-column: 1 / -1; padding: _tokens.$sp-8; text-align: center; color: _tokens.$text-muted; font-size: 12px; }
  &__form { display: grid; gap: _tokens.$sp-4; label { display: grid; gap: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; } }
  &__form-hint { font-size: 11px; color: _tokens.$text-muted; }
  // 穿梭框容器用 div（不能用 label：label 会把内部第一个 checkbox 即左侧全选框作为关联目标，点名称会误触发全选）
  &__form-transfer { display: grid; gap: _tokens.$sp-2; }
  &__form-transfer-title { font-size: 12px; color: _tokens.$text-secondary; }
}
</style>

<!-- 穿梭框条目由 h() 动态创建且弹窗 Teleport 到 body，用全局样式确保命中 -->
<style lang="scss">
@use '@/assets/scss/_tokens.scss' as _tokens;
// 穿梭框根容器铺满弹窗宽度（弹窗 Teleport 到 body，故用全局样式）
// 注意：不要设 display:block，会破坏 antd Transfer 默认的横向 inline-flex 布局导致两栏上下堆叠
.abyss__transfer.ant-transfer {
  width: 100%;
  .ant-transfer-list { height: 420px !important; }
  .ant-transfer-list-with-pagination { height: auto !important; }
}
.xfer-item {
  display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0;
  &__name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
  &__acct { flex: 0 0 auto; max-width: 74px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10px; color: _tokens.$text-muted; }
  &__captain { flex: 0 0 auto; margin-left: 2px; padding: 1px 6px; font-size: 10px; line-height: 16px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-sm; color: _tokens.$text-secondary; background: transparent; cursor: pointer;
    &:hover { color: _tokens.$brand-purple; border-color: _tokens.$brand-purple; }
    &.is-captain { color: _tokens.$text-inverse; background: _tokens.$brand-purple; border-color: _tokens.$brand-purple; }
  }
}
</style>
