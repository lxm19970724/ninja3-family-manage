<script setup lang="ts">
/** 家族管理控制台外壳：可折叠深色侧栏 + 顶栏 + 订阅横幅 + 通知抽屉。 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Input, Drawer } from 'ant-design-vue'
import AppIcon from '@/components/AppIcon.vue'
import BrandMark from '@/components/BrandMark.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import StatusTag from '@/components/StatusTag.vue'
import type { MenuItem } from '@/types'
import { getMenu, can, logout, ROLE_LABEL, useSession } from '@/stores/session'
import { useDemo } from '@/stores/demo'
import { toggleSidebar, useLayout } from '@/stores/layout'
import { approvalItems, refreshApprovals } from '@/stores/approvals'

const route = useRoute()
const router = useRouter()
const session = useSession()
const demo = useDemo()
const layout = useLayout()
const noticeOpen = ref(false)
const approvalOpen = ref(false)
const userMenuRef = ref<HTMLDetailsElement | null>(null)
onMounted(() => { void refreshApprovals() })

/** 公告红点：按登录账号隔离记录已读公告 ID，点开抽屉即标记已读；新公告会重新亮红点 */
const NOTICE_READ_KEY = 'ninja3-notice-read'
function readNoticeIds(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(NOTICE_READ_KEY) || '{}') as Record<string, string[]>
    const ids = parsed[session.account || 'guest']
    return Array.isArray(ids) ? ids.map(String) : []
  } catch { return [] }
}
function saveNoticeIds(ids: string[]): void {
  try {
    const parsed = JSON.parse(localStorage.getItem(NOTICE_READ_KEY) || '{}') as Record<string, string[]>
    parsed[session.account || 'guest'] = ids
    localStorage.setItem(NOTICE_READ_KEY, JSON.stringify(parsed))
  } catch { /* 隐私模式下忽略 */ }
}
const noticeReadIds = ref<string[]>(readNoticeIds())
watch(() => session.account, () => { noticeReadIds.value = readNoticeIds() })

/** 头像下拉：点菜单项或路由变化后立即收起，避免跳转后仍遮挡页面 */
function closeUserMenu(): void {
  if (userMenuRef.value) userMenuRef.value.open = false
}
watch(() => route.fullPath, closeUserMenu)

function openApproval(item: { path: string }): void {
  approvalOpen.value = false
  router.push(item.path)
}

const groups = computed(() => getMenu(session.role).map((group) => ({
  ...group,
  items: group.items.filter((item) => can(item.id, session)),
})))

const breadcrumb = computed(() => String(route.meta.title ?? '工作台'))
/** 单屏适配页：内容区不滚动，由页面自身用 flex 撑满视口（数据总览、我的积分、我的队伍、我的战报、我的申请） */
const isFitPage = computed(() => ['MyOverview', 'Dashboard', 'MyPoints', 'MyTeam', 'MyRecords', 'MyRequests', 'Records', 'Points', 'Members', 'Changes'].includes(String(route.name)))
const publishedNotices = computed(() => demo.announcements.filter((item) => item.status === 'published'))
/** 未读公告数：已发布且未记入已读集合的公告 */
const noticeCount = computed(() => publishedNotices.value.filter((item) => !noticeReadIds.value.includes(String(item.id))).length)

/** 打开公告抽屉：把当前全部已发布公告标记为已读，红点随即消失 */
function openNotices(): void {
  noticeOpen.value = true
  const ids = [...new Set([...noticeReadIds.value, ...publishedNotices.value.map((item) => String(item.id))])]
  noticeReadIds.value = ids
  saveNoticeIds(ids)
}
/** 品牌标识：优先登录信息下发的家族名称，兜底租户快照名 */
const familyBrand = computed(() => session.familyName || demo.tenant.name || '家族')
/** 顶栏昵称：登录返回的账号显示名，兜底身份名 */
const accountName = computed(() => session.name || (session.role === 'admin'
  ? session.familyName || ROLE_LABEL.admin
  : session.identity || ROLE_LABEL[session.role]))
/** 顶栏身份标签：管理角色统一显示职位（族长/副族长/长老），成员侧显示荣誉身份 */
const accountIdentity = computed(() => {
  if (session.role === 'admin' || session.role === 'leader' || session.role === 'vice' || session.role === 'elder') {
    return ROLE_LABEL[session.role]
  }
  return session.identity || ROLE_LABEL[session.role]
})

