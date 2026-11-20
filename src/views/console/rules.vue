<script setup lang="ts">
/** 积分规则（画板 06 派生）：名次区间 / 伤害门槛 / 缺席扣分 / 出勤 */
import { Switch, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { toggleRule } from '@/services/points'

const demo = useDemo()

function onToggle(ruleId: string): void {
  if (toggleRule(ruleId)) message.success('规则状态已更新')
  else message.error('当前角色无权修改规则')
}
</script>

<template>
  <main class="rules">
    <PageHeader title="积分规则" subtitle="规则命中口径与 mock/points.ts 的 ruleHit 一致，可启停" eyebrow="RULES" />
    <section class="rules__list">
      <article v-for="rule in demo.tenant.rules" :key="rule.id" class="rules__card">
        <header>
          <div>
            <h2>{{ rule.name }}</h2>
            <p>{{ rule.desc }}</p>
          </div>
          <Switch :checked="rule.enabled" @change="onToggle(rule.id)" />
        </header>
        <div class="rules__meta">
          <StatusTag :value="rule.type" :label="rule.type === 'tier' ? '名次区间' : rule.type === 'damage' ? '伤害门槛' : rule.type === 'abyss' ? '出勤' : '人工'" :tone="rule.enabled ? 'purple' : 'gray'" />
          <span>条件：<code>{{ rule.cond }}</code></span>
          <span>公式：<code>{{ rule.formula }}</code></span>
          <span>优先级：{{ rule.priority }}</span>
        </div>
        <div v-if="rule.tiers" class="rules__tiers">
          <span v-for="tier in rule.tiers" :key="tier.from" class="rules__tier">名次 {{ tier.from }}–{{ tier.to }} → {{ tier.points }} 分</span>
        </div>
        <div v-if="rule.over" class="rules__tiers">
          <span class="rules__tier">名次 > {{ rule.over.rank }} 且挑战 ≥ {{ rule.over.minChallenges }} → {{ rule.over.points }} 分</span>
        </div>
        <div v-if="rule.threshold" class="rules__tiers">
          <span class="rules__tier">伤害 ≥ {{ rule.threshold.toLocaleString() }} 才参与名次奖励</span>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">
.rules {
  &__list { display: grid; grid-template-columns: repeat(2, 1fr); gap: $sp-4; }
  &__card { @include card; padding: $sp-5; header { @include flex-between; h2 { font-family: $font-title; font-size: 15px; } p { margin-top: $sp-1; color: $text-secondary; font-size: 11px; } } }
  &__meta { display: grid; gap: $sp-2; margin-top: $sp-4; font-size: 11px; color: $text-secondary; code { color: $brand-purple; } }
  &__tiers { display: flex; flex-wrap: wrap; gap: $sp-2; margin-top: $sp-3; }
  &__tier { padding: 3px 8px; border-radius: $radius-sm; background: $bg-page; color: $text-secondary; font-size: 10px; }
}
</style>
