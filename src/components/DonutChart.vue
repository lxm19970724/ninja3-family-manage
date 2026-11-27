<script setup lang="ts">
/** 内联 SVG 环形分布图（画板 02），零图表依赖 */
import { computed } from 'vue'

interface Slice { label: string; value: number; color: string }
interface Props { slices: Slice[]; size?: number }
const props = withDefaults(defineProps<Props>(), { size: 150 })

const radius = 42
const circumference = 2 * Math.PI * radius
const total = computed(() => props.slices.reduce((sum, slice) => sum + slice.value, 0))
const segments = computed(() => {
  let offset = 0
  return props.slices.map((slice) => {
    const fraction = total.value ? slice.value / total.value : 0
    const segment = {
      ...slice,
      dash: `${circumference * fraction} ${circumference}`,
      offset: -circumference * offset,
    }
    offset += fraction
    return segment
  })
})
</script>

<template>
  <div class="donut" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg viewBox="0 0 100 100" role="img" aria-label="分布环形图">
      <circle v-if="!total" cx="50" cy="50" r="42" fill="none" stroke="var(--border-color)" stroke-width="12" />
      <circle
        v-for="segment in segments"
        :key="segment.label"
        cx="50" cy="50" r="42" fill="none"
        :stroke="segment.color" stroke-width="12"
        :stroke-dasharray="segment.dash"
        :stroke-dashoffset="segment.offset"
        transform="rotate(-90 50 50)"
      />
    </svg>
    <div class="donut__center">
      <strong class="font-number">{{ total }}</strong>
      <span>合计</span>
    </div>
  </div>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.donut { position: relative; svg { width: 100%; height: 100%; } &__center { position: absolute; inset: 0; @include _mixins.flex-center; flex-direction: column; strong { font-size: 22px; } span { font-size: 10px; color: _tokens.$text-muted; } } }
</style>
