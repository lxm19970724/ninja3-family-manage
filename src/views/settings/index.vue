<script setup lang="ts">
/** 家族设置：家族资料（头像/编号/名称/族长）+ 家族统一阈值 */
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { Input, InputNumber, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { saveProfile as saveProfileApi } from '@/services/tenant'
import { getTenant, getTenantConfig, saveTenantThresholds } from '@/api/tenant'
import { uploadAvatar } from '@/api/upload'
import { DEFAULT_THRESHOLDS, type FamilyThresholds } from '@/types'

const demo = useDemo()
const session = useSession()
const profileLoading = ref(false)
const form = reactive({ name: demo.tenant.name, leader: demo.tenant.leader, avatar: demo.tenant.avatar, short: demo.tenant.short })
/** 家族统一阈值：读写同一份数据，保存时后端同步覆盖积分规则对应阈值 */
const thresholds = reactive<FamilyThresholds>({ ...DEFAULT_THRESHOLDS })
const thresholdLoading = ref(false)
const thresholdSaving = ref(false)
const profileSaving = ref(false)

/** 保存反馈：按钮短暂显示「已保存」 */
const profileJustSaved = ref(false)
const thresholdJustSaved = ref(false)

/** 未保存提示：以加载/保存后的快照作为基线，与当前值实时比较 */
const profileBaseline = reactive({ name: '', leader: '', avatar: '', short: '' })
const thresholdBaseline = reactive<FamilyThresholds>({ ...DEFAULT_THRESHOLDS })
const profileDirty = computed(() =>
  form.name !== profileBaseline.name || form.leader !== profileBaseline.leader ||
  form.avatar !== profileBaseline.avatar || form.short !== profileBaseline.short,
)
const thresholdDirty = computed(() =>
  (Object.keys(thresholds) as (keyof FamilyThresholds)[]).some((k) => thresholds[k] !== thresholdBaseline[k]),
)
function captureProfileBaseline(): void {
  Object.assign(profileBaseline, { name: form.name, leader: form.leader, avatar: form.avatar, short: form.short })
}
function captureThresholdBaseline(): void {
  Object.assign(thresholdBaseline, thresholds)
}

type LeaderCandidate = { role?: string; nameDisplay?: string; name?: string }

/** 族长不能显示家族名：优先取成员档案里的真实 leader，历史脏数据用当前登录族长兜底 */
function resolveLeader(leader: string | undefined, familyName: string, candidates: LeaderCandidate[]): string {
  const actual = candidates.find((member) => member.role === 'leader')
  if (actual) return actual.nameDisplay || actual.name || ''
  if (leader && leader !== familyName) return leader
  return session.role === 'leader' ? (session.name || session.identity || '') : ''
}

/** 家族编号不能被家族名占用：历史脏数据回退到租户编号 */
function resolveShortName(shortName: string | undefined, familyName: string, tenantId: string): string {
  if (!shortName || shortName === familyName) return tenantId
  return shortName
}

/** 当前登录账号关联的家族资料：后端 /tenant 按 token 中的 tenantId 返回，避免展示其他租户或空表单 */
function syncFromTenant(tenant: { id?: string; name?: string; shortName?: string; leader?: string; avatar?: string }): void {
  if (!tenant.id) return
  const familyName = tenant.name || session.familyName || ''
  form.name = familyName
  form.short = resolveShortName(tenant.shortName, familyName, tenant.id)
  form.leader = resolveLeader(tenant.leader, familyName, demo.tenant.members)
  form.avatar = tenant.avatar || ''
  captureProfileBaseline()
}

/** 异步加载完成后，demo.tenant 会被整体替换；持续回填，避免表单停留在首次渲染的空值 */
watch(
  () => ({
    id: demo.tenant.id,
    name: demo.tenant.name,
    short: demo.tenant.short,
    leader: demo.tenant.leader,
    avatar: demo.tenant.avatar,
    memberCount: demo.tenant.members.length,
    accountName: session.name,
    role: session.role,
  }),
  (source) => {
    if (!source.id) return
    const familyName = source.name || session.familyName || ''
    form.name = familyName
    form.short = resolveShortName(source.short, familyName, source.id)
    form.leader = resolveLeader(source.leader, familyName, demo.tenant.members)
    form.avatar = source.avatar || ''
    captureProfileBaseline()
  },
  { immediate: true },
)

/** 阈值回填：全局数据加载完成后同步最新值 */
watch(
  () => demo.tenant.thresholds,
  (value) => { if (value) { Object.assign(thresholds, DEFAULT_THRESHOLDS, value); captureThresholdBaseline() } },
  { immediate: true, deep: true },
)

onMounted(async () => {
  profileLoading.value = true
  thresholdLoading.value = true
  try {
    syncFromTenant(await getTenant())
  } catch {
    // 全局 restoreSession 仍会填充 demo.tenant；这里不打断页面
  } finally {
    profileLoading.value = false
    await nextTick()
    captureProfileBaseline()
  }
  try {
    const config = await getTenantConfig()
    if (config.thresholds) Object.assign(thresholds, DEFAULT_THRESHOLDS, config.thresholds)
    captureThresholdBaseline()
  } catch {
    // 阈值读取失败时保留默认值，不阻断家族资料编辑
  } finally {
    thresholdLoading.value = false
  }
})
const avatarInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
const dragOver = ref(false)
/** 头像支持三种：http(s)/本地文件 URL、data:image base64、分发平台预设 ID（映射到本地 /avatars/） */
const PRESET_AVATARS = [
  'champion', 'runner-up', 'third', 'top8', 'top16', 'top32', 'league',
  'wheel-champion', 'wheel-runner-up', 'wheel-third',
]
const avatarUrl = computed(() => {
  const value = form.avatar?.trim?.() ?? ''
  if (!value) return ''
  if (/^https?:\/\//i.test(value) || value.startsWith('/api/files/') || value.startsWith('data:image/')) return value
  if (PRESET_AVATARS.includes(value)) return `/avatars/${value}.jpg`
  return ''
})
const avatarInitial = computed(() => (form.name?.trim?.().charAt(0) || '家').toUpperCase())

const canEdit = computed(() => can('settings', session))

/** 选择/拖拽图片后直接上传，成功后回填 URL 并同步到家族资料 */
async function pickAvatar(file?: File): Promise<void> {
  if (!file || !canEdit.value) return
  if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) { message.error('仅支持 jpg/png/gif/webp 图片'); return }
  if (file.size > 2 * 1024 * 1024) { message.error('图片不能超过 2MB'); return }
  uploading.value = true
  try {
    const { url } = await uploadAvatar(file)
    form.avatar = url
    demo.tenant.avatar = url
    message.success('家族头像已上传')
  } catch (e) {
    message.error((e as Error).message || '上传失败')
  } finally {
    uploading.value = false
    if (avatarInput.value) avatarInput.value.value = ''
  }
}

function onAvatarInput(e: Event): void {
  void pickAvatar((e.target as HTMLInputElement).files?.[0])
}

function onAvatarDrop(e: DragEvent): void {
  e.preventDefault()
  dragOver.value = false
  void pickAvatar(e.dataTransfer?.files?.[0])
}

function flashSaved(flag: typeof profileJustSaved): void {
  flag.value = true
  window.setTimeout(() => { flag.value = false }, 2200)
}

async function saveProfile(): Promise<void> {
  if (!canEdit.value) { message.error('当前角色无权修改家族设置'); return }
  profileSaving.value = true
  try {
    const result = await saveProfileApi(form.name, form.leader, form.avatar, form.short)
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) { captureProfileBaseline(); flashSaved(profileJustSaved) }
  } finally {
    profileSaving.value = false
  }
}

