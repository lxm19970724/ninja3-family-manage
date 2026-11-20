<script setup lang="ts">
/** 管理员工作台（画板 12）：开通/任命入口 + 职责边界说明 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { useSession, ROLE_LABEL } from '@/stores/session'

const demo = useDemo()
const session = useSession()
const router = useRouter()
const pending = computed(() => demo.redemptions.filter((item) => item.status === 'pending').length)

const duties = [
  '管理员由平台方开通，一个账号只绑定一个家族，不支持切换家族。',
  '可任命族长 / 副族长 / 长老 / 成员；任命权限受 appointableRoles() 约束。',
  '可查看成员变动、账号管理与订阅状态；战报结算与积分规则由族长执行。',
  '所有写操作写入内存态，刷新后恢复到 schema 初始态。',
]
</script>

<template>
  <main class="admin-home">
    <PageHeader title="管理员工作台" :subtitle="`${ROLE_LABEL[session.role]} · ${demo.tenant.name}`" eyebrow="ADMIN CONSOLE" />
    <section class="admin-home__kpis">
      <KpiCard label="家族成员" :value="demo.members.length" tone="purple" />
      <KpiCard label="管理职位" :value="demo.members.filter((m) => m.role !== 'member').length" tone="coral" />
      <KpiCard label="待审兑换" :value="pending" tone="yellow" />
      <KpiCard label="订阅状态" :value="demo.tenant.status === 'active' ? '有效' : '需续费'" tone="success" />
    </section>

    <section class="admin-home__grid">
      <article class="admin-home__card">
        <h2>常用入口</h2>
        <div class="admin-home__entries">
          <button type="button" @click="router.push('/members')"><strong>成员与任命</strong><span>任命族长 / 长老，授予称号 →</span></button>
          <button type="button" @click="router.push('/accounts')"><strong>账号管理</strong><span>管理员与成员 UID 账号 →</span></button>
          <button type="button" @click="router.push('/subscription')"><strong>订阅与续费</strong><span>套餐、席位与到期 →</span></button>
          <button type="button" @click="router.push('/audit')"><strong>权限与审计</strong><span>角色矩阵与操作日志 →</span></button>
        </div>
      </article>
      <article class="admin-home__card">
        <h2>职责边界</h2>
        <ul class="admin-home__duties">
          <li v-for="duty in duties" :key="duty">{{ duty }}</li>
        </ul>
        <StatusTag value="演示专用" label="角色可由顶栏切换" tone="purple" />
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">
.admin-home {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-4; }
  &__grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: $sp-4; }
  &__card { @include card; padding: $sp-5; h2 { font-family: $font-title; font-size: 16px; margin-bottom: $sp-4; } }
  &__entries { display: grid; grid-template-columns: 1fr 1fr; gap: $sp-3; button { padding: $sp-4; border-radius: $radius-md; background: $bg-page; text-align: left; strong { display: block; color: $text-primary; font-size: 13px; } span { display: block; margin-top: $sp-2; color: $text-muted; font-size: 11px; } &:hover { background: rgba($brand-purple, .08); } } }
  &__duties { display: grid; gap: $sp-3; margin-bottom: $sp-4; li { padding-left: $sp-4; position: relative; color: $text-secondary; font-size: 12px; line-height: 1.7; &::before { content: '•'; position: absolute; left: 0; color: $brand-purple; } } }
}
</style>
