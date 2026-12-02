<script setup lang="ts">
/** 统一页头：标题 + 副标题 + 右侧操作区（对应画板 24 规范） */
interface Props {
  title: string
  subtitle?: string
  eyebrow?: string
  /** 紧凑模式：压缩标题区与内容的间距（单屏数据页用） */
  compact?: boolean
}
withDefaults(defineProps<Props>(), { subtitle: '', eyebrow: '', compact: false })
</script>

<template>
  <header class="page-header" :class="{ 'page-header--compact': compact }">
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

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.page-header {
  @include _mixins.flex-between;
  gap: _tokens.$sp-4;
  margin-bottom: _tokens.$sp-6;
  &__eyebrow {
    color: _tokens.$brand-purple;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: .08em;
    margin-bottom: _tokens.$sp-1;
  }
  &__title {
    font-family: _tokens.$font-title;
    font-size: 26px;
    color: _tokens.$text-primary;
    line-height: 1.3;
  }
  &__subtitle {
    margin-top: _tokens.$sp-1;
    color: _tokens.$text-secondary;
    font-size: 14px;
  }
  &__actions {
    display: flex;
    align-items: center;
    gap: _tokens.$sp-2;
    flex-shrink: 0;
  }

  &--compact {
    margin-bottom: _tokens.$sp-2;

    .page-header__title { font-size: 22px; }
  }
}
</style>
