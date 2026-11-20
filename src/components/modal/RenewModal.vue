<script setup lang="ts">
/** 续费弹窗（画板 15）：方案卡片 + 时长 + 确认 */
import { ref, watch } from 'vue'
import { Modal } from 'ant-design-vue'

interface Props { open: boolean; title?: string }
const props = withDefaults(defineProps<Props>(), { title: '订阅续费' })
const emit = defineEmits<{ confirm: [plan: string, months: number]; cancel: [] }>()

const plans = [
  { name: '旗舰版', price: 12800, seats: 100, desc: '全功能 · 100 席位' },
  { name: '标准版', price: 6800, seats: 60, desc: '运营闭环 · 60 席位' },
  { name: '基础版', price: 2800, seats: 30, desc: '成员与战报 · 30 席位' },
]
const selected = ref('旗舰版')
const months = ref(12)

watch(() => props.open, (open) => { if (open) { selected.value = '旗舰版'; months.value = 12 } })
</script>

<template>
  <Modal :open="open" :title="title" ok-text="确认续费" :width="560" @ok="emit('confirm', selected, months)" @cancel="emit('cancel')">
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
      <div class="renew__months">
        <span>续费时长</span>
        <button v-for="value in [12, 24, 36]" :key="value" type="button" :class="{ 'is-active': months === value }" @click="months = value">{{ value }} 个月</button>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
.renew {
  &__plans { display: grid; grid-template-columns: repeat(3, 1fr); gap: $sp-2; margin-bottom: $sp-4; }
  &__plan { padding: $sp-3; border: 1px solid $border-color; border-radius: $radius-md; text-align: left; strong { display: block; font-size: 13px; } span { display: block; margin: $sp-2 0; color: $brand-purple; font-size: 15px; } small { color: $text-muted; font-size: 10px; } &.is-active { border-color: $brand-purple; background: rgba($brand-purple, .06); } }
  &__months { @include flex-between; gap: $sp-2; span { font-size: 12px; color: $text-secondary; } button { padding: 6px 12px; border-radius: $radius-pill; background: $bg-page; font-size: 11px; &.is-active { background: $brand-purple; color: $text-inverse; } } }
}
</style>
