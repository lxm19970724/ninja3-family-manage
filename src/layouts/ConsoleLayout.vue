<script setup lang="ts">
/** 家族端统一外壳：深色侧栏 + 顶栏 + 订阅横幅 + 用户端预览 + 通知抽屉 */
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Input, Drawer, message } from 'ant-design-vue'
import type { MenuItem } from '@/types'
import { getMenu, can, logout, ROLE_LABEL, useSession } from '@/stores/session'
import { useDemo } from '@/stores/demo'

const route = useRoute()
const router = useRouter()
const session = useSession()
const demo = useDemo()
const searchText = ref('')
const noticeOpen = ref(false)

const groups = computed(() => getMenu(session.role).map((group) => ({
  ...group,
  items: group.items.filter((item) => can(item.id, session)),
})))

const breadcrumb = computed(() => String(route.meta.title ?? '工作台'))
const noticeCount = computed(() => demo.announcements.filter((item) => item.status === 'published').length)

function isActive(item: MenuItem): boolean {
  return route.path === `/${item.id}`
}

function badgeOf(item: MenuItem): number {
  if (item.badge === 'pending') return demo.redemptions.filter((entry) => entry.status === 'pending').length
  if (item.badge === 'content') return demo.announcements.filter((entry) => entry.status === 'draft').length
  if (item.badge === 'myPending') {
    const mine = demo.members.find((member) => member.account === session.account)
    return demo.redemptions.filter((entry) => entry.memberId === mine?.id && entry.status === 'pending').length
  }
  return 0
}

function onSearch(): void {
  const keyword = searchText.value.trim()
  const target = can('members', session) ? 'Members' : 'MyOverview'
  router.push({ name: target, query: keyword ? { q: keyword } : {} })
}

function openPreview(): void {
  message.info('用户端 H5 为独立项目 dream-family-miniapp，T04 批次接入完整预览')
}

function onLogout(): void {
  logout()
  router.push('/login')
}
</script>

<template>
  <div class="console">
    <aside class="console__sidebar">
      <div class="brand">
        <span class="brand__mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="28" height="28">
            <circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2" />
            <path d="m16 8 2.4 5.4L24 16l-5.6 2.6L16 24l-2.4-5.4L8 16l5.6-2.6Z" fill="currentColor" />
          </svg>
        </span>
        <span class="brand__text"><strong>星渊·家族管理</strong><small>{{ demo.tenant.short }} 工作台</small></span>
      </div>

      <nav class="console__nav" aria-label="主导航">
        <section v-for="group in groups" :key="group.label" class="nav-group">
          <p class="nav-group__label">{{ group.label }}</p>
          <router-link
            v-for="item in group.items"
            :key="item.id"
            :to="`/${item.id}`"
            class="nav-group__item"
            :class="{ 'is-active': isActive(item) }"
          >
            <span class="nav-group__glyph" aria-hidden="true">◆</span>
            <span class="nav-group__name">{{ item.name }}</span>
            <span v-if="badgeOf(item)" class="nav-group__badge">{{ badgeOf(item) }}</span>
          </router-link>
        </section>
      </nav>

      <div class="tenant-card">
        <p class="tenant-card__label">当前租户</p>
        <p class="tenant-card__name">{{ demo.tenant.name }}</p>
        <p class="tenant-card__meta">{{ demo.tenant.plan }} · {{ demo.tenant.seats }} 席位</p>
      </div>
      <div class="identity">
        <p class="identity__name">{{ ROLE_LABEL[session.role] }}</p>
        <p class="identity__account">{{ session.account || '演示身份' }}</p>
        <button type="button" class="identity__preview" @click="openPreview">用户端预览 ↗</button>
      </div>
    </aside>

    <div class="console__main">
      <div v-if="demo.tenant.status === 'expiring'" class="notice-banner">订阅即将到期（{{ demo.tenant.expireAt }}），请及时续费以保持全部功能可用。</div>
      <header class="topbar">
        <div class="topbar__crumb"><span>家族管理</span><span class="topbar__sep">/</span><strong>{{ breadcrumb }}</strong></div>
        <div class="topbar__tools">
          <Input.Search v-model:value="searchText" placeholder="搜索成员…" allow-clear class="topbar__search" @search="onSearch" />
          <button type="button" class="topbar__bell" aria-label="通知" @click="noticeOpen = true">🔔<i v-if="noticeCount" /></button>
          <details class="user-menu">
            <summary class="user-menu__trigger">
              <span class="user-menu__avatar">{{ ROLE_LABEL[session.role].slice(0, 1) }}</span>
              <span>{{ ROLE_LABEL[session.role] }}</span>
              <span aria-hidden="true">▾</span>
            </summary>
            <div class="user-menu__panel">
              <p>{{ session.account || '演示身份' }}</p>
              <button type="button" @click="router.push('/my-profile')">个人资料</button>
              <button type="button" class="user-menu__danger" @click="onLogout">退出登录</button>
            </div>
          </details>
        </div>
      </header>

      <main class="console__content"><router-view /></main>
    </div>

    <Drawer v-model:open="noticeOpen" title="最新公告" :width="360">
      <ul class="notice-list">
        <li v-for="item in demo.announcements.filter((entry) => entry.status === 'published').slice(0, 8)" :key="item.id">
          <strong>{{ item.title }}</strong>
          <p>{{ item.content }}</p>
          <small>{{ item.publishedAt }} · {{ item.publisher }}</small>
        </li>
      </ul>
    </Drawer>
  </div>
