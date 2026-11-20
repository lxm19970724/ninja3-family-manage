<script setup lang="ts">
/** 统一页头：标题 + 副标题 + 右侧操作区（对应画板 24 规范） */
interface Props {
  title: string
  subtitle?: string
  eyebrow?: string
}
withDefaults(defineProps<Props>(), { subtitle: '', eyebrow: '' })
</script>

<template>
  <header class="page-header">
    <div class="page-header__text">
      <p v-if="eyebrow" class="page-header__eyebrow">{{ eyebrow }}</p>
      <h1 class="page-header__title">{{ title }}</h1>
      <p v-if="subtitle" class="page-header__subtitle">{{ subtitle }}</p>
    </div>
    <div class="page-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<style scoped lang="scss">
.page-header {
  @include flex-between;
  gap: $sp-4;
  margin-bottom: $sp-6;
  &__eyebrow {
    color: $brand-purple;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: .08em;
    margin-bottom: $sp-1;
  }
  &__title {
    font-family: $font-title;
    font-size: 26px;
    color: $text-primary;
    line-height: 1.3;
  }
  &__subtitle {
    margin-top: $sp-1;
    color: $text-secondary;
    font-size: 14px;
  }
  &__actions {
    display: flex;
    align-items: center;
    gap: $sp-2;
    flex-shrink: 0;
  }
}
</style>
