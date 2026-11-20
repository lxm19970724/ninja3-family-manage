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

function renew(plan: string, months: number): void {
  if (!can('subscription', session)) { message.error('当前角色无权续费'); return }
  const next = new Date(`${demo.tenant.expireAt}T00:00:00`)
  next.setMonth(next.getMonth() + months)
  demo.tenant.expireAt = next.toISOString().slice(0, 10)
  demo.tenant.plan = plan as typeof demo.tenant.plan
  demo.tenant.seats = plan === '旗舰版' ? 100 : plan === '标准版' ? 60 : 30
  demo.tenant.status = 'active'
  renewOpen.value = false
  message.success(`续费成功：${plan} · 有效期至 ${demo.tenant.expireAt}`)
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
.subscription {
  &__btn { padding: 8px 16px; border-radius: $radius-md; background: $brand-purple; color: $text-inverse; font-size: 12px; }
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-4; }
  &__grid { display: grid; grid-template-columns: 1fr 1fr; gap: $sp-4; }
  &__card { @include card; padding: $sp-5; h2 { font-family: $font-title; font-size: 16px; margin-bottom: $sp-4; } p { @include flex-between; padding: $sp-2 0; border-bottom: 1px solid $border-color; font-size: 12px; span { color: $text-secondary; } } }
  &__record { @include flex-between; padding: $sp-3 0; border-bottom: 1px solid $border-color; font-size: 12px; }
  &__empty { color: $text-muted; font-size: 11px; margin-top: $sp-3; }
}
</style>
