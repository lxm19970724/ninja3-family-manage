<script setup lang="ts">
/** 数据总览：家族成员地域分布（OpenLayers + 天地图浅色分级地图 + 人数排行榜） */
import { ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import GeoMapOL from '@/components/GeoMapOL.vue'
import RegionRanking from '@/components/RegionRanking.vue'
import { useDemo } from '@/stores/demo'

const demo = useDemo()
const mapRef = ref<InstanceType<typeof GeoMapOL> | null>(null)
const rankingRef = ref<InstanceType<typeof RegionRanking> | null>(null)

/** 地图加载/下钻后把当前层级人数同步给排行榜（同一份 /geo/stats 数据，零重复请求） */
function onMapStats(payload: {
  stats: Array<{ adcode: string; count: number }>
  level: number
  parent: string
  names: Record<string, string>
}) {
  rankingRef.value?.onStats(payload)
}
</script>

<template>
  <main class="dashboard">
    <PageHeader title="数据总览" :subtitle="`${demo.tenant.name} · 家族成员地域分布`" eyebrow="DASHBOARD" compact />

    <section class="dashboard__grid">
      <article class="panel panel--map">
        <GeoMapOL ref="mapRef" height="100%" @stats="onMapStats" />
      </article>
      <article class="panel panel--rank">
        <RegionRanking ref="rankingRef" :map-ref="mapRef" />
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

  &__grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: _tokens.$sp-3;
    flex: 1;
    min-height: 0;
  }
}
.panel { @include _mixins.card;
  &--map { display: flex; flex-direction: column; min-height: 0; padding: _tokens.$sp-3;
    :deep(.ol-map-wrap) { flex: 1; min-height: 360px; }
  }
  &--rank { display: flex; flex-direction: column; min-height: 0; padding: _tokens.$sp-3; }
}
@media (max-width: 900px) {
  .dashboard__grid { grid-template-columns: minmax(0, 1fr); }
}
</style>
