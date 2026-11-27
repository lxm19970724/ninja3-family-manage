<script setup lang="ts">
/**
 * 我的主页 · 成员图谱（ECharts 版）
 * 地图改为 ECharts 原生实现：深色科技风（多层辉光描边 + 数据分级着色 +
 * 箭头飞线汇聚注册地 + 涟漪散点），KPI 与榜单保持系统浅色风格，形成数据焦点。
 */
import { computed } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import AppIcon from '@/components/AppIcon.vue'
import MemberMapChart from '@/components/MemberMapChart.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { shortProvinceName } from '@/utils'

const demo = useDemo()
const session = useSession()
const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
/** ===== 统计聚合 ===== */
const totalMembers = computed(() => demo.members.length)
const provinceSet = computed(() => new Set(demo.members.map((m) => shortProvinceName(m.province)).filter(Boolean)))
const citySet = computed(() => new Set(
  demo.members.filter((m) => m.province && m.city).map((m) => `${shortProvinceName(m.province)}-${m.city}`),
))
const filledCount = computed(() => demo.members.filter((m) => m.province && m.city && m.district).length)
const filledRate = computed(() => totalMembers.value ? Math.round(filledCount.value / totalMembers.value * 100) : 0)

/** 各省人数（短名 -> count） */
const countByProvince = computed(() => {
  const map = new Map<string, number>()
  demo.members.forEach((m) => {
    if (!m.province) return
    const key = shortProvinceName(m.province)
    map.set(key, (map.get(key) ?? 0) + 1)
  })
  return map
})

const topProvinces = computed(() =>
  [...countByProvince.value.entries()]
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .slice(0, 6)
    .map(([name, count]) => ({ name, count })),
)
const maxProvinceCount = computed(() => topProvinces.value[0]?.count ?? 1)

/** 榜单色阶（与地图分级一致） */
function colorForCount(count: number): string {
  if (count >= 8) return '#B388FF'
  if (count >= 5) return '#9575CD'
  if (count >= 3) return '#5C6BC0'
  if (count >= 1) return '#3F51B5'
  return '#3A95E8'
}

const registrationRegion = computed(() => demo.tenant?.registrationRegion || '上海市')
const regionLabel = computed(() => registrationRegion.value.replace(/市|省|自治区$/, ''))
</script>

<template>
  <main class="member-atlas">
    <PageHeader title="我的主页" :subtitle="me ? `${me.nameDisplay} · ${me.title || '家族成员'}，欢迎回来` : '家族成员空间'"
      eyebrow="MY SPACE">
      <template #actions>
        <span class="atlas-badge"><AppIcon name="spark" :size="14" /> 家族成员图谱</span>
      </template>
    </PageHeader>

    <!-- KPI 概览 -->
    <section class="kpi-row" aria-label="家族概览">
      <div class="kpi-card">
        <div class="kpi-card__icon kpi-card__icon--purple"><AppIcon name="users" :size="20" /></div>
        <div class="kpi-card__body">
          <span class="kpi-card__label">家族成员</span>
          <strong class="kpi-card__value font-number">{{ totalMembers }}<small>人</small></strong>
        </div>
        <span class="kpi-card__foot">全体在册成员</span>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__icon kpi-card__icon--coral"><AppIcon name="map" :size="20" /></div>
        <div class="kpi-card__body">
          <span class="kpi-card__label">覆盖省份</span>
          <strong class="kpi-card__value font-number">{{ provinceSet.size }}<small>个</small></strong>
        </div>
        <span class="kpi-card__foot">遍布全国多地</span>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__icon kpi-card__icon--blue"><AppIcon name="dashboard" :size="20" /></div>
        <div class="kpi-card__body">
          <span class="kpi-card__label">覆盖城市</span>
          <strong class="kpi-card__value font-number">{{ citySet.size }}<small>座</small></strong>
        </div>
        <span class="kpi-card__foot">成员所在城市</span>
      </div>
      <div class="kpi-card">
        <div class="kpi-card__icon kpi-card__icon--green"><AppIcon name="audit" :size="20" /></div>
        <div class="kpi-card__body">
          <span class="kpi-card__label">地区补录率</span>
          <strong class="kpi-card__value font-number">{{ filledRate }}<small>%</small></strong>
        </div>
        <span class="kpi-card__foot">{{ filledCount }} 人已完善资料</span>
      </div>
    </section>

    <!-- 主视觉：地图 + Top 榜单 -->
    <section class="atlas">
      <div class="atlas__map-wrap">
        <header class="atlas__head">
          <div class="atlas__heading">
            <span class="atlas__accent" aria-hidden="true"></span>
            <h2 class="atlas__title">全国成员分布</h2>
            <span class="atlas__sub">颜色越亮越集中 · 飞线汇聚 {{ regionLabel }} · 悬停查看成员</span>
          </div>
        </header>
        <MemberMapChart class="atlas__map" height="100%" />
      </div>

      <aside class="rank-panel" aria-label="省份成员排行">
        <header class="rank-panel__head">
          <span class="rank-panel__accent" aria-hidden="true"></span>
          <div>
            <h2 class="rank-panel__title">省份排行</h2>
            <p class="rank-panel__sub">成员人数 TOP {{ topProvinces.length }}</p>
          </div>
        </header>
        <ol class="rank-list">
          <li v-for="(item, index) in topProvinces" :key="item.name" class="rank-item">
            <span class="rank-item__no" :class="{ 'rank-item__no--top': index < 3 }">{{ index + 1 }}</span>
            <div class="rank-item__main">
              <div class="rank-item__line">
                <span class="rank-item__name">{{ item.name }}</span>
                <span class="rank-item__count font-number">{{ item.count }} 人</span>
              </div>
              <div class="rank-item__track">
                <span class="rank-item__bar" :style="{
                  width: `${Math.max(8, item.count / maxProvinceCount * 100)}%`,
                  background: colorForCount(item.count),
                }"></span>
              </div>
            </div>
          </li>
          <li v-if="!topProvinces.length" class="rank-empty">暂无地区数据</li>
        </ol>
        <footer class="rank-panel__foot">
          <AppIcon name="spark" :size="13" />
          <span>数据来源于成员资料中的所在地区</span>
        </footer>
      </aside>
    </section>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;

