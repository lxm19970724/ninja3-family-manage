<script setup lang="ts">
/** 深渊排班（画板 05）：队伍轮转 + 出勤 + 待办 */
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { hashUid } from '@/mock/utils'

const demo = useDemo()
const router = useRouter()

const teams = computed(() => demo.tenant.teams.map((team, index) => {
  const members = demo.members.filter((member) => member.team === team.id && member.status === 'active')
  const captain = members.find((member) => member.captain)
  const attendance = members.filter((member) => member.challengeCount > 0).length
  return { ...team, members: members.slice(0, 6), captain, count: members.length, attendance, index }
}))

const absent = computed(() => demo.abyssReport.rows.filter((row) => row.absent === true).length)
const unregistered = computed(() => demo.abyssReport.rows.filter((row) => row.unregistered === true).length)
const rotation = computed(() => {
  const day = hashUid(demo.abyssReport.week) % Math.max(1, teams.value.length)
  return teams.value[day]?.name ?? '—'
})
</script>

<template>
  <main class="abyss">
    <PageHeader title="深渊排班" :subtitle="`本周轮值：${rotation} · ${demo.abyssReport.title}`" eyebrow="ABYSS">
      <template #actions>
        <button type="button" class="abyss__btn" @click="router.push('/records')">查看战报</button>
      </template>
    </PageHeader>

    <section class="abyss__kpis">
      <KpiCard label="队伍数量" :value="demo.tenant.teams.length" tone="purple" />
      <KpiCard label="在编成员" :value="demo.members.filter((m) => m.status === 'active' && m.team).length" tone="success" />
      <KpiCard label="未参与战报" :value="absent" tone="yellow" hint="真实记录，灰显保留" />
      <KpiCard label="未登记 UID" :value="unregistered" tone="coral" />
    </section>

    <section class="abyss__grid">
      <article v-for="team in teams" :key="team.id" class="abyss__team">
        <header>
          <h2>{{ team.name }}</h2>
          <StatusTag :value="team.index === 0 ? '值班中' : '轮候'" :tone="team.index === 0 ? 'purple' : 'gray'" />
        </header>
        <p class="abyss__note">{{ team.note }} · {{ team.count }} 人 · 出勤 {{ team.attendance }}</p>
        <div class="abyss__members">
          <div v-for="member in team.members" :key="member.id" class="abyss__member">
            <AvatarBubble :name="member.name" :size="24" />
            <span class="abyss__member-name">{{ member.name }}</span>
            <span v-if="member.captain" class="abyss__captain">队长</span>
          </div>
          <p v-if="!team.members.length" class="abyss__note">暂无在编成员</p>
        </div>
      </article>
    </section>

    <p class="abyss__tip">队伍与出勤由 UID hash 和真实战报挑战次数派生；队长标记为前端演示合成。</p>
  </main>
</template>

<style scoped lang="scss">
.abyss {
  &__btn { padding: 8px 16px; border-radius: $radius-md; background: $brand-purple; color: $text-inverse; font-size: 12px; }
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-5; }
  &__grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-4; }
  &__team { @include card; padding: $sp-5; header { @include flex-between; h2 { font-family: $font-title; font-size: 15px; } } }
  &__note { margin: $sp-2 0 $sp-3; color: $text-muted; font-size: 11px; }
  &__members { display: grid; gap: $sp-2; }
  &__member { @include flex-center; justify-content: flex-start; gap: $sp-2; font-size: 11px; }
  &__member-name { @include ellipsis; flex: 1; }
  &__captain { color: $brand-purple; font-size: 10px; }
  &__tip { margin-top: $sp-4; color: $text-muted; font-size: 11px; }
}
</style>