function isActive(item: MenuItem): boolean {
  return route.path === `/${item.id}`
}

function badgeOf(item: MenuItem): number {
  if (item.badge === 'approval') return approvalItems.value.length
  if (item.badge === 'pending') return demo.redemptions.filter((entry) => entry.status === 'pending').length
  if (item.badge === 'content') return demo.announcements.filter((entry) => entry.status === 'draft').length
  if (item.badge === 'myPending') {
    const mine = demo.members.find((member) => member.account === session.account)
    return demo.redemptions.filter((entry) => entry.memberId === mine?.id && entry.status === 'pending').length
  }
  return 0
}

function onSearch(): void {
  const keyword = layout.searchKeyword.trim()
  const target = can('members', session) ? 'Members' : 'MyOverview'
  router.push({ name: target, query: keyword ? { q: keyword } : {} })
}

function onLogout(): void {
  logout()
  router.push('/login')
}
</script>

<template>
  <div class="layout" :class="{ 'layout--collapsed': layout.collapsed, 'layout--fit': isFitPage, 'layout--fit-points': ['MyPoints', 'MyRecords', 'MyRequests', 'Records', 'Points', 'Members', 'Changes'].includes(String(route.name)) }">
    <aside class="layout__sidebar">
      <div class="brand" :class="{ 'brand--collapsed': layout.collapsed }">
        <span class="brand__mark"><BrandMark :size="30" glow /></span>
        <span v-if="!layout.collapsed" class="brand__text">
          <strong :title="familyBrand">{{ familyBrand }}</strong>
          <small>忍者必须死3 · 家族管理</small>
        </span>
      </div>

      <nav class="layout__nav" aria-label="主导航">
        <section v-for="group in groups" :key="group.label" class="nav-group">
          <router-link
            v-for="item in group.items"
            :key="item.id"
            :to="`/${item.id}`"
            class="nav-group__item"
            :class="{ 'is-active': isActive(item), 'is-collapsed': layout.collapsed }"
            :title="layout.collapsed ? item.name : undefined"
          >
            <AppIcon :name="item.icon" :size="18" class="nav-group__icon" />
            <span v-if="!layout.collapsed" class="nav-group__name">{{ item.name }}</span>
            <span v-if="!layout.collapsed && badgeOf(item)" class="nav-group__badge">{{ badgeOf(item) }}</span>
          </router-link>
        </section>
      </nav>
    </aside>

    <div class="layout__main">
      <div v-if="demo.tenant.status === 'expiring'" class="notice-banner">订阅即将到期（{{ demo.tenant.expireAt }}），请及时续费以保持全部功能可用。</div>
      <header class="topbar">
        <div class="topbar__crumb">
          <button type="button" class="topbar__collapse" :aria-label="layout.collapsed ? '展开侧栏' : '收起侧栏'"
            @click="toggleSidebar">
            <AppIcon name="menu" :size="18" />
          </button>
          <span class="topbar__platform"><BrandMark :size="16" />{{ familyBrand }}</span>
          <span class="topbar__sep">/</span>
          <strong>{{ breadcrumb }}</strong>
        </div>
        <div class="topbar__tools">
          <Input.Search v-model:value="layout.searchKeyword" placeholder="搜索成员…" allow-clear class="topbar__search"
            @search="onSearch" />
          <!-- 审批消息仅对有审批管理权限的角色可见；家族成员不展示该入口 -->
          <button v-if="can('approvals', session)" type="button" class="topbar__icon-btn" title="审批消息" aria-label="审批消息" @click="approvalOpen = true">
            <AppIcon name="bell" :size="18" />
            <span v-if="approvalItems.length" class="topbar__bell-badge">{{ approvalItems.length > 99 ? '99+' : approvalItems.length }}</span>
          </button>
          <button type="button" class="topbar__icon-btn" title="最新公告" aria-label="公告" @click="openNotices">
            <AppIcon name="notice" :size="18" />
            <i v-if="noticeCount" class="topbar__bell-dot" />
          </button>
          <details ref="userMenuRef" class="user-menu">
            <summary class="user-menu__trigger">
              <AvatarBubble :name="accountName" :avatar="session.avatar" :size="30" />
              <span class="user-menu__meta">
                <strong>{{ accountName }}</strong>
                <StatusTag :value="accountIdentity" :label="accountIdentity" tone="purple" />
              </span>
              <AppIcon name="chevron" :size="14" class="user-menu__chevron" />
            </summary>
            <div class="user-menu__panel">
              <p>{{ session.account || '演示身份' }}</p>
              <button type="button" @click="closeUserMenu(); router.push('/my-profile')"><AppIcon name="profile" :size="15" />个人中心</button>
              <button type="button" class="user-menu__danger" @click="closeUserMenu(); onLogout()"><AppIcon name="logout" :size="15" />退出登录</button>
            </div>
          </details>
        </div>
      </header>

      <div class="layout__scroll">
        <main class="layout__content"><router-view /></main>
      </div>
    </div>

    <Drawer v-model:open="approvalOpen" title="审批消息" :width="420">
      <p class="approval-summary">共 {{ approvalItems.length }} 条待处理事项，点击条目可定位到对应审批。</p>
      <ul class="approval-list">
        <li v-for="item in approvalItems" :key="`${item.kind}-${item.id}`">
          <button type="button" class="approval-list__item" @click="openApproval(item)">
            <span class="approval-list__kind" :class="`is-${item.kind}`">{{ item.kindLabel }}</span>
            <span class="approval-list__body">
              <strong>{{ item.title }}</strong>
              <span>{{ item.applicant }} · {{ item.detail }}</span>
              <small>{{ item.time }}</small>
            </span>
            <AppIcon name="chevron" :size="14" class="approval-list__arrow" />
          </button>
        </li>
      </ul>
      <p v-if="!approvalItems.length" class="approval-empty">暂无待处理审批。</p>
    </Drawer>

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
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;

