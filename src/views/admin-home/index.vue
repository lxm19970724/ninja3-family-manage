<script setup lang="ts">
/** 管理员工作台：常用管理入口 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import { useDemo } from '@/stores/demo'
import { useSession, ROLE_LABEL } from '@/stores/session'

const demo = useDemo()
const session = useSession()
const router = useRouter()
const pending = computed(() => demo.redemptions.filter((item) => item.status === 'pending').length)
const familyLabel = computed(() => session.familyName || demo.tenant.name || '家族')
</script>

<template>
  <main class="admin-home">
    <PageHeader title="管理员工作台" :subtitle="`${ROLE_LABEL[session.role]} · ${familyLabel}`" eyebrow="ADMIN CONSOLE" />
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
          <button type="button" @click="router.push('/members')"><strong>成员管理</strong><span>成员与任命 →</span></button>
          <button type="button" @click="router.push('/subscription')"><strong>订阅与续费</strong><span>套餐、席位与到期 →</span></button>
          <button type="button" @click="router.push('/audit')"><strong>权限与审计</strong><span>角色矩阵与操作日志 →</span></button>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.admin-home {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-4; }
  &__grid { display: grid; grid-template-columns: 1fr; gap: _tokens.$sp-4; }
  &__card { @include _mixins.card; padding: _tokens.$sp-5; h2 { font-family: _tokens.$font-title; font-size: 16px; margin-bottom: _tokens.$sp-4; } }
  &__entries { display: grid; grid-template-columns: 1fr 1fr; gap: _tokens.$sp-3; button { padding: _tokens.$sp-4; border-radius: _tokens.$radius-md; background: _tokens.$bg-page; text-align: left; strong { display: block; color: _tokens.$text-primary; font-size: 13px; } span { display: block; margin-top: _tokens.$sp-2; color: _tokens.$text-muted; font-size: 11px; } &:hover { background: rgba(_tokens.$brand-purple, .08); } } }
}
</style>
