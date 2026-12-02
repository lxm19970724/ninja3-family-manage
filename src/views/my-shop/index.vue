<script setup lang="ts">
/** 成员空间 · 兑换商城（画板 20 派生）：商品浏览 + 发起兑换申请（submitRedemption） */
import { computed, onMounted, ref } from 'vue'
import { message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import { useDemo } from '@/stores/demo'
import { useSession, can } from '@/stores/session'
import { getMyProfile } from '@/api/members'
import { getMyRedemptions } from '@/api/redemptions'
import { adaptMember } from '@/api/adapters'
import { submitRedemption } from '@/services/redemptions'
import type { Member, Redemption } from '@/types'

const demo = useDemo()
const session = useSession()
const applyOpen = ref(false)
const selectedItemId = ref('')

/** 成员端不加载 members 列表，本人档案与兑换单都必须走 /me 系列接口 */
const myProfile = ref<Member | null>(null)
const myOrders = ref<Redemption[]>([])
async function loadMyData(): Promise<void> {
  const [profile, orders] = await Promise.all([
    getMyProfile().then((raw) => adaptMember(raw as unknown as Record<string, unknown>)).catch(() => null),
    getMyRedemptions().then((page) => page.list ?? []).catch(() => []),
  ])
  myProfile.value = profile
  myOrders.value = orders
}
onMounted(() => { void loadMyData() })

const me = computed(() => myProfile.value
  ?? demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))

const visibleItems = computed(() => demo.items.filter((item) => item.status === 'on'))
const myRequestCount = computed(() => myOrders.value.length)

function openApply(itemId: string): void {
  if (!can('my-shop', session)) { message.error('当前角色无权发起兑换'); return }
  selectedItemId.value = itemId
  applyOpen.value = true
}

async function confirmApply(note: string): Promise<void> {
  if (!me.value) { message.error('成员身份未登记'); return }
  const result = await submitRedemption({
    memberId: me.value.id,
    itemId: selectedItemId.value,
    contact: '',
    note,
  })
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) { applyOpen.value = false; await loadMyData() }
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
      content="提交后对应积分立即扣除，审核通过直接发放，驳回则自动返还积分。无需填写联系方式。"
      confirm-text="提交申请"
      :require-note="true"
      note-placeholder="备注（可选）"
      @confirm="confirmApply"
      @cancel="applyOpen = false"
    />
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.my-shop {
  &__kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-5; }
  &__grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-4; }
}
.goods { @include _mixins.card; padding: _tokens.$sp-4; display: flex; gap: _tokens.$sp-3; &__glyph { @include _mixins.flex-center; width: 52px; height: 52px; border-radius: _tokens.$radius-md; color: _tokens.$text-inverse; font-size: 22px; flex-shrink: 0; } &__body { flex: 1; min-width: 0; } &__title { @include _mixins.flex-between; strong { font-size: 13px; } } &__body p { margin: _tokens.$sp-2 0; color: _tokens.$text-muted; font-size: 11px; @include _mixins.ellipsis; } &__foot { @include _mixins.flex-between; gap: _tokens.$sp-2; flex-wrap: wrap; } &__cost { color: _tokens.$brand-purple; font-weight: 600; } &__stock { color: _tokens.$text-muted; font-size: 10px; } button { padding: 5px 10px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .1); color: _tokens.$brand-purple; font-size: 11px; &:disabled { opacity: .45; cursor: not-allowed; } } }
@media (max-width: 1100px) { .my-shop { &__kpis { grid-template-columns: repeat(2, 1fr); } &__grid { grid-template-columns: 1fr; } } }
</style>
