<script setup lang="ts">
/** 成员头像：姓名哈希渐变 / 内置预设 / 上传图片，零图片请求回退到首字母 */
import { computed, ref, watch } from 'vue'
import { hashUid } from '@/constants'

interface Props {
  name: string
  size?: number
  /** preset:N（内置预设）或 /api/files/avatars/...、data:image/...（上传图片） */
  avatar?: string
}
const props = withDefaults(defineProps<Props>(), { size: 36, avatar: '' })

const GRADIENTS: readonly [string, string][] = [
  ['var(--brand-purple)', 'var(--color-info)'],
  ['var(--brand-coral)', 'var(--brand-yellow)'],
  ['var(--color-success)', 'var(--color-info)'],
  ['var(--brand-purple)', 'var(--brand-coral)'],
]
/** 与「个人中心」预设头像列表一一对应：preset:1 ~ preset:6 */
const PRESETS: readonly [string, string][] = [
  ['var(--brand-purple)', 'var(--color-info)'],
  ['var(--brand-coral)', 'var(--brand-yellow)'],
  ['var(--color-success)', 'var(--color-info)'],
  ['var(--brand-purple)', '#C084FC'],
  ['#0EA5E9', 'var(--brand-purple)'],
  ['var(--brand-yellow)', 'var(--brand-coral)'],
]

const imageFailed = ref(false)
watch(() => props.avatar, () => { imageFailed.value = false })

const presetIndex = computed(() => {
  const match = /^preset:(\d+)$/.exec(props.avatar.trim())
  return match ? (Number(match[1]) - 1) % PRESETS.length : -1
})
const imageSrc = computed(() => {
  const value = props.avatar.trim()
  if (!value || presetIndex.value >= 0 || imageFailed.value) return ''
  if (/^https?:\/\//i.test(value) || value.startsWith('/api/files/') || value.startsWith('data:image/')) return value
  return ''
})
const gradient = computed<[string, string]>(() => {
  if (presetIndex.value >= 0) return PRESETS[presetIndex.value] as [string, string]
  const [from, to] = GRADIENTS[hashUid(props.name) % GRADIENTS.length] as [string, string]
  return [from, to]
})
const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.round(props.size * 0.42)}px`,
  background: `linear-gradient(135deg, ${gradient.value[0]}, ${gradient.value[1]})`,
}))
const initial = computed(() => (props.name.trim().charAt(0) || '?').toUpperCase())
</script>

<template>
  <span class="avatar-bubble" :style="style" :title="name">
    <img v-if="imageSrc" :src="imageSrc" :alt="name" class="avatar-bubble__img" @error="imageFailed = true" />
    <span v-else>{{ initial }}</span>
  </span>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.avatar-bubble {
  @include _mixins.flex-center;
  flex-shrink: 0;
  overflow: hidden;
  color: _tokens.$text-inverse;
  border-radius: 50%;
  font-weight: 600;
  line-height: 1;

  &__img { width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
}
</style>