/* 单屏布局：整页 flex 列撑满视口，不产生滚动 */
.member-atlas {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.atlas-badge {
  @include _mixins.flex-center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: _tokens.$radius-pill;
  background: rgba(_tokens.$brand-purple, .08);
  color: _tokens.$brand-purple;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

/* ===== KPI ===== */
.kpi-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: _tokens.$sp-4;
  margin-bottom: _tokens.$sp-5;
  flex-shrink: 0;
}

.kpi-card {
  @include _mixins.card;
  position: relative;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px _tokens.$sp-3;
  padding: _tokens.$sp-5;
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    top: -28px;
    right: -28px;
    width: 90px;
    height: 90px;
    border-radius: 50%;
    background: radial-gradient(circle, rgba(_tokens.$brand-purple, .06), transparent 70%);
    pointer-events: none;
  }

  &__icon {
    grid-row: span 2;
    @include _mixins.flex-center;
    width: 44px;
    height: 44px;
    border-radius: _tokens.$radius-md;

    &--purple { color: #6c4cf0; background: rgba(#6c4cf0, .1); }
    &--coral { color: #ff7a50; background: rgba(#ff7a50, .12); }
    &--blue { color: #2e7cf6; background: rgba(#2e7cf6, .1); }
    &--green { color: #12b76a; background: rgba(#12b76a, .12); }
  }

  &__body { display: flex; flex-direction: column; }

  &__label {
    color: _tokens.$text-secondary;
    font-size: 12px;
    line-height: 1.4;
  }

  &__value {
    color: _tokens.$text-primary;
    font-size: 26px;
    font-weight: 700;
    line-height: 1.25;

    small {
      margin-left: 3px;
      color: _tokens.$text-muted;
      font-size: 12px;
      font-weight: 500;
    }
  }

  &__foot {
    grid-column: 2;
    color: _tokens.$text-muted;
    font-size: 11px;
  }
}

/* ===== 主视觉 ===== */
.atlas {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 260px;
  gap: _tokens.$sp-5;
  align-items: stretch;
  flex: 1;
  min-height: 0;
}

.atlas__map-wrap {
  @include _mixins.card;
  display: flex;
  flex-direction: column;
  padding: _tokens.$sp-5 _tokens.$sp-5 _tokens.$sp-5;
  min-width: 0;
  min-height: 0;
}

.atlas__head {
  display: flex;
  flex-direction: column;
  gap: _tokens.$sp-3;
  margin-bottom: _tokens.$sp-4;
  flex-shrink: 0;
}

.atlas__heading {
  @include _mixins.flex-center;
  gap: _tokens.$sp-2;
  min-width: 0;
}

.atlas__accent {
  width: 3px;
  height: 16px;
  border-radius: 2px;
  background: _tokens.$brand-purple;
  flex-shrink: 0;
}

.atlas__title {
  font-size: 16px;
  font-weight: 600;
  color: _tokens.$text-primary;
  white-space: nowrap;
}

.atlas__sub {
  color: _tokens.$text-muted;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.atlas__map {
  width: 100%;
  flex: 1;
  min-height: 0;
  border-radius: _tokens.$radius-md;
  overflow: hidden;
  position: relative;
  background:
    radial-gradient(ellipse at 50% 45%, rgba(28, 40, 88, .5) 0%, rgba(6, 10, 34, .25) 60%, transparent 82%),
    linear-gradient(160deg, #070b24 0%, #030528 62%, #02030f 100%);
  box-shadow: inset 0 0 0 1px rgba(90, 140, 220, .1);

  /* 科技感网格底纹 */
  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(110, 150, 255, .05) 1px, transparent 1px),
      linear-gradient(90deg, rgba(110, 150, 255, .05) 1px, transparent 1px);
    background-size: 30px 30px;
    pointer-events: none;
  }
}

/* ===== 榜单 ===== */
.rank-panel {
  @include _mixins.card;
  display: flex;
  flex-direction: column;
  padding: _tokens.$sp-5;
}

.rank-panel__head {
  @include _mixins.flex-center;
  gap: _tokens.$sp-2;
  align-items: flex-start;
  margin-bottom: _tokens.$sp-5;
}

.rank-panel__accent {
  width: 3px;
  height: 30px;
  border-radius: 2px;
  background: linear-gradient(180deg, _tokens.$brand-purple, rgba(_tokens.$brand-purple, .25));
  flex-shrink: 0;
}

.rank-panel__title {
  font-size: 15px;
  font-weight: 600;
  color: _tokens.$text-primary;
  line-height: 1.3;
}

.rank-panel__sub {
  margin-top: 2px;
  color: _tokens.$text-muted;
  font-size: 11px;
}

.rank-list {
  display: flex;
  flex-direction: column;
  gap: _tokens.$sp-4;
  @include _mixins.flex-center;
  flex: 1;
  justify-content: flex-start;
  list-style: none;
}

.rank-item {
  @include _mixins.flex-center;
  gap: _tokens.$sp-3;
  width: 100%;
}

.rank-item__no {
  @include _mixins.flex-center;
  width: 22px;
  height: 22px;
  flex-shrink: 0;
  border-radius: 6px;
  background: _tokens.$bg-page;
  color: _tokens.$text-secondary;
  font-size: 11px;
  font-weight: 700;
  font-family: _tokens.$font-number;

  &--top {
    background: _tokens.$brand-purple;
    color: #fff;
  }
}

.rank-item__main { flex: 1; min-width: 0; }

.rank-item__line {
  @include _mixins.flex-between;
  margin-bottom: 5px;
}

.rank-item__name {
  color: _tokens.$text-primary;
  font-size: 12px;
  font-weight: 500;
  @include _mixins.ellipsis;
}

.rank-item__count {
  color: _tokens.$text-secondary;
  font-size: 11px;
  flex-shrink: 0;
}

.rank-item__track {
  height: 6px;
  border-radius: _tokens.$radius-pill;
  background: _tokens.$bg-page;
  overflow: hidden;
}

.rank-item__bar {
  display: block;
  height: 100%;
  border-radius: _tokens.$radius-pill;
  transition: width .5s ease;
}

.rank-empty {
  color: _tokens.$text-muted;
  font-size: 12px;
  padding: _tokens.$sp-8 0;
}

.rank-panel__foot {
  @include _mixins.flex-center;
  gap: 5px;
  margin-top: _tokens.$sp-4;
  padding-top: _tokens.$sp-3;
  border-top: 1px solid _tokens.$border-color;
  color: _tokens.$text-muted;
  font-size: 10px;
  line-height: 1.4;
}

/* 窄屏回退为自然高度 + 可滚动（单屏放不下堆叠布局） */
@media (max-width: 1200px) {
  .member-atlas { height: auto; }
  .kpi-row { grid-template-columns: repeat(2, 1fr); }
  .atlas { grid-template-columns: 1fr; flex: none; }
  .atlas__map { flex: none; height: 460px; }
  .rank-list { flex-direction: row; flex-wrap: wrap; gap: _tokens.$sp-4 _tokens.$sp-6; }
  .rank-item { width: calc(50% - _tokens.$sp-4); }
}

@media (max-width: 640px) {
  .kpi-row { grid-template-columns: 1fr 1fr; }
  .atlas__map { height: 380px; }
  .rank-item { width: 100%; }
  .atlas-badge { display: none; }
}
</style>
