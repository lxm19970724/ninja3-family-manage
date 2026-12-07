<script setup lang="ts">
/** 成员空间 · 个人中心（原「个人资料」）：头像编辑 + 资料展示 + 地区信息（选填） */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import StatusTag from '@/components/StatusTag.vue'
import { applyMyAvatar, ROLE_LABEL, useSession } from '@/stores/session'
import { getMyProfile } from '@/api/members'
import type { Member } from '@/types'
import { updateMyRegion, updateMyAvatar, uploadMyAvatar } from '@/services/profile'
import { getGeoRegionTree, adcodeOf, matchByText, namesOfCode, type GeoRegionNode } from '@/services/geoRegionTree'

const session = useSession()
/** 地区与头像真值来自后端 /me（成员端不加载 members 列表，不能用前端 find 兜底） */
const me = ref<Member | null>(null)
const tree = ref<GeoRegionNode[]>([])
onMounted(async () => {
  tree.value = await getGeoRegionTree()
  try { me.value = await getMyProfile() } catch { me.value = null }
})

/** 唯一身份：title 是权威展示值，未设置时按 role 兜底 */
const displayBadge = computed(() => {
  const member = me.value
  if (!member) return '家族成员'
  return member.title || ROLE_LABEL[member.role as keyof typeof ROLE_LABEL] || member.role
})
const displayName = computed(() => me.value?.nameDisplay ?? session.name ?? '家族成员')
const avatarValue = computed(() => me.value?.avatar ?? session.avatar ?? '')

const form = reactive({ province: '', city: '', district: '' })
const provinces = computed(() => tree.value.map((item) => item.name))
const provinceNode = computed(() => tree.value.find((node) => node.name === form.province))
const cityNode = computed(() => provinceNode.value?.children?.find((node) => node.name === form.city))
const cities = computed(() => provinceNode.value?.children?.map((item) => item.name) ?? [])
const districts = computed(() => cityNode.value?.children?.map((item) => item.name) ?? [])

watch([me, tree], ([member, regionTree]) => {
  if (!member || !regionTree.length) return
  const byCode = namesOfCode(regionTree, member.regionCode ?? '')
  const byText = !byCode && member.province && member.city && member.district
    ? matchByText(regionTree, member.province, member.city, member.district)
    : null
  const matched = byCode ?? byText
  form.province = matched?.province ?? member.province ?? ''
  form.city = matched?.city ?? member.city ?? ''
  form.district = matched?.district ?? member.district ?? ''
}, { immediate: true })

function onProvinceChange(): void {
  form.city = ''
  form.district = ''
}
function onCityChange(): void {
  form.district = ''
}
async function saveRegion(): Promise<void> {
  if (!me.value) { message.error('成员身份未登记'); return }
  const adcode = adcodeOf(tree.value, form.province, form.city, form.district)
  if (!adcode) { message.warning('请选择完整的省 / 市 / 区县'); return }
  const result = await updateMyRegion(me.value.id, form.province, form.city, form.district, adcode)
  message[result.ok ? 'success' : 'error'](result.message)
}

/** 头像：6 款内置预设 + 本地上传 + 恢复默认 */
const PRESET_AVATARS = [1, 2, 3, 4, 5, 6]
const avatarInput = ref<HTMLInputElement | null>(null)
const avatarSaving = ref(false)
const dragOver = ref(false)

function pickFile(): void {
  if (!avatarSaving.value) avatarInput.value?.click()
}
function onAvatarInput(e: Event): void {
  void uploadAvatar((e.target as HTMLInputElement).files?.[0])
}
function onAvatarDrop(e: DragEvent): void {
  e.preventDefault()
  dragOver.value = false
  void uploadAvatar(e.dataTransfer?.files?.[0])
}

async function uploadAvatar(file?: File): Promise<void> {
  if (!file || avatarSaving.value) return
  if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) { message.error('仅支持 jpg/png/gif/webp 图片'); return }
  if (file.size > 2 * 1024 * 1024) { message.error('图片不能超过 2MB'); return }
  avatarSaving.value = true
  try {
    const result = await uploadMyAvatar(file)
    me.value = me.value ? { ...me.value, avatar: result.avatar } : me.value
    applyMyAvatar(result.avatar)
    message.success('头像已更新')
  } catch (e) {
    message.error((e as Error).message || '头像上传失败')
  } finally {
    avatarSaving.value = false
    if (avatarInput.value) avatarInput.value.value = ''
  }
}

