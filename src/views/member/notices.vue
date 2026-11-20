<script setup lang="ts">
/** 成员空间 · 家族公告（画板 21 派生）：已发布公告列表 + 详情浮层 */
import { computed, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import type { Announcement } from '@/types'
import { useDemo } from '@/stores/demo'

const demo = useDemo()
const kind = ref<'全部' | '公告' | '通知'>('全部')
const active = ref<Announcement | null>(null)

const published = computed(() => demo.announcements
  .filter((item) => item.status === 'published')
  .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt)))
const visible = computed(() => published.value.filter((item) => kind.value === '全部' || item.kind === kind.value))
const pinnedCount = computed(() => published.value.filter((item) => item.pinned).length)

function open(item: Announcement): void {
  active.value = item
}
function close(): void {
  active.value = null
}
</script>

<template>
  <main class="my-notices">
    <PageHeader title="家族公告" :subtitle="'公告中心 · 已发布内容'" eyebrow="NOTICES" />

    <section class="my-notices__kpis">
      <KpiCard label="已发布" :value="published.length" tone="purple" />
      <KpiCard label="置顶公告" :value="pinnedCount" tone="coral" />
      <KpiCard label="公告" :value="published.filter((i) => i.kind === '公告').length" tone="yellow" />
      <KpiCard label="通知" :value="published.filter((i) => i.kind === '通知').length" tone="success" />
    </section>

    <section class="my-notices__panel">
      <div class="my-notices__tabs">
        <button v-for="item in (['全部', '公告', '通知'] as const)" :key="item" type="button" :class="{ 'is-active': kind === item }" @click="kind = item">{{ item }}</button>
      </div>
      <ul class="notice-list">
        <li v-for="item in visible" :key="item.id" @click="open(item)">
          <div class="notice-list__row">
            <StatusTag v-if="item.pinned" value="pinned" label="置顶" tone="coral" />
            <StatusTag v-else :value="item.kind" :label="item.kind" :tone="item.kind === '公告' ? 'purple' : 'blue'" />
            <strong>{{ item.title }}</strong>
            <span class="notice-list__time">{{ item.publishedAt }} · {{ item.publisher }}</span>
          </div>
          <p>{{ item.content }}</p>
        </li>
      </ul>
    </section>

    <div v-if="active" class="detail-sheet">
      <div class="detail-sheet__mask" @click="close" />
      <section class="detail-sheet__panel">
        <header>
          <h3>{{ active.title }}</h3>
          <button type="button" aria-label="关闭" @click="close">×</button>
        </header>
        <p class="detail-sheet__meta">
          {{ active.kind }} · {{ active.publisher }} · {{ active.publishedAt }}
          <StatusTag v-if="active.auto" value="auto" label="重大变更自动公告" tone="purple" />
        </p>
        <p class="detail-sheet__content">{{ active.content }}</p>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
.my-notices {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-6; }
  &__panel { @include card; padding: $sp-5; }
  &__tabs { display: flex; gap: $sp-2; margin-bottom: $sp-4; button { padding: 6px 14px; border-radius: $radius-pill; background: $bg-page; color: $text-secondary; font-size: 12px; &.is-active { background: $brand-purple; color: $text-inverse; } } }
}
.notice-list { li { padding: $sp-3 0; border-bottom: 1px solid $border-color; cursor: pointer; &:hover p { color: $brand-purple; } } &__row { @include flex-center; justify-content: flex-start; gap: $sp-2; strong { font-size: 13px; } } &__time { margin-left: auto; color: $text-muted; font-size: 10px; } p { margin-top: $sp-2; color: $text-secondary; font-size: 12px; @include ellipsis; } }
.detail-sheet { position: fixed; inset: 0; z-index: 60; &__mask { position: absolute; inset: 0; background: rgba($nav-dark, .5); } &__panel { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 90%; max-width: 560px; padding: $sp-5; border-radius: $radius-lg; background: $card-white; box-shadow: $shadow-modal; header { @include flex-between; margin-bottom: $sp-3; h3 { font-size: 18px; } button { color: $text-muted; font-size: 22px; } } } &__meta { @include flex-center; justify-content: flex-start; gap: $sp-2; color: $text-muted; font-size: 11px; } &__content { margin-top: $sp-4; color: $text-secondary; font-size: 13px; line-height: 1.8; } }
@media (max-width: 1100px) { .my-notices__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
