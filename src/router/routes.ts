/** 家族端 T03 路由：ConsoleLayout 统管 A/B 组 17 页 + T01 占位与兜底 */
import type { RouteRecordRaw } from 'vue-router'
import ConsoleLayout from '@/layout/index.vue'
import LockView from '@/components/LockView.vue'
import { homePathOf, useSession } from '@/stores/session'

const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'Login', component: () => import('@/views/login/index.vue'), meta: { public: true } },
  {
    path: '/',
    component: ConsoleLayout,
    children: [
      { path: '', name: 'Root', redirect: () => homePathOf(useSession().role) },
      { path: 'dashboard', name: 'Dashboard', component: () => import('@/views/dashboard/index.vue'), meta: { pageId: 'dashboard', title: '数据总览' } },
      { path: 'members', name: 'Members', component: () => import('@/views/members/index.vue'), meta: { pageId: 'members', title: '成员管理' } },
      { path: 'changes', name: 'Changes', component: () => import('@/views/changes/index.vue'), meta: { pageId: 'changes', title: '成员变动' } },
      { path: 'abyss', name: 'Abyss', component: () => import('@/views/abyss/index.vue'), meta: { pageId: 'abyss', title: '深渊排班' } },
      { path: 'records', name: 'Records', component: () => import('@/views/records/index.vue'), meta: { pageId: 'records', title: '深渊战报' } },
      { path: 'points', name: 'Points', component: () => import('@/views/points/index.vue'), meta: { pageId: 'points', title: '积分管理' } },
      { path: 'rules', name: 'Rules', component: () => import('@/views/rules/index.vue'), meta: { pageId: 'rules', title: '积分规则' } },
      { path: 'rewards', name: 'Rewards', component: () => import('@/views/rewards/index.vue'), meta: { pageId: 'rewards', title: '兑换物品' } },
      { path: 'redemptions', name: 'Redemptions', redirect: () => ({ path: '/approvals', query: { type: 'redemption' } }) },
      { path: 'approvals', name: 'Approvals', component: () => import('@/views/approvals/index.vue'), meta: { pageId: 'approvals', title: '审批管理' } },
      { path: 'content', name: 'Content', component: () => import('@/views/content/index.vue'), meta: { pageId: 'content', title: '公告与动态' } },
      { path: 'subscription', name: 'Subscription', component: () => import('@/views/subscription/index.vue'), meta: { pageId: 'subscription', title: '订阅与续费' } },
      { path: 'settings', name: 'Settings', component: () => import('@/views/settings/index.vue'), meta: { pageId: 'settings', title: '家族设置' } },
      { path: 'audit', name: 'Audit', component: () => import('@/views/audit/index.vue'), meta: { pageId: 'audit', title: '权限与审计' } },
      { path: 'leader-appoint', name: 'LeaderAppoint', component: () => import('@/views/leader-appoint/index.vue'), meta: { pageId: 'leader-appoint', title: '家族管理' } },
      { path: 'admin-home', name: 'AdminHome', component: () => import('@/views/admin-home/index.vue'), meta: { pageId: 'admin-home', title: '管理员工作台' } },
      { path: 'admin-settings', name: 'AdminSettings', component: () => import('@/views/admin-settings/index.vue'), meta: { pageId: 'admin-settings', title: '管理员设置' } },
      { path: 'my-overview', name: 'MyOverview', component: () => import('@/views/my-overview/index.vue'), meta: { pageId: 'my-overview', title: '数据总览' } },
      { path: 'my-records', name: 'MyRecords', component: () => import('@/views/my-records/index.vue'), meta: { pageId: 'my-records', title: '我的战报' } },
      { path: 'my-points', name: 'MyPoints', component: () => import('@/views/my-points/index.vue'), meta: { pageId: 'my-points', title: '我的积分' } },
      { path: 'my-shop', name: 'MyShop', component: () => import('@/views/my-shop/index.vue'), meta: { pageId: 'my-shop', title: '兑换商城' } },
      { path: 'my-requests', name: 'MyRequests', component: () => import('@/views/my-requests/index.vue'), meta: { pageId: 'my-requests', title: '我的申请' } },
      { path: 'my-notices', name: 'MyNotices', component: () => import('@/views/my-notices/index.vue'), meta: { pageId: 'my-notices', title: '家族公告' } },
      { path: 'my-moments', name: 'MyMoments', component: () => import('@/views/my-moments/index.vue'), meta: { pageId: 'my-moments', title: '家族动态' } },
      { path: 'my-profile', name: 'MyProfile', component: () => import('@/views/my-profile/index.vue'), meta: { pageId: 'my-profile', title: '个人中心' } },
      { path: 'my-team', name: 'MyTeam', component: () => import('@/views/my-team/index.vue'), meta: { pageId: 'my-team', title: '我的队伍' } },
    ],
  },
  { path: '/lock/:pageId', name: 'Lock', component: LockView },
  { path: '/:pathMatch(.*)*', name: 'NotFound', component: LockView },
]

export default routes
