<script setup lang="ts">
/** 成员空间 · 兑换商城（画板 20 派生）：商品浏览 + 发起兑换申请（submitRedemption） */
import { computed, reactive, ref } from 'vue'
import { message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { can } from '@/stores/session'
import { submitRedemption } from '@/services/redemptions'

const demo = useDemo()
const session = useSession()
const categories = ['全部', '头像框', '称号', '月卡', '礼包', '其他'] as const
const activeCategory = ref<string>('全部')
const applyOpen = ref(false)
const selectedItemId = ref('')
const form = reactive({ contact: '', note: '' })

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))

const categoryOf = (name: string): string => {
  if (name.includes('头像框') || name.includes('名片')) return '头像框'
  if (name.includes('称号')) return '称号'
  if (name.includes('月卡') || name.includes('双倍卡')) return '月卡'
  if (name.includes('礼包')) return '礼包'
  return '其他'
}
const visibleItems = computed(() => demo.items.filter((item) => (
  item.status === 'on'
  && (activeCategory.value === '全部' || categoryOf(item.name) === activeCategory.value)
)))
const myRequestCount = computed(() => demo.redemptions.filter((item) => item.memberId === me.value?.id).length)

function openApply(itemId: string): void {
  if (!can('my-shop', session)) { message.error('当前角色无权发起兑换'); return }
  selectedItemId.value = itemId
  form.contact = me.value?.account ? `member_${me.value.account}@example.com` : ''
  form.note = ''
  applyOpen.value = true
}

async function confirmApply(note: string): Promise<void> {
  if (!me.value) { message.error('成员身份未登记'); return }
  const result = await submitRedemption({
    memberId: me.value.id,
    itemId: selectedItemId.value,
    contact: form.contact,
    note,
  })
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) applyOpen.value = false
}
</script>

<template>
  <main class="my-shop">
    <PageHeader title="兑换商城" :subtitle="'用积分兑换家族专属福利 · 发起后进入审核流程'" eyebrow="MY SHOP" />

    <section class="my-shop__kpis">
      <KpiCard label="可用积分" :value="me?.points ?? 0" tone="purple" hint="满足标价即可申请" />
      <KpiCard label="在售商品" :value="demo.items.filter((item) => item.status === 'on').length" tone="coral" />
      <KpiCard label="我的申请" :value="myRequestCount" tone="yellow" hint="含历史记录" />
    </section>

    <section class="my-shop__filter">
      <button
        v-for="cat in categories"
        :key="cat"
        type="button"
        :class="{ 'is-active': activeCategory === cat }"
        @click="activeCategory = cat"
      >{{ cat }}</button>
    </section>

    <section class="my-shop__grid">
      <article v-for="item in visibleItems" :key="item.id" class="goods">
        <div class="goods__glyph" :style="{ background: `linear-gradient(135deg, ${item.g1}, ${item.g2})` }">{{ item.glyph }}</div>
        <div class="goods__body">
          <div class="goods__title"><strong>{{ item.name }}</strong><StatusTag :value="item.stock > 0 ? 'on' : 'off'" :label="item.stock > 0 ? '可兑换' : '已兑完'" :tone="item.stock > 0 ? 'green' : 'gray'" /></div>
          <p>{{ item.desc }}</p>
          <div class="goods__foot">
            <span class="goods__cost font-number">{{ item.cost }} 积分</span>
            <span class="goods__stock">库存 {{ item.stock }} · 限兑 {{ item.limit }}</span>
            <button type="button" :disabled="item.stock <= 0 || (me?.points ?? 0) < item.cost" @click="openApply(item.id)">申请兑换</button>
          </div>
        </div>
      </article>
    </section>

    <ConfirmModal
      :open="applyOpen"
      title="提交兑换申请"
      content="提交后积分将在审核通过时冻结，发放时扣减。请确认联系方式无误。"
      confirm-text="提交申请"
      :require-note="true"
      note-placeholder="备注（可选）"
      @confirm="confirmApply"
      @cancel="applyOpen = false"
    >
      <label class="my-shop__contact">联系方式 <input v-model="form.contact" placeholder="邮箱或游戏内联系方式" /></label>
    </ConfirmModal>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.my-shop {
  &__kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-5; }
  &__filter { display: flex; gap: _tokens.$sp-2; flex-wrap: wrap; margin-bottom: _tokens.$sp-4; button { padding: 6px 14px; border-radius: _tokens.$radius-pill; background: _tokens.$card-white; color: _tokens.$text-secondary; font-size: 12px; &.is-active { background: _tokens.$brand-purple; color: _tokens.$text-inverse; } } }
  &__grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-4; }
  &__contact { display: flex; align-items: center; gap: _tokens.$sp-2; margin-top: _tokens.$sp-3; font-size: 12px; color: _tokens.$text-secondary; input { flex: 1; padding: 6px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 12px; } }
}
.goods { @include _mixins.card; padding: _tokens.$sp-4; display: flex; gap: _tokens.$sp-3; &__glyph { @include _mixins.flex-center; width: 52px; height: 52px; border-radius: _tokens.$radius-md; color: _tokens.$text-inverse; font-size: 22px; flex-shrink: 0; } &__body { flex: 1; min-width: 0; } &__title { @include _mixins.flex-between; strong { font-size: 13px; } } &__body p { margin: _tokens.$sp-2 0; color: _tokens.$text-muted; font-size: 11px; @include _mixins.ellipsis; } &__foot { @include _mixins.flex-between; gap: _tokens.$sp-2; flex-wrap: wrap; } &__cost { color: _tokens.$brand-purple; font-weight: 600; } &__stock { color: _tokens.$text-muted; font-size: 10px; } button { padding: 5px 10px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .1); color: _tokens.$brand-purple; font-size: 11px; &:disabled { opacity: .45; cursor: not-allowed; } } }
@media (max-width: 1100px) { .my-shop { &__kpis { grid-template-columns: repeat(2, 1fr); } &__grid { grid-template-columns: 1fr; } } }
</style>
