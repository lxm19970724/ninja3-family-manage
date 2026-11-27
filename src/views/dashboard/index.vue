<script setup lang="ts">
/** 数据总览：家族成员总览飞线图 */
import PageHeader from '@/components/PageHeader.vue'
import MemberMapChart from '@/components/MemberMapChart.vue'
import { useDemo } from '@/stores/demo'

const demo = useDemo()
</script>

<template>
  <main class="dashboard">
    <PageHeader title="数据总览" :subtitle="`${demo.tenant.name} · ${demo.abyssReport.week} 战报周期`" eyebrow="DASHBOARD" />

    <section class="dashboard__grid">
      <article class="panel panel--map">
        <MemberMapChart height="100%" />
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
  gap: _tokens.$sp-5;
  height: 100%;
  min-height: 560px;

  &__grid { display: grid; grid-template-columns: 1fr; flex: 1; min-height: 0; }
}
.panel { @include _mixins.card;
  &--map { grid-column: span 1; display: flex; flex-direction: column; min-height: 0; padding: _tokens.$sp-3;
    :deep(.member-map) { flex: 1; min-height: 360px; height: auto !important; }
  }
}
</style>