.layout {
  --sidebar-width: #{_tokens.$sidebar-width};
  display: flex;
  height: 100vh;
  overflow: hidden;
  background: _tokens.$bg-page;

  &--collapsed {
    --sidebar-width: 72px;
  }

  &__sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 12;
    display: flex;
    flex-direction: column;
    width: var(--sidebar-width);
    overflow: hidden;
    background: _tokens.$nav-dark;
    color: #{_tokens.$text-inverse};
    transition: width .18s;
  }

  &__main {
    display: flex;
    flex-direction: column;
    flex: 1;
    margin-left: var(--sidebar-width);
    min-width: 0;
    height: 100vh;
    overflow: hidden;
    transition: margin-left .18s;
  }

  /** 唯一滚动容器：只滚动内容，header 与订阅横幅固定在视口顶部 */
  &__scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    /** 内容区水墨背景：忍者必须死3风格，fixed 固定不随滚动；白纱保证白卡片与文字可读。关闭时删除下面 5 行即可 */
    background-color: _tokens.$bg-page;
    background-image: linear-gradient(rgba(255, 255, 255, .62), rgba(255, 255, 255, .62)), url('/ninja-ink-bg.webp');
    background-repeat: no-repeat;
    background-position: center bottom;
    background-size: cover;
    background-attachment: fixed;
  }

  &__content {
    padding: #{_tokens.$sp-6} #{_tokens.$sp-8} #{_tokens.$sp-10};
    max-width: #{_tokens.$content-max};
    margin: 0 auto;
  }

  /** 单屏页：内容区占满且不可滚动，页面组件用 flex 自行分配高度 */
  &--fit {
    .layout__scroll {
      overflow: hidden;
    }

    .layout__content {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
      padding-bottom: #{_tokens.$sp-6};
    }

    // 窄屏回退为可滚动，避免堆叠布局被截断
    @media (max-width: 1200px) {
      .layout__scroll { overflow-y: auto; }
      .layout__content { height: auto; }
    }
  }

  /** 我的积分 / 我的战报：进一步压缩上下留白，让表格与分页稳定落在首屏 */
  &--fit-points {
    .layout__content { padding-top: #{_tokens.$sp-4}; padding-bottom: #{_tokens.$sp-4}; }
  }

  &__nav {
    flex: 1;
    overflow-y: auto;
    padding: #{_tokens.$sp-4} #{_tokens.$sp-3};
  }
}

