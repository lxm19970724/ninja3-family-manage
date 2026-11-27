<script setup lang="ts">
/** 成员空间 · 我的申请（画板 07 派生）：兑换申请进度时间线 */
import { computed, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'

const demo = useDemo()
const session = useSession()
const activeStatus = ref<string>('全部')

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const myRequests = computed(() => demo.redemptions
  .filter((item) => item.memberId === me.value?.id)
  .sort((a, b) => b.applied.localeCompare(a.applied)))
const visible = computed(() => myRequests.value.filter((item) => (
  activeStatus.value === '全部' || item.status === activeStatus.value
)))

const STATUS_LABEL: Record<string, string> = { pending: '待审核', approved: '已通过', fulfilled: '已发放', rejected: '已驳回' }
const STATUS_TONE: Record<string, 'coral' | 'purple' | 'green' | 'gray'> = {
  pending: 'coral', approved: 'purple', fulfilled: 'green', rejected: 'gray',
}
const tabs = ['全部', 'pending', 'approved', 'fulfilled', 'rejected']
</script>

<template>
  <main class="my-requests">
    <PageHeader title="我的申请" :subtitle="`${me?.nameDisplay ?? '家族成员'} · 兑换申请进度与历史`" eyebrow="MY REQUESTS" />

    <section class="my-requests__kpis">
      <KpiCard label="全部申请" :value="myRequests.length" tone="purple" />
      <KpiCard label="待审核" :value="myRequests.filter((i) => i.status === 'pending').length" tone="coral" />
      <KpiCard label="已发放" :value="myRequests.filter((i) => i.status === 'fulfilled').length" tone="success" />
      <KpiCard label="已驳回" :value="myRequests.filter((i) => i.status === 'rejected').length" tone="yellow" />
    </section>

    <section class="my-requests__panel">
      <div class="my-requests__tabs">
        <button v-for="tab in tabs" :key="tab" type="button" :class="{ 'is-active': activeStatus === tab }" @click="activeStatus = tab">
          {{ tab === '全部' ? '全部' : STATUS_LABEL[tab] }}
        </button>
      </div>

      <div v-if="visible.length" class="my-requests__list">
        <article v-for="order in visible" :key="order.id" class="request">
          <div class="request__head">
            <div><strong>{{ order.itemName }}</strong><span class="request__id">{{ order.id }}</span></div>
            <StatusTag :value="order.status" :label="STATUS_LABEL[order.status]" :tone="STATUS_TONE[order.status]" />
          </div>
          <p class="request__meta">申请时间 {{ order.applied }} · {{ order.cost }} 积分 · 联系 {{ order.contact }}</p>
          <p v-if="order.note" class="request__note">备注：{{ order.note }}</p>
          <ol class="timeline">
            <li v-for="(step, index) in order.timeline" :key="index" :class="{ 'is-last': index === order.timeline.length - 1 }">
              <span class="timeline__dot" />
              <span class="timeline__text">{{ step.text }}</span>
              <span class="timeline__time">{{ step.t }} · {{ step.who }}</span>
            </li>
          </ol>
        </article>
      </div>
      <p v-else class="my-requests__empty">当前筛选下暂无兑换申请。</p>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.my-requests {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-6; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; }
  &__tabs { display: flex; gap: _tokens.$sp-2; flex-wrap: wrap; margin-bottom: _tokens.$sp-4; button { padding: 6px 14px; border-radius: _tokens.$radius-pill; background: _tokens.$bg-page; color: _tokens.$text-secondary; font-size: 12px; &.is-active { background: _tokens.$brand-purple; color: _tokens.$text-inverse; } } }
  &__list { display: grid; gap: _tokens.$sp-4; }
  &__empty { padding: _tokens.$sp-8; text-align: center; color: _tokens.$text-muted; font-size: 13px; }
}
.request { padding: _tokens.$sp-4; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; &__head { @include _mixins.flex-between; strong { font-size: 14px; } } &__id { margin-left: _tokens.$sp-2; color: _tokens.$text-muted; font-size: 11px; } &__meta { margin-top: _tokens.$sp-2; color: _tokens.$text-secondary; font-size: 11px; } &__note { margin-top: _tokens.$sp-1; color: _tokens.$text-muted; font-size: 11px; } }
.timeline { margin-top: _tokens.$sp-3; padding-left: _tokens.$sp-2; list-style: none; li { position: relative; padding: 0 0 _tokens.$sp-3 _tokens.$sp-5; border-left: 1px solid _tokens.$border-color; &:last-child { border-left-color: transparent; } } &__dot { position: absolute; left: -4px; top: 2px; width: 8px; height: 8px; border-radius: 50%; background: _tokens.$brand-purple; } &__text { font-size: 12px; color: _tokens.$text-primary; } &__time { margin-left: _tokens.$sp-2; font-size: 10px; color: _tokens.$text-muted; } }
@media (max-width: 1100px) { .my-requests__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
