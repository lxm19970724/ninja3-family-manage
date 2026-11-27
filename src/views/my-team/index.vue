<script setup lang="ts">
/** 我的空间 · 我的队伍：只读展示自己所在队伍、队长与队友（成员无排班操作权限） */
import { onMounted, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import { useSession } from '@/stores/session'
import { fetchMyTeam } from '@/services/abyssSchedule'
import type { TeamView } from '@/api/abyss'

const session = useSession()
const team = ref<TeamView | null>(null)
const loading = ref(true)

onMounted(async () => {
  team.value = await fetchMyTeam()
  loading.value = false
})
</script>

<template>
  <main class="my-team">
    <PageHeader title="我的队伍"
      :subtitle="`${session.account} · 仅展示你所在的队伍与队长`" eyebrow="MY TEAM" />

    <section v-if="loading" class="my-team__panel">加载中…</section>

    <template v-else-if="team">
      <section class="my-team__hero">
        <div class="my-team__hero-icon">队</div>
        <div class="my-team__hero-main">
          <h2>{{ team.name }}</h2>
          <p>{{ team.note || '暂无队伍备注' }}</p>
        </div>
        <div class="my-team__hero-stat">
          <strong>{{ team.count }}</strong><span>队员</span>
        </div>
        <div class="my-team__hero-stat">
          <strong>{{ team.attendance }}</strong><span>出勤</span>
        </div>
      </section>

      <section class="my-team__panel">
        <h3>队长</h3>
        <div v-if="team.captain" class="my-team__captain">
          <AvatarBubble :name="team.captain.name" :size="40" />
          <div>
            <strong>{{ team.captain.name }}</strong>
            <span>UID {{ team.captain.account }}</span>
          </div>
        </div>
        <p v-else class="my-team__empty">本队暂未设置队长</p>
      </section>

      <section class="my-team__panel">
        <h3>队员名单</h3>
        <div class="my-team__list">
          <div v-for="m in team.members" :key="m.id" class="my-team__row">
            <AvatarBubble :name="m.name" :size="28" />
            <span class="my-team__name">{{ m.name }}</span>
            <span class="my-team__uid">UID {{ m.account }}</span>
            <span v-if="m.captain" class="my-team__badge">队长</span>
            <span v-if="m.id === team.me?.id" class="my-team__badge my-team__badge--me">我</span>
          </div>
        </div>
      </section>
    </template>

    <section v-else class="my-team__panel">
      <p class="my-team__empty">你当前还没有加入任何队伍，请联系家族管理安排。</p>
    </section>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.my-team {
  display: grid;
  gap: _tokens.$sp-5;
  &__hero { @include _mixins.card; display: flex; align-items: center; gap: _tokens.$sp-4; padding: _tokens.$sp-6; }
  &__hero-icon { @include _mixins.flex-center; width: 56px; height: 56px; border-radius: _tokens.$radius-md; background: rgba(_tokens.$brand-purple, .1); color: _tokens.$brand-purple; font-family: _tokens.$font-title; font-size: 22px; }
  &__hero-main { flex: 1; h2 { font-family: _tokens.$font-title; font-size: 18px; } p { margin-top: 4px; color: _tokens.$text-muted; font-size: 12px; } }
  &__hero-stat { display: grid; justify-items: center; gap: 2px; strong { font-size: 22px; color: _tokens.$brand-purple; } span { font-size: 11px; color: _tokens.$text-muted; } }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; h3 { margin-bottom: _tokens.$sp-4; font-size: 14px; } }
  &__captain { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-3; div { display: grid; gap: 2px; strong { font-size: 13px; } span { font-size: 11px; color: _tokens.$text-muted; } } }
  &__list { display: grid; gap: _tokens.$sp-3; }
  &__row { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-3; font-size: 12px; }
  &__name { flex: 1; }
  &__uid { color: _tokens.$text-muted; font-size: 11px; }
  &__badge { padding: 2px 8px; border-radius: _tokens.$radius-pill; background: rgba(_tokens.$brand-purple, .1); color: _tokens.$brand-purple; font-size: 10px;
    &--me { background: rgba(_tokens.$color-success, .12); color: _tokens.$color-success; }
  }
  &__empty { color: _tokens.$text-muted; font-size: 12px; }
}
</style>