.brand {
  @include _mixins.flex-between;
  gap: #{_tokens.$sp-3};
  height: #{_tokens.$topbar-height};
  padding: 0 #{_tokens.$sp-5};
  border-bottom: 1px solid rgba(_tokens.$text-inverse, .08);
  flex-shrink: 0;
  overflow: hidden;
  justify-content: flex-start;

  &--collapsed {
    justify-content: center;
    padding: 0;
  }

  &__mark {
    @include _mixins.flex-center;
    width: 38px;
    height: 38px;
    flex-shrink: 0;
    color: _tokens.$brand-purple;
  }

  &__text {
    display: flex;
    flex-direction: column;
    white-space: nowrap;
    min-width: 0;
    overflow: hidden;

    strong {
      font-family: _tokens.$font-title;
      font-size: 15px;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    small {
      color: rgba(_tokens.$text-inverse, .5);
      font-size: 10px;
    }
  }
}

.nav-group {
  margin-bottom: #{_tokens.$sp-5};

  &__label {
    padding: 0 #{_tokens.$sp-3} #{_tokens.$sp-2};
    color: rgba(_tokens.$text-inverse, .38);
    font-size: 10px;
    letter-spacing: .1em;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: #{_tokens.$sp-2};
    padding: 9px #{_tokens.$sp-3};
    border-radius: #{_tokens.$radius-md};
    color: rgba(_tokens.$text-inverse, .72);
    font-size: 13px;
    white-space: nowrap;
    transition: background .16s;

    &:hover {
      background: rgba(_tokens.$text-inverse, .06);
    }

    &.is-active {
      background: _tokens.$brand-purple;
      color: #{_tokens.$text-inverse};
      font-weight: 600;
    }

    &.is-collapsed {
      justify-content: center;
      padding-left: 0;
      padding-right: 0;
    }
  }

  &__icon {
    display: inline-flex;
    flex-shrink: 0;
    opacity: .85;
  }

  &__name {
    flex: 1;
  }

  &__badge {
    min-width: 18px;
    padding: 0 5px;
    border-radius: #{_tokens.$radius-pill};
    background: _tokens.$brand-coral;
    color: #{_tokens.$text-inverse};
    font-size: 10px;
    text-align: center;
  }
}

.notice-banner {
  padding: #{_tokens.$sp-2} #{_tokens.$sp-8};
  background: rgba(_tokens.$brand-coral, .12);
  color: _tokens.$brand-coral;
  font-size: 12px;
  flex-shrink: 0;
}

.topbar {
  @include _mixins.flex-between;
  flex-shrink: 0;
  height: #{_tokens.$topbar-height};
  padding: 0 #{_tokens.$sp-8};
  background: _tokens.$card-white;
  border-bottom: 1px solid _tokens.$border-color;

  &__crumb {
    display: flex;
    align-items: center;
    color: _tokens.$text-muted;
    font-size: 13px;

    strong {
      color: _tokens.$text-primary;
      font-weight: 600;
    }
  }

  &__collapse {
    margin-right: #{_tokens.$sp-3};
    padding: 2px 8px;
    border-radius: _tokens.$radius-sm;
    color: _tokens.$text-secondary;

    &:hover {
      background: _tokens.$bg-page;
    }
  }

  &__platform {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: _tokens.$text-secondary;
    white-space: nowrap;
  }

  &__sep {
    margin: 0 #{_tokens.$sp-2};
  }

  &__tools {
    display: flex;
    align-items: center;
    gap: #{_tokens.$sp-4};
  }

  &__search {
    width: 200px;
  }

  &__icon-btn {
    @include _mixins.flex-center;
    position: relative;
    width: 30px;
    height: 30px;
    border-radius: _tokens.$radius-md;
    color: _tokens.$text-secondary;
    transition: background .16s, color .16s;

    &:hover {
      background: _tokens.$bg-page;
      color: _tokens.$brand-purple;
    }
  }

  &__bell-dot {
    position: absolute;
    top: 4px;
    right: 5px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: _tokens.$brand-coral;
  }

  &__bell-badge {
    position: absolute;
    top: -3px;
    right: -7px;
    min-width: 16px;
    padding: 0 4px;
    border-radius: _tokens.$radius-pill;
    background: _tokens.$brand-coral;
    color: #{_tokens.$text-inverse};
    font-size: 10px;
    line-height: 16px;
    text-align: center;
  }
}

.user-menu {
  position: relative;

  &__trigger {
    display: flex;
    align-items: center;
    gap: #{_tokens.$sp-2};
    padding: 3px 6px 3px 3px;
    border-radius: _tokens.$radius-pill;
    cursor: pointer;
    list-style: none;
    font-size: 13px;
    transition: background .16s;

    &:hover {
      background: _tokens.$bg-page;
    }

    &::-webkit-details-marker {
      display: none;
    }
  }

  &__meta {
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;

    strong {
      color: _tokens.$text-primary;
      font-size: 12px;
      font-weight: 600;
    }

    .status-tag {
      padding: 0 8px;
      font-size: 10px;
      line-height: 17px;
      background: rgba(_tokens.$brand-purple, .12);
      color: _tokens.$brand-purple;
    }
  }

  &__chevron {
    color: _tokens.$text-muted;
  }

  &__panel {
    position: absolute;
    right: 0;
    top: 38px;
    z-index: 20;
    min-width: 210px;
    padding: #{_tokens.$sp-2};
    border-radius: _tokens.$radius-md;
    background: _tokens.$card-white;
    box-shadow: _tokens.$shadow-modal;

    p {
      padding: #{_tokens.$sp-2};
      color: _tokens.$text-muted;
      font-size: 11px;
      border-bottom: 1px solid _tokens.$border-color;
    }

    button {
      display: flex;
      align-items: center;
      gap: #{_tokens.$sp-2};
      width: 100%;
      padding: #{_tokens.$sp-2};
      text-align: left;
      font-size: 12px;
      border-radius: _tokens.$radius-sm;

      &:hover {
        background: _tokens.$bg-page;
      }
    }
  }

  &__danger {
    color: _tokens.$color-danger;
  }
}

.approval-summary { margin: 0 0 _tokens.$sp-3; color: _tokens.$text-muted; font-size: 12px; }
.approval-list {
  display: grid;
  gap: _tokens.$sp-2;
  &__item {
    display: flex;
    align-items: flex-start;
    gap: _tokens.$sp-3;
    width: 100%;
    padding: _tokens.$sp-3;
    border: 1px solid _tokens.$border-color;
    border-radius: _tokens.$radius-md;
    text-align: left;
    transition: border-color .16s, background .16s;

    &:hover { border-color: _tokens.$brand-purple; background: rgba(_tokens.$brand-purple, .04); }
  }
  &__kind {
    flex-shrink: 0;
    padding: 2px 7px;
    border-radius: _tokens.$radius-pill;
    font-size: 10px;
    line-height: 16px;
    background: rgba(_tokens.$brand-yellow, .24);
    color: darken(_tokens.$brand-yellow, 28%);
    &.is-redemption { background: rgba(_tokens.$brand-coral, .12); color: _tokens.$brand-coral; }
    &.is-deduct { background: rgba(_tokens.$color-danger, .1); color: _tokens.$color-danger; }
    &.is-adjust { background: rgba(_tokens.$brand-yellow, .18); color: darken(_tokens.$brand-yellow, 30%); }
  }
  &__body { display: grid; gap: 3px; min-width: 0; flex: 1; strong { font-size: 13px; color: _tokens.$text-primary; } span { font-size: 11px; color: _tokens.$text-secondary; } small { font-size: 10px; color: _tokens.$text-muted; } }
  &__arrow { color: _tokens.$text-muted; margin-top: 4px; }
}
.approval-empty { padding: _tokens.$sp-6; text-align: center; color: _tokens.$text-muted; font-size: 12px; }

.notice-list {
  li {
    padding: #{_tokens.$sp-3} 0;
    border-bottom: 1px solid _tokens.$border-color;
    strong { font-size: 13px; }
    p { margin: #{_tokens.$sp-2} 0; color: _tokens.$text-secondary; font-size: 12px; line-height: 1.6; }
    small { color: _tokens.$text-muted; font-size: 10px; }
  }
}

@media (max-width: 900px) {
  .layout--collapsed {
    --sidebar-width: 60px;
  }

  .topbar__search {
    width: 140px;
  }

  .topbar__platform {
    display: none;
  }
}
</style>
