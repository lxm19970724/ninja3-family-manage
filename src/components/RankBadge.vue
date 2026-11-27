<script setup lang="ts">
/** 名次徽章：前三名皇冠底章（金/银/铜）+ 居中数字；其余名次普通数字。用于完整战报名次列。 */
import { computed } from 'vue'

const props = withDefaults(defineProps<{ rank: number; size?: number }>(), { size: 32 })

interface Medal { main: string; dark: string; light: string }
const MEDALS: Record<number, Medal> = {
  1: { main: '#F2C14E', dark: '#B8860B', light: '#FFE9A8' }, // 金
  2: { main: '#C3CDD8', dark: '#7C8A9A', light: '#FFFFFF' }, // 银
  3: { main: '#D98E5B', dark: '#A35B2E', light: '#F3CBAE' }, // 铜
}
const medal = computed(() => MEDALS[props.rank] ?? null)
</script>

<template>
  <span v-if="medal" class="rank-badge" :style="{ width: `${size}px`, height: `${size}px` }" :title="`第 ${rank} 名`">
    <svg viewBox="0 0 36 36" width="100%" height="100%" role="img" :aria-label="`第 ${rank} 名`">
      <path
        d="M4 26 L4 10 L12 17 L18 6 L24 17 L32 10 L32 26 Z"
        :fill="medal.main" :stroke="medal.dark" stroke-width="1.2" stroke-linejoin="round"
      />
      <rect x="3.5" y="25.5" width="29" height="5" rx="2" :fill="medal.dark" />
      <circle cx="4" cy="9" r="2.2" :fill="medal.light" :stroke="medal.dark" stroke-width=".8" />
      <circle cx="32" cy="9" r="2.2" :fill="medal.light" :stroke="medal.dark" stroke-width=".8" />
      <circle cx="18" cy="5" r="2.6" :fill="medal.light" :stroke="medal.dark" stroke-width=".8" />
      <text
        x="18" y="24" text-anchor="middle" font-size="15" font-weight="800"
        fill="#FFFFFF" :stroke="medal.dark" stroke-width=".8" paint-order="stroke"
      >{{ rank }}</text>
    </svg>
  </span>
  <span v-else class="rank-badge rank-badge--plain" :style="{ width: `${size}px`, height: `${size}px` }">{{ rank }}</span>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_tokens.scss' as _tokens;
.rank-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
  line-height: 1;

  &--plain {
    color: _tokens.$text-secondary;
    font-size: 13px;
    font-weight: 600;
  }
}
</style>
