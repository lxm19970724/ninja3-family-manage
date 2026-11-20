<script setup lang="ts">
/** KPI 卡：主紫 / 珊瑚 / 明黄 / 成功绿四色循环，配色只读令牌 */
import { computed } from 'vue'

type Tone = 'purple' | 'coral' | 'yellow' | 'success'
interface Props {
  label: string
  value: string | number
  trend?: string
  hint?: string
  tone?: Tone
}
const props = withDefaults(defineProps<Props>(), { trend: '', hint: '', tone: 'purple' })
const toneClass = computed(() => `tone-${props.tone}`)
</script>

<template>
  <article class="kpi-card" :class="toneClass">
    <p class="kpi-card__label">{{ label }}</p>
    <p class="kpi-card__value font-number">{{ value }}</p>
    <p v-if="trend || hint" class="kpi-card__foot">
      <span v-if="trend" class="kpi-card__trend">{{ trend }}</span>
      <span v-if="hint" class="kpi-card__hint">{{ hint }}</span>
    </p>
    <slot />
  </article>
</template>

<style scoped lang="scss">
.kpi-card {
  @include card;
  position: relative;
  padding: $sp-5;
  overflow: hidden;
  &::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 4px;
    background: $brand-purple;
  }
  &.tone-coral::before { background: $brand-coral; }
  &.tone-yellow::before { background: $brand-yellow; }
  &.tone-success::before { background: $color-success; }
  &__label { color: $text-secondary; font-size: 13px; }
  &__value { margin-top: $sp-2; font-size: 30px; font-weight: 600; color: $text-primary; }
  &__foot { margin-top: $sp-2; display: flex; gap: $sp-2; font-size: 12px; }
  &__trend { color: $color-success; }
  &__hint { color: $text-muted; }
}
</style>
