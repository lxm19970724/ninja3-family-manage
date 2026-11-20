<script setup lang="ts">
/** 内联 SVG 柱状图（画板 02/06 派生），零图表依赖 */
import { computed } from 'vue'

interface BarItem { label: string; value: number }
interface Props { items: BarItem[]; color?: string; height?: number }
const props = withDefaults(defineProps<Props>(), { color: 'var(--brand-purple)', height: 120 })

const max = computed(() => Math.max(1, ...props.items.map((item) => item.value)))
const bars = computed(() => props.items.map((item) => ({
  ...item,
  barHeight: Math.max(3, Math.round((item.value / max.value) * (props.height - 28))),
})))
const slot = computed(() => 280 / Math.max(1, props.items.length))
</script>

<template>
  <svg class="bar-chart" :viewBox="`0 0 280 ${height + 8}`" role="img" aria-label="柱状趋势图">
    <line x1="6" :y1="height" x2="274" :y2="height" stroke="var(--border-color)" />
    <g v-for="(item, index) in bars" :key="item.label">
      <rect
        :x="10 + index * slot"
        :y="height - item.barHeight"
        :width="Math.max(6, slot - 12)"
        :height="item.barHeight"
        rx="4"
        :fill="color"
        :opacity="0.55 + (index / Math.max(1, bars.length)) * 0.4"
      />
      <text :x="10 + index * slot + Math.max(6, slot - 12) / 2" :y="height + 12" text-anchor="middle" font-size="9" fill="var(--text-muted)">{{ item.label }}</text>
      <text :x="10 + index * slot + Math.max(6, slot - 12) / 2" :y="height - item.barHeight - 3" text-anchor="middle" font-size="9" fill="var(--text-secondary)">{{ item.value }}</text>
    </g>
  </svg>
</template>

<style scoped lang="scss">
.bar-chart { width: 100%; max-width: 340px; }
</style>
