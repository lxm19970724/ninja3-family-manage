<script setup lang="ts">
/** 成员空间 · 成员分布（画板 v23 派生）：离线省市区三级分布，内联 SVG，零外部请求 */
import { computed, ref } from 'vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { REGION_SVG_PATH, REGION_TREE } from '@/mock/region'
import type { RegionNode } from '@/types'

const demo = useDemo()
const selectedProvince = ref<string>('')
const selectedCity = ref<string>('')

/** 地区分布：按省 / 市 / 区县统计成员数（未补录单列） */
interface RegionStat { name: string; count: number; children: RegionStat[] }
const UNFILLED = '未补录'

function buildTree(nodes: readonly RegionNode[], province: string, city: string): RegionStat[] {
  return nodes.map((node) => {
    const count = demo.members.filter((member) => {
      if (node.children && node.children.length > 0) {
        // 省级：匹配省；市级：匹配省+市
        return province
          ? member.province === province && member.city === node.name
          : member.province === node.name
      }
      return province && city
        ? member.province === province && member.city === city && member.district === node.name
        : false
    }).length
    return {
      name: node.name,
      count,
      children: node.children ? buildTree(node.children, province || node.name, city || (province ? node.name : '')) : [],
    }
  })
}

const provinceStats = computed<RegionStat[]>(() => {
  const stats = buildTree(REGION_TREE, '', '')
  const filled = stats.reduce((sum, item) => sum + item.count, 0)
  const unfilled = demo.members.length - filled
  return unfilled > 0 ? [...stats, { name: UNFILLED, count: unfilled, children: [] }] : stats
})
const cityStats = computed<RegionStat[]>(() => {
  if (!selectedProvince.value || selectedProvince.value === UNFILLED) return []
  const province = REGION_TREE.find((item) => item.name === selectedProvince.value)
  return province ? buildTree(province.children ?? [], selectedProvince.value, '') : []
})
const districtStats = computed<RegionStat[]>(() => {
  if (!selectedProvince.value || !selectedCity.value || selectedProvince.value === UNFILLED) return []
  const province = REGION_TREE.find((item) => item.name === selectedProvince.value)
  const city = province?.children?.find((item) => item.name === selectedCity.value)
  return city ? buildTree(city.children ?? [], selectedProvince.value, selectedCity.value) : []
})

const filledCount = computed(() => provinceStats.value.filter((item) => item.name !== UNFILLED).reduce((sum, item) => sum + item.count, 0))
const maxCount = computed(() => Math.max(1, ...provinceStats.value.map((item) => item.count)))

function selectProvince(name: string): void {
  selectedProvince.value = name
  selectedCity.value = ''
}
function selectCity(name: string): void {
  selectedCity.value = name
}
</script>