async function choosePreset(index: number): Promise<void> {
  if (avatarSaving.value) return
  const value = `preset:${index}`
  if (avatarValue.value === value) return
  avatarSaving.value = true
  try {
    const result = await updateMyAvatar(value)
    me.value = me.value ? { ...me.value, avatar: result.avatar } : me.value
    applyMyAvatar(result.avatar)
    message.success('头像已更新')
  } catch (e) {
    message.error((e as Error).message || '头像保存失败')
  } finally {
    avatarSaving.value = false
  }
}

async function resetAvatar(): Promise<void> {
  if (avatarSaving.value || !avatarValue.value) return
  avatarSaving.value = true
  try {
    const result = await updateMyAvatar('')
    me.value = me.value ? { ...me.value, avatar: result.avatar } : me.value
    applyMyAvatar(result.avatar)
    message.success('已恢复默认头像')
  } catch (e) {
    message.error((e as Error).message || '头像重置失败')
  } finally {
    avatarSaving.value = false
  }
}

/** Excel 无职业 / 等级字段，统一显示「—」 */
function orDash(value: string | number | null): string {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}
</script>

<template>
  <main class="my-profile">
    <PageHeader title="个人中心" subtitle="头像、账号信息与地区信息（选填） · UID 全程字符串" eyebrow="MY CENTER" />

    <section class="profile-grid">
      <article class="profile-card">
        <header class="profile-card__hero">
          <div
            class="profile-card__avatar"
            :class="{ 'is-over': dragOver, 'is-saving': avatarSaving }"
            role="button"
            tabindex="0"
            :aria-label="avatarSaving ? '头像保存中' : '点击或拖拽图片更换头像'"
            @click="pickFile"
            @keydown.enter="pickFile"
            @keydown.space.prevent="pickFile"
            @dragover.prevent="dragOver = true"
            @dragleave.prevent="dragOver = false"
            @drop="onAvatarDrop"
          >
            <AvatarBubble :name="displayName" :avatar="avatarValue" :size="72" />
            <span class="profile-card__camera">{{ avatarSaving ? '…' : '+' }}</span>
          </div>
          <div class="profile-card__identity">
            <h2>{{ displayName }}</h2>
            <p>{{ displayBadge }}</p>
            <div class="profile-card__tags">
              <StatusTag :value="me?.status ?? 'active'" :label="me?.status === 'active' ? '在家族' : '已离开'" />
              <span class="profile-card__uid">UID {{ me?.account ?? '—' }}</span>
            </div>
          </div>
        </header>

        <div class="avatar-editor">
          <div class="avatar-editor__head">
            <strong>头像设置</strong>
            <button type="button" class="avatar-editor__reset" :disabled="!avatarValue || avatarSaving" @click="resetAvatar">恢复默认</button>
          </div>
          <p class="avatar-editor__hint">点击大头像上传图片（jpg/png/gif/webp，≤2MB），或选择一款预设头像。</p>
          <div class="avatar-editor__presets">
            <button
              v-for="index in PRESET_AVATARS"
              :key="index"
              type="button"
              class="avatar-editor__preset"
              :class="{ 'is-active': avatarValue === `preset:${index}` }"
              :disabled="avatarSaving"
              :title="`预设头像 ${index}`"
              :aria-label="`选择预设头像 ${index}`"
              @click="choosePreset(index)"
            >
              <AvatarBubble :name="displayName" :avatar="`preset:${index}`" :size="38" />
            </button>
          </div>
          <input ref="avatarInput" type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="avatar-editor__file" @change="onAvatarInput" />
        </div>

        <dl class="profile-card__list">
          <div><dt>内部编号</dt><dd class="font-number">{{ me?.id ?? '—' }}</dd></div>
          <div><dt>职业（Excel 无此字段）</dt><dd>{{ orDash(me?.job ?? null) }}</dd></div>
          <div><dt>等级（Excel 无此字段）</dt><dd>{{ orDash(me?.level ?? null) }}</dd></div>
          <div><dt>家族队伍</dt><dd>{{ orDash(me?.team ?? null) }}</dd></div>
          <div><dt>加入时间</dt><dd>{{ me?.join ?? '—' }}</dd></div>
          <div><dt>挑战次数（Excel 真值）</dt><dd class="font-number">{{ me?.challengeCount ?? 0 }}</dd></div>
        </dl>
      </article>

      <article class="region-card">
        <h2>地区信息（选填）</h2>
        <p class="region-card__hint">地区不影响系统使用；如需在地图与地区排名中展示，请选择省 / 市 / 区县三级，数据来自系统入库行政区。</p>
        <div class="region-card__form">
          <label>省份
            <select v-model="form.province" @change="onProvinceChange">
              <option value="">请选择省份</option>
              <option v-for="province in provinces" :key="province" :value="province">{{ province }}</option>
            </select>
          </label>
          <label>城市
            <select v-model="form.city" :disabled="!form.province" @change="onCityChange">
              <option value="">请选择城市</option>
              <option v-for="city in cities" :key="city" :value="city">{{ city }}</option>
            </select>
          </label>
          <label>区县
            <select v-model="form.district" :disabled="!form.city">
              <option value="">请选择区县</option>
              <option v-for="district in districts" :key="district" :value="district">{{ district }}</option>
            </select>
          </label>
          <button type="button" class="region-card__save" @click="saveRegion">保存地区资料</button>
        </div>
        <div class="region-card__current">
          <p class="region-card__label">当前地区</p>
          <p>{{ [me?.province, me?.city, me?.district].filter(Boolean).join(' / ') || '—（未填写）' }}</p>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.profile-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: _tokens.$sp-4; align-items: start; }