/** 保存统一阈值：后端同步覆盖请假/全勤/伤害规则的对应阈值 */
async function saveThresholdSettings(): Promise<void> {
  if (!canEdit.value) { message.error('当前角色无权修改家族设置'); return }
  if (thresholds.lowChallenge > 0 && thresholds.mixed3MinChallenges >= thresholds.lowChallenge) {
    message.warning('混三次数下限必须小于混三次数上限'); return
  }
  if (thresholds.damageFloor < 0) { message.warning('最低伤害不能为负数'); return }
  thresholdSaving.value = true
  try {
    const saved = await saveTenantThresholds({ ...thresholds })
    Object.assign(thresholds, saved)
    demo.tenant.thresholds = { ...saved }
    captureThresholdBaseline()
    flashSaved(thresholdJustSaved)
    message.success('阈值已保存，积分规则中的对应阈值已同步')
  } catch (e) {
    message.error((e as Error).message || '保存失败')
  } finally {
    thresholdSaving.value = false
  }
}

/** 重置：家族资料回到上次保存的基线 */
function resetProfile(): void {
  Object.assign(form, profileBaseline)
  message.info('已还原为上次保存的资料')
}
/** 重置：阈值回到上次保存的基线 */
function resetThresholds(): void {
  Object.assign(thresholds, thresholdBaseline)
  message.info('已还原为上次保存的阈值配置')
}

