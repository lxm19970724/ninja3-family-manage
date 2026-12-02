<script setup lang="ts">
/** 我的空间 · 我的队伍：一屏展示队伍概况、队长与队友（成员无排班操作权限） */
import { computed, onMounted, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import AppIcon from '@/components/AppIcon.vue'
import { fetchMyTeam } from '@/services/abyssSchedule'
import type { TeamView } from '@/api/abyss'

const team = ref<TeamView | null>(null)
const loading = ref(true)

onMounted(async () => {
  team.value = await fetchMyTeam()
  loading.value = false
})

const teamInitial = computed(() => (team.value?.name || '队').trim().slice(0, 1) || '队')
const isMe = (memberId: string): boolean => team.value?.me?.id === memberId
</script>

<template>
  <main class="my-team">
    <PageHeader compact title="我的队伍" subtitle="深渊队伍 · 队友与队长一览" eyebrow="MY TEAM" />

    <section v-if="loading" class="my-team__loading">
      <div class="my-team__loading-banner" />
      <div class="my-team__loading-grid">
        <i v-for="n in 8" :key="n" />
      </div>
    </section>

    <template v-else-if="team">
      <!-- 队伍横幅 + 队长聚光 -->
      <section class="my-team__overview">
        <div class="my-team__banner">
          <AppIcon name="shuriken" :size="104" class="my-team__watermark" />
          <div class="my-team__seal">{{ teamInitial }}</div>
          <div class="my-team__headline">
            <span class="my-team__eyebrow">CURRENT SQUAD</span>
            <h2>{{ team.name }}</h2>
            <p>{{ team.note || '暂未填写队伍备注' }}</p>
          </div>
          <div class="my-team__stats">
            <div class="my-team__stat">
              <strong>{{ team.count }}</strong>
              <span>队员</span>
            </div>
            <div class="my-team__stat">
              <strong>{{ team.attendance }}</strong>
              <span>出勤</span>
            </div>
          </div>
        </div>

        <aside class="my-team__captain">
          <div class="my-team__captain-label">
            <AppIcon name="star" :size="13" /> 队长
          </div>
          <template v-if="team.captain">
            <AvatarBubble :name="team.captain.name" :avatar="team.captain.avatar" :size="54" />
            <strong class="my-team__captain-name">{{ team.captain.name }}</strong>
            <span class="my-team__captain-uid">UID {{ team.captain.account }}</span>
            <p class="my-team__captain-note">负责建队与深渊排班</p>
          </template>
          <p v-else class="my-team__empty">本队暂未设置队长</p>
        </aside>
      </section>

      <!-- 队员网格 -->
      <section class="my-team__roster">
        <header class="my-team__roster-head">
          <div>
            <h3>队员名单</h3>
            <p>共 {{ team.count }} 人 · 排名不分先后</p>
          </div>
          <div class="my-team__legend">
            <span><i class="is-me" />我</span>
            <span><i class="is-captain" />队长</span>
          </div>
        </header>

        <div class="my-team__grid">
          <article
            v-for="member in team.members"
            :key="member.id"
            class="my-team__member"
            :class="{ 'is-me': isMe(member.id) }"
          >
            <AvatarBubble :name="member.name" :avatar="member.avatar" :size="38" />
            <div class="my-team__member-info">
              <strong>{{ member.name }}</strong>
              <span>UID {{ member.account }}</span>
            </div>
            <span v-if="member.captain" class="my-team__tag is-captain">队长</span>
            <span v-else-if="isMe(member.id)" class="my-team__tag is-me">我</span>
            <span v-else class="my-team__challenge">{{ member.challengeCount }} 次</span>
          </article>
          <p v-if="!team.members.length" class="my-team__empty">暂无队员</p>
        </div>
      </section>
    </template>

    <section v-else class="my-team__panel">
      <div class="my-team__empty-state">
        <AppIcon name="team" :size="30" />
        <h3>还没有加入队伍</h3>
        <p>请联系家族管理安排队伍，加入后即可在这里查看队长与队友。</p>
      </div>
    </section>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;

.my-team {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: _tokens.$sp-4;

  &__overview {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 232px;
    gap: _tokens.$sp-4;
    flex-shrink: 0;
  }

  &__banner {
    @include _mixins.card;
    position: relative;
    display: flex;
    align-items: center;
    gap: _tokens.$sp-4;
    min-height: 132px;
    padding: _tokens.$sp-5 _tokens.$sp-6;
    overflow: hidden;
    border-color: rgba(_tokens.$brand-purple, .16);
    background: linear-gradient(120deg, rgba(_tokens.$brand-purple, .12), rgba(_tokens.$brand-purple, .02));
  }

  &__watermark {
    position: absolute;
    top: -22px;
    right: 148px;
    color: _tokens.$brand-purple;
    opacity: .06;
    pointer-events: none;
  }

  &__seal {
    @include _mixins.flex-center;
    width: 64px;
    height: 64px;
    flex-shrink: 0;
    border-radius: _tokens.$radius-lg;
    background: linear-gradient(135deg, _tokens.$brand-purple, #9277ff);
    box-shadow: 0 8px 20px rgba(_tokens.$brand-purple, .24);
    color: _tokens.$text-inverse;
    font-family: _tokens.$font-title;
    font-size: 26px;
  }

  &__headline {
    position: relative;
    flex: 1;
    min-width: 0;

    h2 {
      font-family: _tokens.$font-title;
      font-size: 22px;
      line-height: 1.3;
      @include _mixins.ellipsis;
    }

    p {
      margin-top: _tokens.$sp-1;
      color: _tokens.$text-secondary;
      font-size: 12px;
      @include _mixins.ellipsis;
    }
  }

  &__eyebrow {
    display: block;
    margin-bottom: _tokens.$sp-1;
    color: _tokens.$brand-purple;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: .12em;
  }

  &__stats {
    @include _mixins.flex-center;
    position: relative;
    gap: _tokens.$sp-5;
    flex-shrink: 0;
    padding-left: _tokens.$sp-5;
    border-left: 1px solid rgba(_tokens.$brand-purple, .16);
  }

  &__stat {
    display: grid;
    justify-items: center;
    gap: 2px;

    strong { color: _tokens.$brand-purple; font-size: 24px; line-height: 1.1; }
    span { color: _tokens.$text-muted; font-size: 11px; }
  }

  &__captain {
    @include _mixins.card;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: _tokens.$sp-2;
    padding: _tokens.$sp-4;
    text-align: center;
  }

  &__captain-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    align-self: flex-start;
    color: _tokens.$brand-yellow;
    font-size: 11px;
    font-weight: 600;
  }

  &__captain-name { font-size: 15px; }
  &__captain-uid { color: _tokens.$text-muted; font-size: 10px; }
  &__captain-note {
    margin-top: _tokens.$sp-1;
    padding-top: _tokens.$sp-2;
    border-top: 1px solid _tokens.$border-color;
    color: _tokens.$text-secondary;
    font-size: 11px;
  }

  &__roster {
    @include _mixins.card;
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    padding: _tokens.$sp-4 _tokens.$sp-5;
  }

  &__roster-head {
    @include _mixins.flex-between;
    flex-shrink: 0;
    margin-bottom: _tokens.$sp-3;

    h3 { font-size: 15px; }
    p { margin-top: 2px; color: _tokens.$text-muted; font-size: 11px; }
  }

  &__legend {
    display: flex;
    gap: _tokens.$sp-3;
    color: _tokens.$text-muted;
    font-size: 11px;

    span { display: inline-flex; align-items: center; gap: 5px; }
    i { width: 7px; height: 7px; border-radius: 50%; }
    i.is-me { background: _tokens.$color-success; }
    i.is-captain { background: _tokens.$brand-purple; }
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(214px, 1fr));
    align-content: start;
    gap: _tokens.$sp-3;
    min-height: 0;
    padding-right: 2px;
    overflow-y: auto;
    @include _mixins.scroll-thin;
  }

  &__member {
    display: flex;
    align-items: center;
    gap: _tokens.$sp-2;
    min-width: 0;
    padding: _tokens.$sp-2 _tokens.$sp-3;
    border: 1px solid _tokens.$border-color;
    border-radius: _tokens.$radius-md;
    background: _tokens.$card-white;
    transition: border-color .16s, background .16s;

    &:hover { border-color: rgba(_tokens.$brand-purple, .4); }
    &.is-me {
      border-color: rgba(_tokens.$brand-purple, .4);
      background: rgba(_tokens.$brand-purple, .05);
    }
  }

  &__member-info {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 1px;

    strong { font-size: 13px; @include _mixins.ellipsis; }
    span { color: _tokens.$text-muted; font-size: 10px; @include _mixins.ellipsis; }
  }

  &__tag {
    flex-shrink: 0;
    padding: 2px 7px;
    border-radius: _tokens.$radius-pill;
    font-size: 10px;
    line-height: 16px;

    &.is-captain { background: rgba(_tokens.$brand-purple, .1); color: _tokens.$brand-purple; }
    &.is-me { background: rgba(_tokens.$color-success, .12); color: _tokens.$color-success; }
  }

  &__challenge {
    flex-shrink: 0;
    color: _tokens.$text-muted;
    font-size: 10px;
  }

  &__panel { @include _mixins.card; padding: _tokens.$sp-6; }
  &__empty { color: _tokens.$text-muted; font-size: 12px; }

  &__empty-state {
    @include _mixins.flex-center;
    flex-direction: column;
    gap: _tokens.$sp-2;
    padding: _tokens.$sp-10 0;
    color: _tokens.$brand-purple;

    h3 { color: _tokens.$text-primary; font-size: 15px; }
    p { color: _tokens.$text-muted; font-size: 12px; }
  }

  &__loading {
    display: flex;
    flex-direction: column;
    flex: 1;
    gap: _tokens.$sp-4;
  }

  &__loading-banner {
    @include _mixins.card;
    height: 132px;
    background: linear-gradient(90deg, rgba(_tokens.$brand-purple, .06), rgba(_tokens.$brand-purple, .02), rgba(_tokens.$brand-purple, .06));
    background-size: 200% 100%;
    animation: my-team-shimmer 1.4s infinite linear;
  }

  &__loading-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(214px, 1fr));
    gap: _tokens.$sp-3;

    i {
      height: 62px;
      border-radius: _tokens.$radius-md;
      background: rgba(_tokens.$text-muted, .08);
    }
  }
}

@keyframes my-team-shimmer {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}

@media (max-width: 1000px) {
  .my-team {
    &__overview { grid-template-columns: 1fr; }
    &__captain { flex-direction: row; flex-wrap: wrap; justify-content: flex-start; text-align: left; }
    &__captain-label, &__captain-note { width: 100%; }
  }
}
</style>
