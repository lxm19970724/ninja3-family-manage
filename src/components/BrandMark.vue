<script setup lang="ts">
/** 品牌图标：参考《忍者必须死3》官网小黑形象重绘——蒙面忍者 + 红色围巾飘带。 */
withDefaults(defineProps<{ size?: number | string; glow?: boolean }>(), {
  size: 34,
  glow: false,
})
</script>

<template>
  <svg
    class="brand-mark"
    :class="{ 'brand-mark--glow': glow }"
    :width="size"
    :height="size"
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="家族管理标志"
  >
    <!-- 红色围巾飘带（向右后方猎猎） -->
    <path d="M39 37c6-1 11-5 16-11-2 7-6 12-11 15 5 0 9-2 13-6-3 8-9 12-17 13l-6-6z" fill="#E4322B" />
    <path d="M41 40c5-1 9-3 12-7-1 5-4 8-8 10l-6-2z" fill="#FF6B5E" opacity=".85" />
    <!-- 忍者头部：黑色头巾轮廓 -->
    <path d="M32 8c-11 0-19 8-19 19v9c0 8 6 14 14 16l5 4 5-4c8-2 14-8 14-16v-9c0-11-8-19-19-19z" fill="#1C1D24" />
    <!-- 头巾高光（左上受光） -->
    <path d="M32 8c-11 0-19 8-19 19v4c1-10 8-17 19-17 10 0 18 7 19 17v-4c0-11-8-19-19-19z" fill="#343743" />
    <!-- 蒙面眼带（红） -->
    <path d="M14 30c6-3 12-4 18-4s12 1 18 4l-1 9c-6-3-11-4-17-4s-11 1-17 4z" fill="#E4322B" />
    <path d="M16 32c5-2 10-3 16-3s11 1 16 3l-.4 2.5c-5-2-10-3-15.6-3s-10.6 1-15.6 3z" fill="#FF6B5E" opacity=".7" />
    <!-- 双眼（冷白，锐利） -->
    <path d="M22 35.5c2.4-1.6 5-2 7.2-1.1-2.2 2.3-4.7 3-7.2 2.6z" fill="#F4F6FA" />
    <path d="M42 35.5c-2.4-1.6-5-2-7.2-1.1 2.2 2.3 4.7 3 7.2 2.6z" fill="#F4F6FA" />
    <!-- 面罩下半（深灰） -->
    <path d="M17 42c4 2 9 3 15 3s11-1 15-3c-2 7-8 11-15 13-7-2-13-6-15-13z" fill="#111218" />
    <path d="M25 47c4 1.6 10 1.6 14 0" stroke="#3A3D48" stroke-width="1.4" stroke-linecap="round" />
    <!-- 头巾小结（顶部） -->
    <path d="M40 11l7-5-2 7 5 2-8 2z" fill="#E4322B" />
  </svg>
</template>

<style scoped lang="scss">
.brand-mark {
  display: block;
  flex-shrink: 0;

  &--glow {
    filter: drop-shadow(0 0 6px rgba(#E4322B, .45));
  }
}
</style>
