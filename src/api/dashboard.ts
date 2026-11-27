/** 聚合接口：三端总览 */
import { request } from './http'

export interface FamilyDashboard {
  memberCount: number
  qualified: number
  unregistered: number
  absent: number
  pendingRedeem: number
  draftAnnouncement: number
  reportWeek: string
  roleDistribution: Record<string, number>
  pointsTrend7d: { date: string; points: number }[]
  todos: { label: string; count: number; path: string }[]
}

export interface AdminDashboard {
  memberCount: number
  managerCount: number
  pending: number
  subscriptionStatus: string
}

export interface MeOverview {
  me: unknown
  totalMembers: number
  provinceCount: number
  cityCount: number
  fillRate: number
  countByProvince: { province: string; count: number }[]
  registrationRegion: string
}

export function getFamilyDashboard(): Promise<FamilyDashboard> {
  return request<FamilyDashboard>({ url: '/dashboard', method: 'GET' })
}

export function getAdminDashboard(): Promise<AdminDashboard> {
  return request<AdminDashboard>({ url: '/admin/dashboard', method: 'GET' })
}

export function getMeOverview(): Promise<MeOverview> {
  return request<MeOverview>({ url: '/me/overview', method: 'GET' })
}
