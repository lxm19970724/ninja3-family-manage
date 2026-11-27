<script setup lang="ts">
/** 订阅与续费（画板 10）：当前套餐、席位、到期与续费弹窗 */
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import RenewModal from '@/components/modal/RenewModal.vue'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { renew as renewApi } from '@/services/tenant'

const demo = useDemo()
const session = useSession()
const renewOpen = ref(false)
const remaining = computed(() => Math.max(0, demo.tenant.seats - demo.members.length))

const history = computed(() => demo.imports.filter((item) => item.type === 'points').map((item) => ({
  id: item.id,
  date: item.time.slice(0, 10),
  plan: demo.tenant.plan,
  seats: demo.tenant.seats,
  amount: 6800,
  method: '对公转账',
  status: item.status,
})))

async function renew(plan: string, months: number, termUnit: string): Promise<void> {
  if (!can('subscription', session)) { message.error('当前角色无权续费'); return }
  const result = await renewApi(plan, months, termUnit)
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) renewOpen.value = false
}
</script>

<template>
  <main class="subscription">
    <PageHeader title="订阅与续费" :subtitle="`当前套餐：${demo.tenant.plan} · 到期 ${demo.tenant.expireAt}`" eyebrow="SUBSCRIPTION">
      <template #actions>
        <button type="button" class="subscription__btn" @click="renewOpen = true">续费 / 升级</button>
      </template>
    </PageHeader>

    <section class="subscription__kpis">
      <KpiCard label="席位上限" :value="demo.tenant.seats" tone="purple" />
      <KpiCard label="已使用席位" :value="demo.members.length" tone="coral" />
      <KpiCard label="剩余席位" :value="remaining" tone="success" />
      <KpiCard label="订阅状态" :value="demo.tenant.status === 'active' ? '有效' : '需续费'" tone="yellow" />
    </section>

    <section class="subscription__grid">
      <article class="subscription__card">
        <h2>当前订阅</h2>
        <p><span>家族</span><strong>{{ demo.tenant.name }}</strong></p>
        <p><span>套餐</span><strong>{{ demo.tenant.plan }}</strong></p>
        <p><span>到期</span><strong class="font-number">{{ demo.tenant.expireAt }}</strong></p>
        <p><span>状态</span><StatusTag :value="demo.tenant.status" :label="demo.tenant.status === 'active' ? '在服务' : '到期预警'" /></p>
      </article>
      <article class="subscription__card">
        <h2>续费记录</h2>
        <div v-for="item in history" :key="item.id" class="subscription__record">
          <span class="font-number">{{ item.date }}</span>
          <span>{{ item.plan }} · {{ item.seats }} 席位</span>
          <strong>¥{{ item.amount.toLocaleString() }}</strong>
        </div>
        <p v-if="!history.length" class="subscription__empty">暂无续费记录，可在 T05 接入统一账单。</p>
      </article>
    </section>

    <RenewModal :open="renewOpen" @confirm="renew" @cancel="renewOpen = false" />
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.subscription {
  &__btn { padding: 8px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; }
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-4; }
  &__grid { display: grid; grid-template-columns: 1fr 1fr; gap: _tokens.$sp-4; }
  &__card { @include _mixins.card; padding: _tokens.$sp-5; h2 { font-family: _tokens.$font-title; font-size: 16px; margin-bottom: _tokens.$sp-4; } p { @include _mixins.flex-between; padding: _tokens.$sp-2 0; border-bottom: 1px solid _tokens.$border-color; font-size: 12px; span { color: _tokens.$text-secondary; } } }
  &__record { @include _mixins.flex-between; padding: _tokens.$sp-3 0; border-bottom: 1px solid _tokens.$border-color; font-size: 12px; }
  &__empty { color: _tokens.$text-muted; font-size: 11px; margin-top: _tokens.$sp-3; }
}
</style>
