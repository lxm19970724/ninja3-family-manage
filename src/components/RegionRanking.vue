<script setup lang="ts">
/**
 * 地区人数排行榜（数据总览右侧卡片）
 *
 * 数据源完全复用地图组件抛出的 /geo/stats 聚合结果（只有 adcode+count，不含成员身份），
 * 与地图色阶同步；点击条目调用地图 drill(adcode) 下钻到对应省/市，与地图双向联动。
 */
import { computed, ref } from 'vue'
import type { RegionCount } from '@/api/geo'
import RankBadge from '@/components/RankBadge.vue'

type MapHandle = { drill: (adcode: string) => boolean }
interface StatsPayload {
  stats: RegionCount[]
  level: number
  parent: string
  names: Record<string, string>
}

const props = withDefaults(defineProps<{
  mapRef?: MapHandle | null
  title?: string
  limit?: number
}>(), { mapRef: null, title: '人数排行榜', limit: 10 })

const payload = ref<StatsPayload | null>(null)
const rows = computed(() => {
  const p = payload.value
  if (!p) return []
  return p.stats
    .filter((item) => item.adcode && item.count > 0)
    .map((item) => ({
      adcode: item.adcode,
      count: Number(item.count),
      name: p.names?.[item.adcode] || item.adcode,
    }))
    .sort((a, b) => b.count - a.count || a.adcode.localeCompare(b.adcode))
    .slice(0, props.limit)
})
const total = computed(() => rows.value.reduce((sum, item) => sum + item.count, 0))
const max = computed(() => Math.max(1, ...rows.value.map((item) => item.count)))
const scopeLabel = computed(() => {
  const level = payload.value?.level ?? 0
  return level === 0 ? '省级' : level === 1 ? '市级' : '区县级'
})

function onStats(next: StatsPayload) {
  payload.value = next
}
function drill(item: { adcode: string }) {
  props.mapRef?.drill(item.adcode)
}
defineExpose({ onStats })
</script>

<template>
  <div class="rank-panel">
    <div class="rank-panel__head">
      <div>
        <h3 class="rank-panel__title">{{ title }}</h3>
        <p class="rank-panel__scope">当前层级：{{ scopeLabel }} · 共 {{ rows.length }} 个地区 / {{ total }} 人</p>
      </div>
      <span class="rank-panel__unit">单位：人</span>
    </div>

    <div v-if="rows.length" class="rank-panel__list">
      <button
        v-for="(item, index) in rows"
        :key="item.adcode"
        type="button"
        class="rank-row"
        :class="{ 'is-top': index < 3 }"
        :title="`下钻查看${item.name}`"
        @click="drill(item)"
      >
        <RankBadge :rank="index + 1" :size="28" />
        <span class="rank-row__name">{{ item.name }}</span>
        <span class="rank-row__bar" aria-hidden="true">
          <i :style="{ width: `${(item.count / max) * 100}%` }" />
        </span>
        <strong class="rank-row__count">{{ item.count }}</strong>
      </button>
    </div>
    <div v-else class="rank-panel__empty">
      <span class="rank-panel__empty-icon">◎</span>
      <p>暂无成员地区数据</p>
      <small>成员录入所在地区后将在此展示排名</small>
    </div>

    <div class="rank-panel__foot">点击地区可下钻查看下一级分布</div>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_tokens.scss' as _tokens;

.rank-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;

  &__head { display: flex; align-items: flex-start; justify-content: space-between; gap: _tokens.$sp-2; padding: 4px 4px _tokens.$sp-3; border-bottom: 1px solid _tokens.$border-color; }
  &__title { margin: 0; font-size: 16px; font-weight: 700; color: _tokens.$text-primary; }
  &__scope { margin: 6px 0 0; font-size: 12px; color: _tokens.$text-secondary; }
  &__unit { flex: none; font-size: 11px; color: _tokens.$text-muted; }

  &__list { flex: 1; min-height: 0; overflow-y: auto; padding: _tokens.$sp-2 0; }
  &__foot { padding-top: _tokens.$sp-2; border-top: 1px solid _tokens.$border-color; font-size: 11px; color: _tokens.$text-muted; text-align: center; }

  &__empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; color: _tokens.$text-muted; gap: 6px;
    p { margin: 0; font-size: 13px; }
    small { font-size: 11px; }
    &-icon { font-size: 32px; color: _tokens.$border-color; }
  }
}

.rank-row {
  display: flex;
  align-items: center;
  gap: _tokens.$sp-2;
  width: 100%;
  padding: 8px 6px;
  border: 0;
  border-radius: _tokens.$radius-sm;
  background: transparent;
  color: _tokens.$text-primary;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background .15s ease;

  &:hover { background: rgba(_tokens.$brand-purple, .06); }
  &:focus-visible { outline: 2px solid rgba(_tokens.$brand-purple, .35); outline-offset: 1px; }

  &__name { flex: 0 0 76px; min-width: 0; font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &__bar { flex: 1; min-width: 24px; height: 6px; border-radius: _tokens.$radius-pill; background: _tokens.$border-color; overflow: hidden;
    i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #B9A6F5, #6C4CF0); }
  }
  &__count { flex: 0 0 32px; text-align: right; font-size: 14px; font-weight: 700; color: _tokens.$brand-purple; font-variant-numeric: tabular-nums; }

  &.is-top &__count { color: #5B34E8; }
}
</style>
