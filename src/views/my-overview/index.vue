<script setup lang="ts">
/**
 * 数据总览（成员侧）· 家族成员地域分布
 * 布局与家族侧「数据总览」一致：紧凑页头 + 单张全屏 OpenLayers 浅色分级地图。
 * 成员端无权读取成员明细，地图走 /api/geo/stats 聚合数据，
 * 只展示各地区人数，不暴露成员姓名与精确地区。
 */
import PageHeader from '@/components/PageHeader.vue'
import GeoMapOL from '@/components/GeoMapOL.vue'
import { useDemo } from '@/stores/demo'

const demo = useDemo()
</script>

<template>
  <main class="dashboard">
    <PageHeader title="数据总览" :subtitle="`${demo.tenant.name} · 家族成员地域分布`" eyebrow="DASHBOARD" compact />

    <section class="dashboard__grid">
      <article class="panel panel--map">
        <GeoMapOL height="100%" source="aggregate" />
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.dashboard {
  display: flex;
  flex-direction: column;
  gap: _tokens.$sp-3;
  height: 100%;
  min-height: 560px;

  &__grid { display: grid; grid-template-columns: 1fr; flex: 1; min-height: 0; }
}
.panel { @include _mixins.card;
  &--map { grid-column: span 1; display: flex; flex-direction: column; min-height: 0; padding: _tokens.$sp-3;
    :deep(.ol-map-wrap) { flex: 1; min-height: 360px; }
  }
}
</style>