/** 步进器：基于 a-input-number 的增减，保持与阈值数据双向绑定 */
function step(field: keyof FamilyThresholds, delta: number, min: number, max: number): void {
  const current = Number(thresholds[field]) || 0
  thresholds[field] = Math.min(max, Math.max(min, current + delta))
}
</script>

<template>
  <main class="ink-settings">
    <PageHeader title="家族设置" eyebrow="SETTINGS" subtitle="管理家族的身份资料与对局参数，所有变更将实时同步至全部成员。">
      <template #actions>
        <span v-if="profileDirty || thresholdDirty" class="ink-dirty"><i></i>有未保存的更改</span>
        <span v-else class="ink-clean"><i></i>所有更改已保存</span>
      </template>
    </PageHeader>

    <section class="ink-card">
      <div class="ink-card__head">
        <span class="ink-card__index">01</span>
        <div class="ink-card__heading">
          <h2>家族资料</h2>
          <p>家族的公开身份信息，将展示在成员端与赛事页面</p>
        </div>
      </div>
      <div class="ink-card__body">
        <div class="ink-avatar-row">
          <div
            class="ink-avatar"
            :class="{ 'is-over': dragOver, 'is-disabled': !canEdit || uploading }"
            role="button" tabindex="0"
            :title="canEdit ? '点击或拖拽图片上传（jpg/png/gif/webp，≤2MB）' : '当前角色无权修改家族设置'"
            @click="canEdit && !uploading && avatarInput?.click()"
            @keydown.enter.prevent="canEdit && !uploading && avatarInput?.click()"
            @dragover.prevent="dragOver = canEdit && !uploading"
            @dragleave.prevent="dragOver = false"
            @drop="onAvatarDrop"
          >
            <img v-if="avatarUrl" :src="avatarUrl" alt="家族头像" class="ink-avatar__preview" />
            <span v-else class="ink-avatar__fallback">{{ avatarInitial }}</span>
            <span class="ink-avatar__edit">{{ uploading ? '…' : '✎' }}</span>
          </div>
          <div class="ink-avatar-info">
            <h4>家族头像</h4>
            <p>建议使用 256 × 256 像素的方形图片，支持 JPG / PNG / GIF / WEBP，不超过 2MB</p>
            <span class="ink-avatar-hint">{{ uploading ? '上传中…' : (canEdit ? '↑ 点击或拖拽图片上传' : '仅家族管理员可上传') }}</span>
            <input ref="avatarInput" type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="ink-avatar__file" @change="onAvatarInput" />
          </div>
        </div>

        <div class="ink-grid">
          <div class="ink-field">
            <label>家族编号<span class="ink-field__en">Family ID</span></label>
            <div class="ink-readonly">{{ form.short || '—' }}<svg viewBox="0 0 24 24" class="ink-lock"><path d="M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></div>
            <small class="ink-note">系统生成，不可修改</small>
          </div>
          <div class="ink-field">
            <label>家族名称 <b class="ink-req">*</b><span class="ink-field__en">Display Name</span></label>
            <Input v-model:value="form.name" class="ink-input" placeholder="请输入家族名称" :disabled="!canEdit" />
          </div>
          <div class="ink-field ink-field--full">
            <label>家族族长<span class="ink-field__en">Leader</span></label>
            <Input v-model:value="form.leader" class="ink-input" placeholder="未设置族长" :disabled="!canEdit" />
          </div>
        </div>
      </div>
      <div class="ink-card__foot">
        <span class="ink-foot-note"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m8 12 2.6 2.6L16 9.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>资料仅管理员可编辑</span>
        <span class="ink-spacer"></span>
        <button class="ink-btn ink-btn--ghost" :disabled="!canEdit || !profileDirty" @click="resetProfile">重置</button>
        <button class="ink-btn ink-btn--primary" :class="{ 'is-saved': profileJustSaved }" :disabled="profileSaving || !canEdit" @click="saveProfile">
          <svg v-if="profileJustSaved" viewBox="0 0 24 24"><path d="m5 12 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <svg v-else viewBox="0 0 24 24"><path d="M5 3h11l3 3v15H5V3Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 3v6h8V3M8 21v-7h8v7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
          {{ profileJustSaved ? '已保存' : (profileSaving ? '保存中…' : '保存资料') }}
        </button>
      </div>
    </section>

    <section class="ink-card">
      <div class="ink-card__head">
        <span class="ink-card__index">02</span>
        <div class="ink-card__heading">
          <h2>阈值配置</h2>
          <p>统一维护一套规则，保存后参数即时应用于所有对局</p>
        </div>
      </div>
      <div class="ink-card__body">
        <div v-if="thresholdLoading" class="ink-loading">配置加载中…</div>

        <!-- 出勤与请假 -->
        <div class="ink-section">
          <div class="ink-section__title"><i class="ink-diamond"></i>出勤与请假<span class="ink-section__line"></span><span class="ink-section__count">05 RULES</span></div>
          <div class="ink-grid">
            <div class="ink-field">
              <label>每周最多请假次数<span class="ink-field__en">Weekly Leaves</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('weeklyLeaveLimit', -1, 0, 20)">−</button>
                <InputNumber v-model:value="thresholds.weeklyLeaveLimit" :min="0" :max="20" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('weeklyLeaveLimit', 1, 0, 20)">+</button>
                <span class="ink-stepper__suffix">次</span>
              </div>
              <small class="ink-note">单周请假超过该次数即预警；0 表示不允许请假</small>
            </div>
            <div class="ink-field">
              <label>月度请假扣分线<span class="ink-field__en">Monthly Deduction</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('monthlyLeaveLimit', -1, 1, 31)">−</button>
                <InputNumber v-model:value="thresholds.monthlyLeaveLimit" :min="1" :max="31" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('monthlyLeaveLimit', 1, 1, 31)">+</button>
                <span class="ink-stepper__suffix">次</span>
              </div>
              <small class="ink-note">本月请假达到该次数自动扣分</small>
            </div>
            <div class="ink-field">
              <label>混三挑战次数上限<span class="ink-field__en">Challenge Ceiling</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('lowChallenge', -1, 0, 100)">−</button>
                <InputNumber v-model:value="thresholds.lowChallenge" :min="0" :max="100" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('lowChallenge', 1, 0, 100)">+</button>
                <span class="ink-stepper__suffix">次</span>
              </div>
              <small class="ink-note">挑战次数低于该值计为请假；0 表示不启用</small>
            </div>
            <div class="ink-field">
              <label>混三挑战次数下限<span class="ink-field__en">Challenge Floor</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('mixed3MinChallenges', -1, 0, 100)">−</button>
                <InputNumber v-model:value="thresholds.mixed3MinChallenges" :min="0" :max="100" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('mixed3MinChallenges', 1, 0, 100)">+</button>
                <span class="ink-stepper__suffix">次</span>
              </div>
              <small class="ink-note">战报页混三区间的下限，需小于上限</small>
            </div>
            <div class="ink-field">
              <label>危险预警追加次数<span class="ink-field__en">Danger Offset</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('dangerExtraLeaves', -1, 1, 31)">−</button>
                <InputNumber v-model:value="thresholds.dangerExtraLeaves" :min="1" :max="31" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('dangerExtraLeaves', 1, 1, 31)">+</button>
                <span class="ink-stepper__suffix">次</span>
              </div>
              <small class="ink-note">请假达到「扣分线 + 该值」标为红色预警</small>
            </div>
          </div>
        </div>

        <!-- 战报统计 -->
        <div class="ink-section">
          <div class="ink-section__title"><i class="ink-diamond"></i>战报统计<span class="ink-section__line"></span><span class="ink-section__count">02 RULES</span></div>
          <div class="ink-grid">
            <div class="ink-field">
              <label>最低伤害<span class="ink-field__en">Damage Floor</span></label>
              <InputNumber v-model:value="thresholds.damageFloor" :min="0" :step="1000000" class="ink-input-number" :disabled="!canEdit" />
              <small class="ink-note">战报达标判定线；低于该伤害视为未达标</small>
            </div>
            <div class="ink-field">
              <label>伤害展示参考<span class="ink-field__en">Reference</span></label>
              <div class="ink-readonly">{{ (thresholds.damageFloor / 10000).toLocaleString('zh-CN') }} <span class="ink-readonly__unit">万</span></div>
              <small class="ink-note">按当前最低伤害换算，便于核对</small>
            </div>
          </div>
          <div class="ink-stats">
            <div class="ink-stat"><span class="ink-stat__ic">⚡</span><div><div class="ink-stat__v">{{ (thresholds.damageFloor / 10000).toLocaleString('zh-CN') }} 万</div><div class="ink-stat__l">当前战力基准</div></div></div>
            <div class="ink-stat"><span class="ink-stat__ic ink-stat__ic--jade">◷</span><div><div class="ink-stat__v">每月重置</div><div class="ink-stat__l">统计周期</div></div></div>
          </div>
        </div>

        <!-- 成员与职务 -->
        <div class="ink-section">
          <div class="ink-section__title"><i class="ink-diamond"></i>成员与职务<span class="ink-section__line"></span><span class="ink-section__count">02 RULES</span></div>
          <div class="ink-grid">
            <div class="ink-field">
              <label>副族长名额<span class="ink-field__en">Vice Leader</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('viceLimit', -1, 0, 50)">−</button>
                <InputNumber v-model:value="thresholds.viceLimit" :min="0" :max="50" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('viceLimit', 1, 0, 50)">+</button>
                <span class="ink-stepper__suffix">人</span>
              </div>
              <small class="ink-note">0 表示不限</small>
            </div>
            <div class="ink-field">
              <label>长老名额<span class="ink-field__en">Elder</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('elderLimit', -1, 0, 50)">−</button>
                <InputNumber v-model:value="thresholds.elderLimit" :min="0" :max="50" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('elderLimit', 1, 0, 50)">+</button>
                <span class="ink-stepper__suffix">人</span>
              </div>
              <small class="ink-note">0 表示不限</small>
            </div>
          </div>
        </div>

        <!-- 积分奖励 -->
        <div class="ink-section">
          <div class="ink-section__title"><i class="ink-diamond"></i>积分奖励<span class="ink-section__line"></span><span class="ink-section__count">03 RULES</span></div>
          <div class="ink-grid">
            <div class="ink-field">
              <label>请假扣分分值<span class="ink-field__en">Leave Penalty</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('missedPenalty', -1, 0, 1000)">−</button>
                <InputNumber v-model:value="thresholds.missedPenalty" :min="0" :max="1000" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('missedPenalty', 1, 0, 1000)">+</button>
                <span class="ink-stepper__suffix">分</span>
              </div>
              <small class="ink-note">达到月度扣分线时扣除</small>
            </div>
            <div class="ink-field">
              <label>全勤达标次数<span class="ink-field__en">Attendance Target</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('qualifiedTimes', -1, 1, 31)">−</button>
                <InputNumber v-model:value="thresholds.qualifiedTimes" :min="1" :max="31" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('qualifiedTimes', 1, 1, 31)">+</button>
                <span class="ink-stepper__suffix">次</span>
              </div>
              <small class="ink-note">本月达到该次数且伤害达标即算全勤</small>
            </div>
            <div class="ink-field">
              <label>全勤奖励分<span class="ink-field__en">Attendance Bonus</span></label>
              <div class="ink-stepper">
                <button type="button" aria-label="减少" :disabled="!canEdit" @click="step('qualifiedBonus', -1, 0, 1000)">−</button>
                <InputNumber v-model:value="thresholds.qualifiedBonus" :min="0" :max="1000" :controls="false" class="ink-stepper__input" :disabled="!canEdit" />
                <button type="button" aria-label="增加" :disabled="!canEdit" @click="step('qualifiedBonus', 1, 0, 1000)">+</button>
                <span class="ink-stepper__suffix">分</span>
              </div>
              <small class="ink-note">月末结算发放</small>
            </div>
          </div>
        </div>
      </div>
      <div class="ink-card__foot">
        <span class="ink-foot-note"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m8 12 2.6 2.6L16 9.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>保存后即时生效，无需重启对局</span>
        <span class="ink-spacer"></span>
        <button class="ink-btn ink-btn--ghost" :disabled="!canEdit || !thresholdDirty || thresholdLoading" @click="resetThresholds">重置</button>
        <button class="ink-btn ink-btn--primary" :class="{ 'is-saved': thresholdJustSaved }" :disabled="thresholdSaving || !canEdit" @click="saveThresholdSettings">
          <svg v-if="thresholdJustSaved" viewBox="0 0 24 24"><path d="m5 12 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <svg v-else viewBox="0 0 24 24"><path d="M5 3h11l3 3v15H5V3Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8 3v6h8V3M8 21v-7h8v7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>
          {{ thresholdJustSaved ? '已保存' : (thresholdSaving ? '保存中…' : '保存配置') }}
        </button>
      </div>
    </section>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;