</template>

<style scoped lang="scss">
.console { display: flex; min-height: 100vh; background: $bg-page; &__sidebar { position: fixed; inset: 0 auto 0 0; z-index: 12; display: flex; flex-direction: column; width: $sidebar-width; background: $nav-dark; color: $text-inverse; } &__main { flex: 1; margin-left: $sidebar-width; min-width: 0; } &__content { padding: $sp-6 $sp-8 $sp-10; max-width: $content-max; margin: 0 auto; } }
.brand { @include flex-between; gap: $sp-2; height: $topbar-height; padding: 0 $sp-5; border-bottom: 1px solid rgba($text-inverse, .08); &__mark { color: $brand-purple; display: flex; } &__text { display: flex; flex-direction: column; strong { font-family: $font-title; font-size: 15px; } small { color: rgba($text-inverse, .5); font-size: 10px; } } }
.console__nav { flex: 1; overflow-y: auto; padding: $sp-4 $sp-3; }
.nav-group { margin-bottom: $sp-5; &__label { padding: 0 $sp-3 $sp-2; color: rgba($text-inverse, .38); font-size: 10px; letter-spacing: .1em; } &__item { @include flex-between; gap: $sp-2; padding: 9px $sp-3; border-radius: $radius-md; color: rgba($text-inverse, .72); font-size: 13px; &:hover { background: rgba($text-inverse, .06); } &.is-active { background: $brand-purple; color: $text-inverse; font-weight: 600; } } &__glyph { font-size: 9px; opacity: .6; } &__name { flex: 1; } &__badge { min-width: 18px; padding: 0 5px; border-radius: $radius-pill; background: $brand-coral; font-size: 10px; text-align: center; } }
.tenant-card { margin: $sp-2 $sp-3 0; padding: $sp-3 $sp-4; border: 1px solid rgba($brand-yellow, .25); border-radius: $radius-md; background: rgba($brand-yellow, .08); &__label { color: rgba($text-inverse, .45); font-size: 10px; } &__name { margin-top: 2px; font-size: 12px; } &__meta { margin-top: 2px; color: $brand-yellow; font-size: 10px; } }
.identity { margin: $sp-3; padding: $sp-4; border-radius: $radius-md; background: $surface-dark; &__name { font-size: 13px; font-weight: 600; } &__account { margin: 2px 0 $sp-3; color: rgba($text-inverse, .5); font-size: 10px; } &__preview { color: $brand-purple; font-size: 11px; } }
.notice-banner { padding: $sp-2 $sp-8; background: rgba($brand-coral, .12); color: $brand-coral; font-size: 12px; }
.topbar { @include flex-between; height: $topbar-height; padding: 0 $sp-8; background: $card-white; border-bottom: 1px solid $border-color; &__crumb { color: $text-muted; font-size: 13px; strong { color: $text-primary; font-weight: 600; } } &__sep { margin: 0 $sp-2; } &__tools { display: flex; align-items: center; gap: $sp-4; } &__search { width: 200px; } &__bell { position: relative; font-size: 16px; i { position: absolute; top: -2px; right: -2px; width: 7px; height: 7px; border-radius: 50%; background: $brand-coral; } } }
.user-menu { position: relative; &__trigger { @include flex-between; gap: $sp-2; cursor: pointer; list-style: none; font-size: 13px; &::-webkit-details-marker { display: none; } } &__avatar { @include flex-center; width: 28px; height: 28px; border-radius: 50%; background: $brand-purple; color: $text-inverse; font-size: 11px; } &__panel { position: absolute; right: 0; top: 38px; z-index: 20; width: 170px; padding: $sp-2; border-radius: $radius-md; background: $card-white; box-shadow: $shadow-modal; p { padding: $sp-2; color: $text-muted; font-size: 11px; border-bottom: 1px solid $border-color; } button { display: block; width: 100%; padding: $sp-2; text-align: left; font-size: 12px; border-radius: $radius-sm; &:hover { background: $bg-page; } } } &__danger { color: $color-danger; } }
.notice-list { li { padding: $sp-3 0; border-bottom: 1px solid $border-color; strong { font-size: 13px; } p { margin: $sp-2 0; color: $text-secondary; font-size: 12px; line-height: 1.6; } small { color: $text-muted; font-size: 10px; } } }
@media (max-width: 900px) { .console__sidebar { width: 72px; } .console__main { margin-left: 72px; } .brand__text, .nav-group__label, .nav-group__name, .tenant-card, .identity { display: none; } }
</style>