.profile-card, .region-card { @include _mixins.card; padding: _tokens.$sp-5; h2 { font-size: 16px; } }
.profile-card {
  &__hero { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-4; padding-bottom: _tokens.$sp-4; border-bottom: 1px solid _tokens.$border-color; }
  &__avatar { @include _mixins.flex-center; position: relative; flex-shrink: 0; border-radius: 50%; cursor: pointer; transition: transform .18s;
    &:hover, &.is-over { transform: scale(1.04); }
    &.is-saving { opacity: .7; cursor: wait; }
    &:focus-visible { outline: 2px solid _tokens.$brand-purple; outline-offset: 4px; }
  }
  &__camera { @include _mixins.flex-center; position: absolute; right: -2px; bottom: -2px; width: 24px; height: 24px; border-radius: 50%; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 15px; font-weight: 700; border: 2px solid _tokens.$card-white; }
  &__identity { min-width: 0; h2 { font-size: 20px; } p { margin: 2px 0 _tokens.$sp-2; color: _tokens.$text-secondary; font-size: 12px; } }
  &__tags { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; flex-wrap: wrap; }
  &__uid { color: _tokens.$text-muted; font-size: 11px; }
  &__list { margin-top: _tokens.$sp-4; div { @include _mixins.flex-between; gap: _tokens.$sp-3; padding: _tokens.$sp-2 0; border-bottom: 1px solid _tokens.$border-color; } dt { color: _tokens.$text-muted; font-size: 12px; } dd { color: _tokens.$text-primary; font-size: 12px; text-align: right; @include _mixins.flex-center; justify-content: flex-end; flex-wrap: wrap; gap: _tokens.$sp-1; } }
}
.avatar-editor {
  margin: _tokens.$sp-4 0 _tokens.$sp-2; padding: _tokens.$sp-3; border-radius: _tokens.$radius-md; background: _tokens.$bg-page;
  &__head { @include _mixins.flex-between; strong { font-size: 13px; color: _tokens.$text-primary; } }
  &__reset { padding: 3px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-sm; background: _tokens.$card-white; color: _tokens.$text-secondary; font-size: 11px;
    &:hover:not(:disabled) { border-color: _tokens.$brand-purple; color: _tokens.$brand-purple; }
    &:disabled { opacity: .5; cursor: not-allowed; }
  }
  &__hint { margin: _tokens.$sp-2 0 _tokens.$sp-3; color: _tokens.$text-muted; font-size: 11px; line-height: 1.6; }
  &__presets { display: flex; gap: _tokens.$sp-2; flex-wrap: wrap; }
  &__preset { @include _mixins.flex-center; padding: 2px; border: 2px solid transparent; border-radius: 50%; transition: border-color .16s, transform .16s;
    &:hover:not(:disabled) { transform: translateY(-2px); }
    &.is-active { border-color: _tokens.$brand-purple; }
    &:disabled { opacity: .6; cursor: wait; }
  }
  &__file { display: none; }
}
.region-card { &__hint { margin: _tokens.$sp-2 0 _tokens.$sp-4; color: _tokens.$text-muted; font-size: 11px; line-height: 1.6; } &__form { display: grid; gap: _tokens.$sp-3; label { display: grid; gap: _tokens.$sp-1; font-size: 12px; color: _tokens.$text-secondary; } select { padding: 8px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 12px; background: _tokens.$card-white; &:disabled { opacity: .55; } } } &__save { margin-top: _tokens.$sp-1; padding: 9px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; } &__current { margin-top: _tokens.$sp-4; padding: _tokens.$sp-3; border-radius: _tokens.$radius-md; background: _tokens.$bg-page; } &__label { color: _tokens.$text-muted; font-size: 11px; } &__current p:last-child { margin-top: _tokens.$sp-1; font-size: 13px; } }
@media (max-width: 1100px) { .profile-grid { grid-template-columns: 1fr; } }
</style>