/* 「墨玉控制台」局部设计令牌 —— 仅作用于本页，不污染全局 */
.ink-settings {
  --ink-950: #111319;
  --ink-900: #171a21;
  --ink-700: #333844;
  --ink-600: #4a505e;
  --ink-500: #717887;
  --ink-400: #959baa;
  --ink-300: #bfc4ce;
  --ink-200: #dfe1e6;
  --ink-150: #ebece9;
  --ink-100: #f2f1ed;
  --brand-050: #f4f2ff;
  --brand-100: #e9e5ff;
  --brand-400: #8b7cf0;
  --brand-500: #6c5ce7;
  --brand-600: #5a4bd0;
  --jade-500: #3d8b72;
  --jade-100: #e6f2ed;
  --paper: #f6f5f1;
  --surface: #ffffff;
  --line: #e7e6e0;
  --line-strong: #d9d8d1;
  --ease: cubic-bezier(.22, 1, .36, 1);

  position: relative;
  padding-bottom: _tokens.$sp-8;

  &::before {
    content: '';
    position: absolute;
    right: -40px;
    top: 60px;
    width: 460px;
    height: 320px;
    pointer-events: none;
    opacity: .35;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 720 360'%3E%3Cpath d='M0 360V232c48-16 84-54 126-70 34-13 54 4 84-14 26-16 46-58 78-58 30 0 44 42 72 56 30 15 52-2 82 12 34 16 58 46 98 58 60 18 116 12 180 0v144H0Z' fill='%23b9c4bd' fill-opacity='.28'/%3E%3Cpath d='M120 360V274c40-20 66-56 100-62 30-5 50 18 80 4 28-13 46-46 74-44 28 2 40 40 68 50 30 10 56-8 88 8 36 18 62 42 110 50v80H120Z' fill='%23a9b3ac' fill-opacity='.2'/%3E%3C/svg%3E");
    background-repeat: no-repeat;
    background-position: right bottom;
    background-size: contain;
    -webkit-mask-image: linear-gradient(180deg, transparent, #000 40%);
    mask-image: linear-gradient(180deg, transparent, #000 40%);
  }

  /* 页头状态标记：覆盖全局 PageHeader actions 槽 */
  :deep(.page-header) { margin-bottom: _tokens.$sp-6; position: relative; z-index: 1; }
  :deep(.page-header__title) { font-size: 32px; letter-spacing: 1px; }
  :deep(.page-header__subtitle) { color: var(--ink-500); font-size: 13.5px; }
  :deep(.page-header__eyebrow) { letter-spacing: .18em; }
}
.ink-dirty, .ink-clean {
  display: inline-flex; align-items: center; gap: 6px;
  font-size: 12px; white-space: nowrap;
  i { width: 6px; height: 6px; border-radius: 50%; }
}
.ink-dirty { color: #a8712c; i { background: #d99a3d; box-shadow: 0 0 0 3px rgba(217,154,61,.15); } }
.ink-clean { color: var(--jade-500); i { background: var(--jade-500); box-shadow: 0 0 0 3px rgba(61,139,114,.13); } }

/* 卡片 */
.ink-card {
  position: relative;
  z-index: 1;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: 0 1px 3px rgba(17,19,25,.05), 0 10px 28px -16px rgba(17,19,25,.14);
  margin-bottom: _tokens.$sp-6;
  overflow: hidden;

  &__head {
    display: flex; align-items: flex-start; gap: 14px;
    padding: 22px 28px 18px;
    border-bottom: 1px solid var(--line);
    position: relative;
    &::before { content: ''; position: absolute; left: 0; top: 20px; bottom: 20px; width: 3px; border-radius: 0 3px 3px 0; background: var(--brand-500); }
  }
  &__index { font-family: _tokens.$font-number; font-size: 11px; color: var(--brand-500); font-weight: 700; padding-top: 4px; letter-spacing: .5px; }
  &__heading { flex: 1;
    h2 { font-family: _tokens.$font-title; font-size: 19px; font-weight: 700; color: var(--ink-950); margin: 0; letter-spacing: .5px; }
    p { font-size: 12.5px; color: var(--ink-500); margin: 4px 0 0; }
  }
  &__body { padding: 24px 28px 28px; }
  &__foot {
    padding: 16px 28px;
    background: linear-gradient(180deg, #fcfcfa, var(--paper));
    border-top: 1px solid var(--line);
    display: flex; align-items: center; gap: 16px;
  }
}

.ink-foot-note { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--ink-500);
  svg { width: 14px; height: 14px; color: var(--jade-500); }
}
.ink-spacer { flex: 1; }

/* 头像 */
.ink-avatar-row { display: flex; align-items: center; gap: 20px; margin-bottom: 28px; }
.ink-avatar {
  @include _mixins.flex-center;
  position: relative; width: 82px; height: 82px; flex: 0 0 82px; border-radius: 18px;
  background: linear-gradient(145deg, #2a2e3b, #191c24);
  border: 1px solid rgba(255,255,255,.08); cursor: pointer;
  box-shadow: 0 10px 28px -16px rgba(17,19,25,.5), inset 0 1px 0 rgba(255,255,255,.08);
  transition: transform .3s var(--ease), box-shadow .3s var(--ease);
  &:hover, &.is-over { transform: translateY(-2px); box-shadow: 0 10px 28px -12px rgba(108,92,231,.5); }
  &.is-disabled { cursor: not-allowed; opacity: .6; }
  &:focus-visible { outline: 2px solid var(--brand-400); outline-offset: 3px; }
  &__preview, &__fallback { width: 100%; height: 100%; border-radius: 18px; object-fit: cover; }
  &__fallback { @include _mixins.flex-center; font-family: _tokens.$font-title; font-size: 30px; font-weight: 700; color: var(--brand-100); }
  &__edit { @include _mixins.flex-center; position: absolute; right: -6px; bottom: -6px; width: 24px; height: 24px; border-radius: 50%; background: var(--brand-500); color: #fff; font-size: 12px; border: 2.5px solid var(--surface); box-shadow: 0 2px 8px rgba(108,92,231,.4); }
  &__file { display: none; }
}
.ink-avatar-info {
  h4 { margin: 0 0 4px; font-size: 14px; font-weight: 600; color: var(--ink-900); }
  p { margin: 0; font-size: 12.5px; color: var(--ink-500); }
}
.ink-avatar-hint { display: inline-flex; align-items: center; margin-top: 8px; font-size: 11.5px; color: var(--brand-600); background: var(--brand-050); padding: 4px 10px; border-radius: 999px; }

/* 表单栅格 */
.ink-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px 24px; }
.ink-field {
  min-width: 0;
  &--full { grid-column: 1 / -1; }
  > label { display: flex; align-items: baseline; gap: 2px; font-size: 12px; font-weight: 600; color: var(--ink-700); margin-bottom: 8px; letter-spacing: .2px; }
  &__en { margin-left: 7px; font-family: _tokens.$font-number; font-size: 9.5px; letter-spacing: 1.1px; color: var(--ink-400); font-weight: 500; text-transform: uppercase; }
}
.ink-req { color: var(--brand-500); }
.ink-note { display: block; margin-top: 7px; font-size: 11.5px; color: var(--ink-400); }

.ink-input, .ink-readonly, .ink-input-number, .ink-stepper {
  width: 100%;
  :deep(.ant-input), :deep(.ant-input-number) { width: 100%; height: 42px; border: 1px solid var(--line-strong); border-radius: 9px; background: #fff; font-size: 13.5px; color: var(--ink-900); transition: border-color .16s var(--ease), box-shadow .16s var(--ease); }
  :deep(.ant-input:hover), :deep(.ant-input-number:hover) { border-color: var(--ink-300); }
  :deep(.ant-input:focus), :deep(.ant-input-number-focused) { border-color: var(--brand-500); box-shadow: 0 0 0 3px var(--brand-050); }
  :deep(.ant-input-number-input) { height: 40px; text-align: center; font-family: _tokens.$font-number; font-size: 14px; font-weight: 600; }
}
.ink-readonly {
  height: 42px; padding: 0 14px; border: 1px dashed var(--line-strong); border-radius: 9px;
  background: var(--paper); color: var(--ink-500); font-family: _tokens.$font-number; font-size: 13px; letter-spacing: .3px;
  display: flex; align-items: center; justify-content: space-between;
  &__unit { color: var(--ink-400); font-size: 12px; }
}
.ink-lock { width: 13px; height: 13px; color: var(--ink-400); }

/* 步进器 */
.ink-stepper { display: flex; align-items: center; height: 42px; border: 1px solid var(--line-strong); border-radius: 9px; overflow: hidden; background: #fff; transition: border-color .16s var(--ease), box-shadow .16s var(--ease);
  &:focus-within { border-color: var(--brand-500); box-shadow: 0 0 0 3px var(--brand-050); }
  > button { width: 38px; height: 100%; flex: 0 0 38px; border: 0; background: var(--paper); color: var(--ink-500); font-size: 16px; line-height: 1; transition: background .16s var(--ease), color .16s var(--ease);
    &:hover:not(:disabled) { background: var(--brand-050); color: var(--brand-600); }
    &:disabled { opacity: .4; cursor: not-allowed; }
  }
  &__input { flex: 1; min-width: 0;
    :deep(.ant-input-number) { border: 0; border-radius: 0; box-shadow: none; height: 40px; }
    :deep(.ant-input-number-focused) { box-shadow: none; }
  }
  &__suffix { padding: 0 13px; color: var(--ink-500); font-size: 12.5px; border-left: 1px solid var(--line); line-height: 20px; }
}

/* 分区 */
.ink-section + .ink-section { margin-top: 30px; padding-top: 26px; border-top: 1px solid var(--line); }
.ink-section__title { display: flex; align-items: center; gap: 10px; margin-bottom: 20px; font-size: 13.5px; font-weight: 700; color: var(--ink-900); }
.ink-diamond { width: 7px; height: 7px; background: var(--brand-500); transform: rotate(45deg); border-radius: 1px; }
.ink-section__line { flex: 1; height: 1px; background: linear-gradient(90deg, var(--line), transparent); }
.ink-section__count { font-family: _tokens.$font-number; font-size: 10px; color: var(--ink-400); border: 1px solid var(--line); border-radius: 999px; padding: 1px 8px; font-weight: 500; }
.ink-loading { font-size: 12px; color: var(--ink-400); margin-bottom: _tokens.$sp-4; }

/* 数据速览 */
.ink-stats { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 20px; }
.ink-stat { display: flex; align-items: center; gap: 9px; padding: 10px 14px; background: var(--paper); border: 1px solid var(--line); border-radius: 9px;
  &__ic { @include _mixins.flex-center; width: 28px; height: 28px; border-radius: 8px; background: var(--brand-050); color: var(--brand-600); font-size: 14px;
    &--jade { background: var(--jade-100); color: var(--jade-500); }
  }
  &__v { font-family: _tokens.$font-number; font-size: 14px; font-weight: 700; color: var(--ink-900); line-height: 1.2; }
  &__l { font-size: 11px; color: var(--ink-500); }
}

/* 按钮 */
.ink-btn {
  height: 38px; padding: 0 20px; border-radius: 9px; border: 1px solid transparent;
  font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  transition: all .16s var(--ease); white-space: nowrap;
  svg { width: 15px; height: 15px; }
  &:active:not(:disabled) { transform: translateY(1px); }
  &:disabled { opacity: .5; cursor: not-allowed; }
  &--ghost { background: #fff; border-color: var(--line-strong); color: var(--ink-600);
    &:hover:not(:disabled) { border-color: var(--ink-300); background: var(--paper); }
  }
  &--primary { background: linear-gradient(145deg, var(--brand-500), var(--brand-600)); color: #fff; box-shadow: 0 6px 18px -6px rgba(108,92,231,.45), inset 0 1px 0 rgba(255,255,255,.2);
    &:hover:not(:disabled) { filter: brightness(1.06); }
    &.is-saved { background: linear-gradient(145deg, var(--jade-500), #2f705c); box-shadow: 0 6px 18px -6px rgba(61,139,114,.45); }
  }
}

@include _mixins.mini-only {
  .ink-grid { grid-template-columns: 1fr; }
  .ink-card { &__head, &__body, &__foot { padding-left: 18px; padding-right: 18px; } &__foot { flex-wrap: wrap; } }
  .ink-spacer { display: none; }
  :deep(.page-header__title) { font-size: 26px; }
  .ink-avatar-row { gap: 14px; }
}
</style>
