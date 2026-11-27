<script setup lang="ts">
/** 内联 SVG 柱状图（画板 02/06 派生），零图表依赖；支持完整数值标签、自定义画布宽度与单柱着色 */
import { computed } from 'vue'

interface BarItem {
  label: string
  value: number
  /** 柱顶显示文本；大数传完整格式化值，避免缩写 */
  display?: string
  /** 单柱颜色（用于高亮最高 / 最低）；未提供则回退到组件 color */
  color?: string
}
interface Props { items: BarItem[]; color?: string; height?: number; width?: number }
const props = withDefaults(defineProps<Props>(), { color: 'var(--brand-purple)', height: 120, width: 280 })

const max = computed(() => Math.max(1, ...props.items.map((item) => item.value)))
const bars = computed(() => props.items.map((item) => ({
  ...item,
  barHeight: Math.max(3, Math.round((item.value / max.value) * (props.height - 28))),
  fill: item.color ?? props.color,
})))
const slot = computed(() => props.width / Math.max(1, props.items.length))
</script>

<template>
  <svg class="bar-chart" :viewBox="`0 0 ${width} ${height + 8}`" :style="{ maxWidth: `${Math.max(width, 340)}px` }" role="img" aria-label="柱状趋势图">
    <line x1="6" :y1="height" :x2="width - 6" :y2="height" stroke="var(--border-color)" />
    <g v-for="(item, index) in bars" :key="item.label">
      <rect
        :x="10 + index * slot"
        :y="height - item.barHeight"
        :width="Math.max(6, slot - 12)"
        :height="item.barHeight"
        rx="4"
        :fill="item.fill"
        :opacity="0.55 + (index / Math.max(1, bars.length)) * 0.4"
      />
      <text :x="10 + index * slot + Math.max(6, slot - 12) / 2" :y="height + 12" text-anchor="middle" font-size="9" fill="var(--text-muted)">{{ item.label }}</text>
      <text :x="10 + index * slot + Math.max(6, slot - 12) / 2" :y="height - item.barHeight - 3" text-anchor="middle" font-size="9" font-weight="600" :fill="item.color ?? 'var(--text-secondary)'">{{ item.display ?? item.value }}</text>
    </g>
  </svg>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.bar-chart { display: block; width: 100%; }
</style>
