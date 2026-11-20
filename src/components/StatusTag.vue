<script setup lang="ts">
/** 状态 / 职位 / 来源标签：口径与原型 DB.STATUS / ROLES / SRC 一致 */
import { computed } from 'vue'

type Tone = 'purple' | 'coral' | 'yellow' | 'green' | 'gray' | 'blue'
interface Props {
  value: string
  label?: string
  tone?: Tone
}
const props = withDefaults(defineProps<Props>(), { label: '', tone: 'gray' })

const TONE_BY_VALUE: Record<string, Tone> = {
  active: 'green',
  published: 'green',
  approved: 'green',
  fulfilled: 'green',
  success: 'green',
  leader: 'purple',
  admin: 'purple',
  vice: 'blue',
  pending: 'coral',
  expiring: 'coral',
  rejected: 'coral',
  left: 'gray',
  removed: 'gray',
  draft: 'gray',
  locked: 'gray',
  expired: 'gray',
  elder: 'yellow',
  member: 'gray',
}
const resolvedTone = computed<Tone>(() => props.tone === 'gray' ? (TONE_BY_VALUE[props.value] ?? 'gray') : props.tone)
const text = computed(() => props.label || props.value)
</script>

<template>
  <span class="status-tag" :class="`tone-${resolvedTone}`">{{ text }}</span>
</template>

<style scoped lang="scss">
.status-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: $radius-pill;
  font-size: 12px;
  line-height: 20px;
  background: rgba($text-muted, .12);
  color: $text-secondary;
  white-space: nowrap;
  &.tone-purple { background: rgba($brand-purple, .12); color: $brand-purple; }
  &.tone-coral { background: rgba($brand-coral, .14); color: $brand-coral; }
  &.tone-yellow { background: rgba($brand-yellow, .24); color: darken($brand-yellow, 28%); }
  &.tone-green { background: rgba($color-success, .12); color: $color-success; }
  &.tone-blue { background: rgba($color-info, .12); color: $color-info; }
}
</style>
