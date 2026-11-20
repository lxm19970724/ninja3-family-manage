<script setup lang="ts">
/** 成员空间 · 我的概览（画板 02 派生）：个人积分 / 名次 / 待办 */
import { computed } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import DonutChart from '@/components/DonutChart.vue'
import BarChart from '@/components/BarChart.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { dateOf } from '@/mock/utils'

const demo = useDemo()
const session = useSession()

/** 当前登录成员；演示访客兜底到成员种子账号 */
const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const myReport = computed(() => demo.abyssReport.rows.find((row) => row.uid === (me.value?.account ?? session.account)))
const myRequests = computed(() => demo.redemptions.filter((item) => item.memberId === me.value?.id))
const myLedger = computed(() => demo.ledger.filter((item) => item.memberId === me.value?.id))

/** 积分构成环形图 */
const pointSlices = computed(() => [
  { label: '可用积分', value: me.value?.points ?? 0, color: 'var(--brand-purple)' },
  { label: '冻结积分', value: me.value?.frozen ?? 0, color: 'var(--brand-coral)' },
])

/** 最近 6 笔积分流水趋势（时间倒序） */
const pointTrend = computed(() => [...myLedger.value]
  .sort((a, b) => a.time.localeCompare(b.time))
  .slice(-6)
  .map((item) => ({ label: dateOf(item.time).slice(5), value: item.amount })))

const pendingCount = computed(() => myRequests.value.filter((item) => item.status === 'pending').length)
const regionFilled = computed(() => Boolean(me.value?.province && me.value?.city && me.value?.district))

interface Todo { label: string; done: boolean; to: string }
const todos = computed<Todo[]>(() => [
  { label: '补录省 / 市 / 区县资料', done: regionFilled.value, to: '/my-profile' },
  { label: '查看我的深渊战报', done: Boolean(myReport.value), to: '/my-records' },
  { label: '处理兑换申请（待审 ' + pendingCount.value + '）', done: pendingCount.value === 0, to: '/my-requests' },
  { label: '浏览兑换商城', done: myRequests.value.length > 0, to: '/my-shop' },
])
</script>

<template>
  <main class="my-overview">
    <PageHeader title="我的概览" :subtitle="me ? `${me.name} · ${me.title || '家族成员'}` : '家族成员空间'" eyebrow="MY SPACE" />

    <section class="my-overview__kpis">
      <KpiCard label="可用积分" :value="me?.points ?? 0" tone="purple" hint="可用于兑换" />
      <KpiCard label="冻结积分" :value="me?.frozen ?? 0" tone="coral" hint="审核中暂冻结" />
      <KpiCard label="深渊名次" :value="myReport?.rank ?? '—'" :hint="myReport?.absent ? '未参与' : '本周战报'" tone="yellow" />
      <KpiCard label="待审申请" :value="pendingCount" tone="success" hint="我的兑换单" />
    </section>

    <section class="my-overview__grid">
      <article class="panel panel--chart">
        <h2>积分构成</h2>
        <div class="panel__chart"><DonutChart :slices="pointSlices" :size="160" /></div>
        <ul class="legend">
          <li v-for="slice in pointSlices" :key="slice.label"><i :style="{ background: slice.color }" />{{ slice.label }} <strong class="font-number">{{ slice.value }}</strong></li>
        </ul>
      </article>
      <article class="panel panel--chart">
        <h2>近期积分流水</h2>
        <BarChart :items="pointTrend" color="var(--brand-purple)" :height="150" />
        <p class="panel__note">数据来自 useDemo() 内存态，刷新即恢复初始态。</p>
      </article>
      <article class="panel">
        <h2>我的待办</h2>
        <ul class="todos">
          <li v-for="todo in todos" :key="todo.label">
            <StatusTag :value="todo.done ? 'done' : 'todo'" :label="todo.done ? '已完成' : '待处理'" :tone="todo.done ? 'green' : 'coral'" />
            <router-link :to="todo.to">{{ todo.label }}</router-link>
          </li>
        </ul>
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">
.my-overview {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-6; }
  &__grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-4; }
}
.panel { @include card; padding: $sp-5; h2 { font-size: 15px; margin-bottom: $sp-4; } &__chart { @include flex-center; } &__note { margin-top: $sp-3; color: $text-muted; font-size: 11px; } }
.legend { margin-top: $sp-3; li { @include flex-between; font-size: 12px; color: $text-secondary; padding: 3px 0; i { width: 9px; height: 9px; border-radius: 3px; margin-right: $sp-2; } strong { margin-left: auto; } } }
.todos { li { @include flex-center; justify-content: flex-start; gap: $sp-3; padding: $sp-2 0; border-bottom: 1px solid $border-color; a { color: $text-primary; font-size: 13px; &:hover { color: $brand-purple; } } } }
@media (max-width: 1100px) { .my-overview { &__kpis { grid-template-columns: repeat(2, 1fr); } &__grid { grid-template-columns: 1fr; } } }
</style>
