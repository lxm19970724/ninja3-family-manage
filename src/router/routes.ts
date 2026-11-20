/** 家族端 T03 路由：ConsoleLayout 统管 A/B 组 17 页 + T01 占位与兜底 */
import type { RouteRecordRaw } from 'vue-router'
import ConsoleLayout from '@/layouts/ConsoleLayout.vue'
import LockView from '@/components/LockView.vue'
import { homePathOf, useSession } from '@/stores/session'

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'Login', component: () => import('@/views/login/index.vue'), meta: { public: true } },
  {
    path: '/',
    component: ConsoleLayout,
    children: [
      { path: '', name: 'Root', redirect: () => homePathOf(useSession().role) },
      { path: 'dashboard', name: 'Dashboard', component: () => import('@/views/console/dashboard.vue'), meta: { pageId: 'dashboard', title: '数据总览' } },
      { path: 'members', name: 'Members', component: () => import('@/views/console/members.vue'), meta: { pageId: 'members', title: '成员管理' } },
      { path: 'changes', name: 'Changes', component: () => import('@/views/console/changes.vue'), meta: { pageId: 'changes', title: '成员变动' } },
      { path: 'abyss', name: 'Abyss', component: () => import('@/views/console/abyss.vue'), meta: { pageId: 'abyss', title: '深渊排班' } },
      { path: 'records', name: 'Records', component: () => import('@/views/console/records.vue'), meta: { pageId: 'records', title: '深渊战报' } },
      { path: 'points', name: 'Points', component: () => import('@/views/console/points.vue'), meta: { pageId: 'points', title: '积分管理' } },
      { path: 'rules', name: 'Rules', component: () => import('@/views/console/rules.vue'), meta: { pageId: 'rules', title: '积分规则' } },
      { path: 'rewards', name: 'Rewards', component: () => import('@/views/console/rewards.vue'), meta: { pageId: 'rewards', title: '兑换物品' } },
      { path: 'redemptions', name: 'Redemptions', component: () => import('@/views/console/redemptions.vue'), meta: { pageId: 'redemptions', title: '兑换审核' } },
      { path: 'content', name: 'Content', component: () => import('@/views/console/content.vue'), meta: { pageId: 'content', title: '公告与动态' } },
      { path: 'accounts', name: 'Accounts', component: () => import('@/views/console/accounts.vue'), meta: { pageId: 'accounts', title: '账号管理' } },
      { path: 'subscription', name: 'Subscription', component: () => import('@/views/console/subscription.vue'), meta: { pageId: 'subscription', title: '订阅与续费' } },
      { path: 'settings', name: 'Settings', component: () => import('@/views/console/settings.vue'), meta: { pageId: 'settings', title: '家族设置' } },
      { path: 'audit', name: 'Audit', component: () => import('@/views/console/audit.vue'), meta: { pageId: 'audit', title: '权限与审计' } },
      { path: 'admin-home', name: 'AdminHome', component: () => import('@/views/console/admin/home.vue'), meta: { pageId: 'admin-home', title: '管理员工作台' } },
      { path: 'admin-settings', name: 'AdminSettings', component: () => import('@/views/console/admin/settings.vue'), meta: { pageId: 'admin-settings', title: '管理员设置' } },
      { path: 'my-overview', name: 'MyOverview', component: () => import('@/views/member/overview.vue'), meta: { pageId: 'my-overview', title: '我的概览' } },
      { path: 'my-map', name: 'MyMap', component: () => import('@/views/member/map.vue'), meta: { pageId: 'my-map', title: '成员分布' } },
      { path: 'my-records', name: 'MyRecords', component: () => import('@/views/member/records.vue'), meta: { pageId: 'my-records', title: '我的战报' } },
      { path: 'my-points', name: 'MyPoints', component: () => import('@/views/member/points.vue'), meta: { pageId: 'my-points', title: '我的积分' } },
      { path: 'my-shop', name: 'MyShop', component: () => import('@/views/member/shop.vue'), meta: { pageId: 'my-shop', title: '兑换商城' } },
      { path: 'my-requests', name: 'MyRequests', component: () => import('@/views/member/requests.vue'), meta: { pageId: 'my-requests', title: '我的申请' } },
      { path: 'my-notices', name: 'MyNotices', component: () => import('@/views/member/notices.vue'), meta: { pageId: 'my-notices', title: '家族公告' } },
      { path: 'my-moments', name: 'MyMoments', component: () => import('@/views/member/moments.vue'), meta: { pageId: 'my-moments', title: '家族动态' } },
      { path: 'my-profile', name: 'MyProfile', component: () => import('@/views/member/profile.vue'), meta: { pageId: 'my-profile', title: '个人资料' } },
    ],
  },
  { path: '/lock/:pageId', name: 'Lock', component: LockView },
  { path: '/:pathMatch(.*)*', name: 'NotFound', component: LockView },
]

export default routes
