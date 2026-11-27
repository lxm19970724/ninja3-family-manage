<script setup lang="ts">
/** 续费弹窗：方案卡片 + 自由时长（天数/月数）+ 确认 */
import { ref, watch } from 'vue'
import { Modal, Select, InputNumber } from 'ant-design-vue'

interface Props { open: boolean; title?: string }
const props = withDefaults(defineProps<Props>(), { title: '订阅续费' })
const emit = defineEmits<{ confirm: [plan: string, value: number, unit: string]; cancel: [] }>()

const plans = [
  { name: '旗舰版', price: 12800, seats: 100, desc: '全功能 · 100 席位' },
  { name: '标准版', price: 6800, seats: 60, desc: '运营闭环 · 60 席位' },
  { name: '基础版', price: 2800, seats: 30, desc: '成员与战报 · 30 席位' },
]
const unitOptions = [
  { value: 'day', label: '天' },
  { value: 'month', label: '个月' },
]
const presets = [
  { value: 1, unit: 'month', label: '1 个月' },
  { value: 3, unit: 'month', label: '3 个月' },
  { value: 6, unit: 'month', label: '半年' },
  { value: 12, unit: 'month', label: '一年' },
]
const selected = ref('旗舰版')
const durationValue = ref(12)
const durationUnit = ref('month')

watch(() => props.open, (open) => {
  if (open) { selected.value = '旗舰版'; durationValue.value = 12; durationUnit.value = 'month' }
})

function applyPreset(value: number, unit: string): void {
  durationValue.value = value
  durationUnit.value = unit
}
function confirm(): void {
  if (!durationValue.value || durationValue.value < 1) return
  emit('confirm', selected.value, durationValue.value, durationUnit.value)
}
</script>

<template>
  <Modal :open="open" :title="title" ok-text="确认续费" :width="560" @ok="confirm" @cancel="emit('cancel')">
    <div class="renew">
      <div class="renew__plans">
        <button
          v-for="plan in plans"
          :key="plan.name"
          type="button"
          class="renew__plan"
          :class="{ 'is-active': selected === plan.name }"
          @click="selected = plan.name"
        >
          <strong>{{ plan.name }}</strong>
          <span class="font-number">¥{{ plan.price.toLocaleString() }}/年</span>
          <small>{{ plan.desc }}</small>
        </button>
      </div>
      <div class="renew__duration">
        <span class="renew__label">续费时长 <em>（可填任意天数或月数）</em></span>
        <div class="renew__duration-row">
          <InputNumber v-model:value="durationValue" :min="1" :max="3600" class="renew__num" />
          <Select v-model:value="durationUnit" :options="unitOptions" class="renew__unit" />
          <span class="renew__duration-text">{{ durationValue }}{{ durationUnit === 'day' ? ' 天' : ' 个月' }}</span>
        </div>
        <div class="renew__presets">
          <button v-for="preset in presets" :key="`${preset.value}-${preset.unit}`" type="button"
            class="renew__preset" :class="{ 'is-active': durationValue === preset.value && durationUnit === preset.unit }"
            @click="applyPreset(preset.value, preset.unit)">{{ preset.label }}</button>
        </div>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.renew {
  &__plans { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-4; }
  &__plan { padding: _tokens.$sp-3; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; text-align: left; strong { display: block; font-size: 13px; } span { display: block; margin: _tokens.$sp-2 0; color: _tokens.$brand-purple; font-size: 15px; } small { color: _tokens.$text-muted; font-size: 10px; } &.is-active { border-color: _tokens.$brand-purple; background: rgba(_tokens.$brand-purple, .06); } }
  &__label { display: block; font-size: 12px; color: _tokens.$text-secondary; margin-bottom: _tokens.$sp-2; em { color: _tokens.$text-muted; font-size: 11px; font-style: normal; } }
  &__duration-row { @include _mixins.flex-center; gap: _tokens.$sp-2; }
  &__num { flex: 1; min-width: 0; }
  &__unit { width: 96px; flex-shrink: 0; }
  &__duration-text { font-size: 12px; color: _tokens.$brand-purple; font-weight: 600; white-space: nowrap; }
  &__presets { display: flex; flex-wrap: wrap; gap: _tokens.$sp-2; margin-top: _tokens.$sp-3; }
  &__preset { padding: 5px 14px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-pill; font-size: 11px; color: _tokens.$text-secondary;
    &.is-active { border-color: _tokens.$brand-purple; color: _tokens.$brand-purple; background: rgba(_tokens.$brand-purple, .06); }
  }
}
</style>
