<script setup lang="ts">
/** 数据总览（画板 02）：KPI + 成员分布 + 积分趋势 + 待办 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import DonutChart from '@/components/DonutChart.vue'
import BarChart from '@/components/BarChart.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { ROLE_LABEL, useSession } from '@/stores/session'

const demo = useDemo()
const session = useSession()
const router = useRouter()

const qualified = computed(() => demo.abyssReport.rows.filter((row) => row.qualified === true).length)
const pending = computed(() => demo.redemptions.filter((item) => item.status === 'pending').length)
const granted = computed(() => demo.ledger.filter((item) => item.amount > 0).reduce((sum, item) => sum + item.amount, 0))

const slices = computed(() => {
  const roles = ['leader', 'vice', 'elder', 'member'] as const
  const colors = ['var(--brand-purple)', 'var(--color-info)', 'var(--brand-yellow)', 'var(--brand-coral)']
  return roles.map((role, index) => ({
    label: ROLE_LABEL[role],
    value: demo.members.filter((member) => member.role === role).length,
    color: colors[index] as string,
  }))
})

const trend = computed(() => Array.from({ length: 7 }, (_, index) => {
  const day = String(index + 1).padStart(2, '0')
  return {
    label: `11-${day}`,
    value: demo.ledger.filter((item) => item.time.slice(8, 10) === day).reduce((sum, item) => sum + Math.max(0, item.amount), 0),
  }
}))

const todos = computed(() => [
  { label: '待审兑换申请', count: pending, tone: 'coral', path: '/redemptions' },
  { label: '未登记 UID 待补建', count: demo.abyssReport.rows.filter((row) => row.unregistered === true).length, tone: 'purple', path: '/records' },
  { label: '公告草稿', count: demo.announcements.filter((item) => item.status === 'draft').length, tone: 'yellow', path: '/content' },
  { label: '未参与战报（灰显保留）', count: demo.abyssReport.rows.filter((row) => row.absent === true).length, tone: 'gray', path: '/records' },
] as const)
</script>

<template>
  <main class="dashboard">
    <PageHeader title="数据总览" :subtitle="`${demo.tenant.name} · ${demo.abyssReport.week} 战报周期`" eyebrow="DASHBOARD">
      <template #actions>
        <router-link to="/members" class="dashboard__btn">成员管理</router-link>
      </template>
    </PageHeader>

    <section class="dashboard__kpis">
      <KpiCard label="家族成员" :value="demo.members.length" tone="purple" hint="上限 100 人" />
      <KpiCard label="达标成员" :value="qualified" tone="success" :hint="`共 ${demo.abyssReport.rows.length} 行战报`" />
      <KpiCard label="累计发放积分" :value="granted" tone="yellow" />
      <KpiCard label="待审兑换" :value="pending" tone="coral" />
    </section>

    <section class="dashboard__grid">
      <article class="panel">
        <h2>成员分布</h2>
        <div class="dashboard__donut">
          <DonutChart :slices="slices" :size="160" />
          <ul class="dashboard__legend">
            <li v-for="slice in slices" :key="slice.label"><i :style="{ background: slice.color }" />{{ slice.label }} {{ slice.value }}</li>
          </ul>
        </div>
        <p class="dashboard__note">{{ ROLE_LABEL[session.role] }} 视角 · 职位为前端演示合成</p>
      </article>

      <article class="panel">
        <h2>近 7 日积分发放趋势</h2>
        <BarChart :items="trend" />
        <p class="dashboard__note">单位：分 · 数据来自内存流水</p>
      </article>

      <article class="panel">
        <h2>工作台待办</h2>
        <button v-for="todo in todos" :key="todo.label" type="button" class="dashboard__todo" @click="router.push(todo.path)">
          <span>{{ todo.label }}</span>
          <StatusTag :value="String(todo.count)" :label="String(todo.count)" :tone="todo.tone" />
          <span aria-hidden="true">›</span>
        </button>
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">
.dashboard {
  &__btn { padding: 8px 16px; border-radius: $radius-md; background: $brand-purple; color: $text-inverse; font-size: 12px; }
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-5; }
  &__grid { display: grid; grid-template-columns: 1.2fr 1.2fr .9fr; gap: $sp-4; }
  &__donut { @include flex-center; gap: $sp-4; }
  &__legend { display: grid; gap: $sp-2; font-size: 11px; color: $text-secondary; li { display: flex; align-items: center; gap: 6px; i { width: 8px; height: 8px; border-radius: 50%; } } }
  &__note { margin-top: $sp-3; color: $text-muted; font-size: 11px; }
  &__todo { @include flex-between; width: 100%; padding: $sp-3 0; border-bottom: 1px solid $border-color; font-size: 12px; &:last-child { border-bottom: none; } }
}
.panel { @include card; padding: $sp-5; h2 { font-family: $font-title; font-size: 16px; margin-bottom: $sp-4; } }
</style>