<template>
  <main class="my-map">
    <PageHeader title="成员分布" :subtitle="'省 / 市 / 区县三级分布 · 离线内置数据'" eyebrow="REGION MAP" />

    <section class="my-map__kpis">
      <KpiCard label="成员总数" :value="demo.members.length" tone="purple" />
      <KpiCard label="已补录地区" :value="filledCount" tone="success" hint="来源：成员补录（合成）" />
      <KpiCard label="覆盖省份" :value="REGION_TREE.length" tone="coral" />
      <KpiCard label="地区数据" :value="'离线'" tone="yellow" hint="零外部请求" />
    </section>

    <section class="my-map__content">
      <article class="map-canvas">
        <h2>全国分布示意</h2>
        <svg viewBox="0 0 540 380" class="map-canvas__svg" role="img" aria-label="成员地区分布示意图">
          <path :d="REGION_SVG_PATH" fill="rgba(108,76,240,.08)" stroke="var(--brand-purple)" stroke-width="1.4" />
          <g v-for="(item, index) in provinceStats.filter((s) => s.name !== '未补录')" :key="item.name">
            <circle
              :cx="70 + (index % 4) * 110 + (item.count % 5) * 6"
              :cy="90 + Math.floor(index / 4) * 95 + (item.count % 7) * 5"
              :r="6 + (item.count / maxCount) * 16"
              :fill="selectedProvince === item.name ? 'var(--brand-coral)' : 'var(--brand-purple)'"
              fill-opacity="0.72"
              class="map-canvas__dot"
              @click="selectProvince(item.name)"
            />
            <text
              :x="70 + (index % 4) * 110 + (item.count % 5) * 6"
              :y="90 + Math.floor(index / 4) * 95 + (item.count % 7) * 5 + 3"
              text-anchor="middle" font-size="10" fill="#FFFFFF"
            >{{ item.count }}</text>
          </g>
        </svg>
        <p class="map-canvas__note">轮廓为示意 SVG（非精确测绘）；分布数值来自成员补录信息，点击圆点联动右侧三级明细。</p>
      </article>

      <article class="region-tree">
        <h2>三级明细</h2>
        <p class="region-tree__crumb">省份 › 城市 › 区县</p>
        <div class="region-tree__col">
          <p class="region-tree__label">省份（{{ provinceStats.length }}）</p>
          <button
            v-for="item in provinceStats"
            :key="item.name"
            type="button"
            :class="{ 'is-active': selectedProvince === item.name }"
            @click="selectProvince(item.name)"
          >{{ item.name }} <span class="font-number">{{ item.count }}</span></button>
        </div>
        <div class="region-tree__col">
          <p class="region-tree__label">城市</p>
          <template v-if="cityStats.length">
            <button v-for="item in cityStats" :key="item.name" type="button" :class="{ 'is-active': selectedCity === item.name }" @click="selectCity(item.name)">
              {{ item.name }} <span class="font-number">{{ item.count }}</span>
            </button>
          </template>
          <p v-else class="region-tree__hint">{{ selectedProvince ? '该省暂无成员' : '请先选择省份' }}</p>
        </div>
        <div class="region-tree__col">
          <p class="region-tree__label">区县</p>
          <template v-if="districtStats.length">
            <div v-for="item in districtStats" :key="item.name" class="region-tree__district">
              <StatusTag :value="item.name" :label="item.name" :tone="item.count ? 'green' : 'gray'" />
              <span class="font-number">{{ item.count }} 人</span>
            </div>
          </template>
          <p v-else class="region-tree__hint">{{ selectedCity ? '该市暂无成员' : '请先选择城市' }}</p>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">
.my-map {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-6; }
  &__content { display: grid; grid-template-columns: 1.3fr 1fr; gap: $sp-4; }
}
.map-canvas, .region-tree { @include card; padding: $sp-5; h2 { font-size: 15px; margin-bottom: $sp-4; } }
.map-canvas { &__svg { width: 100%; max-height: 380px; } &__dot { cursor: pointer; transition: fill .2s; &:hover { fill: var(--brand-coral); } } &__note { margin-top: $sp-3; color: $text-muted; font-size: 11px; line-height: 1.6; } }
.region-tree {
  &__crumb { color: $text-muted; font-size: 11px; margin-bottom: $sp-3; }
  &__col { display: flex; flex-direction: column; gap: 4px; margin-bottom: $sp-4; max-height: 150px; overflow-y: auto; }
  &__label { color: $text-secondary; font-size: 11px; font-weight: 600; margin-bottom: 2px; }
  &__hint { color: $text-muted; font-size: 11px; }
  button { @include flex-between; padding: 5px 8px; border-radius: $radius-sm; font-size: 12px; color: $text-secondary; &:hover { background: $bg-page; } &.is-active { background: rgba($brand-purple, .1); color: $brand-purple; font-weight: 600; } }
  &__district { @include flex-between; padding: 4px 0; font-size: 12px; }
}
@media (max-width: 1100px) { .my-map { &__kpis { grid-template-columns: repeat(2, 1fr); } &__content { grid-template-columns: 1fr; } } }
</style>
