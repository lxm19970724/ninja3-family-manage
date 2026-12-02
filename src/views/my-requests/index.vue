<script setup lang="ts">
/** 成员空间 · 我的申请：概览条 + 主从列表/详情，单屏展示兑换申请进度时间线 */
import { computed, onMounted, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import AppIcon from '@/components/AppIcon.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { getMyProfile } from '@/api/members'
import { getMyRedemptions } from '@/api/redemptions'
import { adaptMember, adaptRedemption } from '@/api/adapters'
import type { Member, Redemption } from '@/types'

const demo = useDemo()
const session = useSession()
const activeStatus = ref<string>('全部')
const selectedId = ref<string>('')

/** 成员端不加载 members / redemptions 列表，本人档案与兑换单都走 /me 系列接口 */
const myProfile = ref<Member | null>(null)
const orders = ref<Redemption[]>([])
async function loadMyRequests(): Promise<void> {
  const [profile, page] = await Promise.all([
    getMyProfile().then((raw) => adaptMember(raw as unknown as Record<string, unknown>)).catch(() => null),
    getMyRedemptions()
      .then((result) => (result.list ?? []).map((raw) => adaptRedemption(raw as unknown as Record<string, unknown>)))
      .catch(() => []),
  ])
  myProfile.value = profile
  orders.value = page
}
onMounted(() => { void loadMyRequests() })

const me = computed(() => myProfile.value
  ?? demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const myRequests = computed(() => {
  const source = orders.value.length
    ? orders.value
    : demo.redemptions.filter((item) => item.memberId === me.value?.id)
  return [...source].sort((a, b) => b.applied.localeCompare(a.applied))
})
const visible = computed(() => myRequests.value.filter((item) => (
  activeStatus.value === '全部' || item.status === activeStatus.value
)))
const selected = computed<Redemption | null>(() => visible.value.find((item) => item.id === selectedId.value)
  ?? visible.value[0]
  ?? null)

const STATUS_LABEL: Record<string, string> = { pending: '待审核', approved: '已通过', fulfilled: '已发放', rejected: '已驳回' }
const STATUS_TONE: Record<string, 'coral' | 'purple' | 'green' | 'gray'> = {
  pending: 'coral', approved: 'purple', fulfilled: 'green', rejected: 'gray',
}
const tabs = ['全部', 'pending', 'approved', 'fulfilled', 'rejected']
const counts = computed<Record<string, number>>(() => ({
  pending: myRequests.value.filter((item) => item.status === 'pending').length,
  approved: myRequests.value.filter((item) => item.status === 'approved').length,
  fulfilled: myRequests.value.filter((item) => item.status === 'fulfilled').length,
  rejected: myRequests.value.filter((item) => item.status === 'rejected').length,
}))

function selectStatus(tab: string): void {
  activeStatus.value = tab
  selectedId.value = ''
}
</script>

<template>
  <main class="my-requests">
    <PageHeader compact title="我的申请" :subtitle="`${me?.nameDisplay ?? '家族成员'} · 兑换申请进度与历史`" eyebrow="MY REQUESTS" />

    <!-- 概览条：合计 + 四个状态入口，点击即筛选 -->
    <section class="my-requests__summary">
      <div class="my-requests__total">
        <span class="my-requests__eyebrow">REQUEST OVERVIEW</span>
        <div class="my-requests__total-row">
          <strong>{{ myRequests.length }}</strong>
          <span>累计申请</span>
        </div>
      </div>
      <div class="my-requests__summary-stats">
        <button v-for="tab in tabs.slice(1)" :key="tab" type="button"
          :class="{ 'is-active': activeStatus === tab }" @click="selectStatus(tab)">
          <i :class="`is-${tab}`" />
          <span>{{ STATUS_LABEL[tab] }}</span>
          <strong>{{ counts[tab] }}</strong>
        </button>
      </div>
      <button type="button" class="my-requests__all" :class="{ 'is-active': activeStatus === '全部' }"
        @click="selectStatus('全部')">全部申请</button>
    </section>

    <div class="my-requests__workspace">
      <!-- 左：申请列表 -->
      <section class="my-requests__list-panel">
        <header class="my-requests__panel-head">
          <h3>申请列表</h3>
          <span>{{ visible.length }} 条</span>
        </header>
        <div v-if="visible.length" class="my-requests__list">
          <button v-for="order in visible" :key="order.id" type="button" class="request-card"
            :class="{ 'is-selected': selected?.id === order.id }" @click="selectedId = order.id">
            <span class="request-card__accent" :class="`is-${order.status}`" />
            <span class="request-card__body">
              <span class="request-card__top">
                <strong>{{ order.itemName }}</strong>
                <StatusTag :value="order.status" :label="STATUS_LABEL[order.status]" :tone="STATUS_TONE[order.status]" />
              </span>
              <span class="request-card__meta">
                <b>{{ order.cost }}</b> 积分<i />{{ order.applied }}
              </span>
              <span class="request-card__id">{{ order.id }}</span>
            </span>
          </button>
        </div>
        <div v-else class="my-requests__list-empty">当前筛选下暂无兑换申请</div>
      </section>

      <!-- 右：申请详情 + 处理进度 -->
      <section class="my-requests__detail">
        <template v-if="selected">
          <header class="my-requests__detail-head">
            <div class="my-requests__detail-icon"><AppIcon name="gift" :size="24" /></div>
            <div class="my-requests__detail-title">
              <span class="my-requests__eyebrow">REDEMPTION REQUEST</span>
              <h2>{{ selected.itemName }}</h2>
              <p>申请编号 {{ selected.id }}</p>
            </div>
            <StatusTag :value="selected.status" :label="STATUS_LABEL[selected.status]"
              :tone="STATUS_TONE[selected.status]" />
          </header>

          <div class="my-requests__facts">
            <div class="my-requests__fact is-primary">
              <span>消耗积分</span>
              <strong>{{ selected.cost }}</strong>
            </div>
            <div class="my-requests__fact">
              <span>申请时间</span>
              <strong>{{ selected.applied }}</strong>
            </div>
            <div class="my-requests__fact">
              <span>审核人</span>
              <strong>{{ selected.reviewer || '待分配' }}</strong>
            </div>
            <div v-if="selected.contact" class="my-requests__fact">
              <span>联系方式</span>
              <strong>{{ selected.contact }}</strong>
            </div>
          </div>

          <p v-if="selected.note" class="my-requests__note">备注：{{ selected.note }}</p>

          <div class="my-requests__progress">
            <header class="my-requests__panel-head">
              <h3>处理进度</h3>
              <span>{{ selected.timeline.length }} 个节点</span>
            </header>
            <ol class="timeline">
              <li v-for="(step, index) in selected.timeline" :key="`${step.t}-${index}`"
                :class="{ 'is-latest': index === selected.timeline.length - 1 }">
                <span class="timeline__dot" />
                <div class="timeline__body">
                  <strong>{{ step.text }}</strong>
                  <span>{{ step.t }} · {{ step.who }}</span>
                </div>
              </li>
            </ol>
          </div>
        </template>

        <div v-else class="my-requests__empty">
          <AppIcon name="scroll" :size="38" />
          <h3>暂无兑换申请</h3>
          <p>去兑换商城挑选心仪奖励，提交后即可在这里查看审核与发放进度。</p>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;

.my-requests {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: _tokens.$sp-3;

  &__summary {
    @include _mixins.card;
    display: flex;
    align-items: center;
    gap: _tokens.$sp-5;
    flex-shrink: 0;
    min-height: 86px;
    padding: _tokens.$sp-3 _tokens.$sp-5;
    border-color: rgba(_tokens.$brand-purple, .14);
    background: linear-gradient(120deg, rgba(_tokens.$brand-purple, .1), rgba(_tokens.$brand-purple, .02) 55%, _tokens.$card-white);
  }

  &__eyebrow {
    display: block;
    color: _tokens.$brand-purple;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: .12em;
  }

  &__total { flex-shrink: 0; min-width: 110px; }
  &__total-row {
    display: flex;
    align-items: baseline;
    gap: _tokens.$sp-2;
    margin-top: 4px;

    strong { font-family: _tokens.$font-number; font-size: 30px; line-height: 1; color: _tokens.$brand-purple; }
    span { color: _tokens.$text-secondary; font-size: 11px; }
  }

  &__summary-stats {
    display: flex;
    align-items: center;
    gap: _tokens.$sp-2;
    flex: 1;

    button {
      @include _mixins.flex-center;
      flex: 1;
      gap: _tokens.$sp-2;
      min-width: 0;
      padding: _tokens.$sp-2 _tokens.$sp-3;
      border: 1px solid _tokens.$border-color;
      border-radius: _tokens.$radius-md;
      background: rgba(_tokens.$card-white, .85);
      color: _tokens.$text-secondary;
      font-size: 11px;
      transition: border-color .16s, background .16s;

      &:hover { border-color: rgba(_tokens.$brand-purple, .4); }
      &.is-active { border-color: _tokens.$brand-purple; background: rgba(_tokens.$brand-purple, .07); }
      i { width: 7px; height: 7px; flex-shrink: 0; border-radius: 50%; }
      i.is-pending { background: _tokens.$brand-coral; }
      i.is-approved { background: _tokens.$brand-purple; }
      i.is-fulfilled { background: _tokens.$color-success; }
      i.is-rejected { background: _tokens.$text-muted; }
      strong { font-family: _tokens.$font-number; font-size: 17px; color: _tokens.$text-primary; }
    }
  }

  &__all {
    flex-shrink: 0;
    padding: _tokens.$sp-2 _tokens.$sp-4;
    border-radius: _tokens.$radius-pill;
    background: _tokens.$bg-page;
    color: _tokens.$text-secondary;
    font-size: 11px;

    &.is-active { background: _tokens.$brand-purple; color: _tokens.$text-inverse; }
  }

  &__workspace {
    display: grid;
    grid-template-columns: 320px minmax(0, 1fr);
    gap: _tokens.$sp-3;
    flex: 1;
    min-height: 0;
  }

  &__list-panel, &__detail { @include _mixins.card; display: flex; flex-direction: column; min-height: 0; }
  &__list-panel { padding: _tokens.$sp-4; }

  &__panel-head {
    @include _mixins.flex-between;
    flex-shrink: 0;
    margin-bottom: _tokens.$sp-3;

    h3 { font-size: 14px; }
    span { color: _tokens.$text-muted; font-size: 11px; }
  }

  &__list {
    display: grid;
    align-content: start;
    gap: _tokens.$sp-2;
    min-height: 0;
    padding-right: 2px;
    overflow-y: auto;
    @include _mixins.scroll-thin;
  }

  &__list-empty { padding: _tokens.$sp-8 0; text-align: center; color: _tokens.$text-muted; font-size: 12px; }

  &__detail { padding: _tokens.$sp-5; }

  &__detail-head {
    @include _mixins.flex-between;
    justify-content: flex-start;
    gap: _tokens.$sp-3;
    flex-shrink: 0;

    .status-tag { margin-left: auto; }
  }

  &__detail-icon {
    @include _mixins.flex-center;
    width: 48px;
    height: 48px;
    flex-shrink: 0;
    border-radius: _tokens.$radius-md;
    background: rgba(_tokens.$brand-purple, .1);
    color: _tokens.$brand-purple;
  }

  &__detail-title {
    min-width: 0;

    h2 { font-family: _tokens.$font-title; font-size: 18px; line-height: 1.35; @include _mixins.ellipsis; }
    p { margin-top: 2px; color: _tokens.$text-muted; font-size: 10px; }
  }

  &__facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: _tokens.$sp-3;
    flex-shrink: 0;
    margin-top: _tokens.$sp-4;
  }

  &__fact {
    padding: _tokens.$sp-3;
    border-radius: _tokens.$radius-md;
    background: _tokens.$bg-page;

    span { display: block; color: _tokens.$text-muted; font-size: 11px; }
    strong { display: block; margin-top: 4px; font-family: _tokens.$font-number; font-size: 13px; @include _mixins.ellipsis; }
    &.is-primary { background: rgba(_tokens.$brand-purple, .08); strong { color: _tokens.$brand-purple; font-size: 20px; } }
  }

  &__note {
    flex-shrink: 0;
    margin-top: _tokens.$sp-3;
    padding: _tokens.$sp-2 _tokens.$sp-3;
    border-left: 3px solid _tokens.$brand-yellow;
    border-radius: 0 _tokens.$radius-sm _tokens.$radius-sm 0;
    background: rgba(_tokens.$brand-yellow, .08);
    color: _tokens.$text-secondary;
    font-size: 11px;
  }

  &__progress {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    margin-top: _tokens.$sp-4;
    padding-top: _tokens.$sp-4;
    border-top: 1px solid _tokens.$border-color;
  }

  &__empty {
    @include _mixins.flex-center;
    flex-direction: column;
    flex: 1;
    gap: _tokens.$sp-2;
    color: _tokens.$brand-purple;

    h3 { color: _tokens.$text-primary; font-size: 15px; }
    p { color: _tokens.$text-muted; font-size: 12px; }
  }
}

.request-card {
  @include _mixins.flex-between;
  position: relative;
  gap: _tokens.$sp-2;
  width: 100%;
  padding: _tokens.$sp-3;
  border: 1px solid _tokens.$border-color;
  border-radius: _tokens.$radius-md;
  text-align: left;
  overflow: hidden;
  transition: border-color .16s, background .16s;

  &:hover { border-color: rgba(_tokens.$brand-purple, .4); }
  &.is-selected { border-color: _tokens.$brand-purple; background: rgba(_tokens.$brand-purple, .06); }

  &__accent { position: absolute; inset: 0 auto 0 0; width: 3px; background: _tokens.$text-muted; }
  &__accent.is-pending { background: _tokens.$brand-coral; }
  &__accent.is-approved { background: _tokens.$brand-purple; }
  &__accent.is-fulfilled { background: _tokens.$color-success; }

  &__body { display: grid; gap: 5px; min-width: 0; flex: 1; }
  &__top { @include _mixins.flex-between; gap: _tokens.$sp-2; }
  &__top strong { font-size: 13px; @include _mixins.ellipsis; }
  &__top .status-tag { padding: 0 7px; font-size: 10px; line-height: 17px; }
  &__meta { display: flex; align-items: center; gap: 6px; color: _tokens.$text-muted; font-size: 10px; }
  &__meta b { color: _tokens.$brand-purple; font-family: _tokens.$font-number; font-size: 12px; }
  &__meta i { width: 3px; height: 3px; border-radius: 50%; background: _tokens.$border-color; }
  &__id { color: _tokens.$text-muted; font-family: _tokens.$font-number; font-size: 10px; @include _mixins.ellipsis; }
}

.timeline {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: _tokens.$sp-1 _tokens.$sp-1 0;
  list-style: none;
  overflow-y: auto;
  @include _mixins.scroll-thin;

  li {
    position: relative;
    display: flex;
    gap: _tokens.$sp-3;
    min-height: 52px;
    padding-bottom: _tokens.$sp-3;

    &::before {
      content: '';
      position: absolute;
      left: 4px;
      top: 12px;
      bottom: 0;
      width: 1px;
      background: _tokens.$border-color;
    }
    &:last-child::before { display: none; }
  }

  &__dot {
    position: relative;
    z-index: 1;
    width: 9px;
    height: 9px;
    flex-shrink: 0;
    margin-top: 4px;
    border-radius: 50%;
    background: _tokens.$brand-purple;
    box-shadow: 0 0 0 3px rgba(_tokens.$brand-purple, .12);
  }

  &__body { display: grid; gap: 3px; min-width: 0; }
  &__body strong { color: _tokens.$text-primary; font-size: 12px; font-weight: 500; }
  &__body span { color: _tokens.$text-muted; font-family: _tokens.$font-number; font-size: 10px; }

  li.is-latest &__dot { background: _tokens.$color-success; box-shadow: 0 0 0 3px rgba(_tokens.$color-success, .14); }
}

@media (max-width: 1100px) {
  .my-requests {
    &__workspace { grid-template-columns: 1fr; }
    &__summary { flex-wrap: wrap; }
    &__summary-stats { order: 3; width: 100%; }
  }
}
</style>
