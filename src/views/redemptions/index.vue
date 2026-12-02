<script setup lang="ts">
/** 兑换审核（画板 07）：待审/通过/发放/驳回 + 提交即扣减、驳回返还 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Tabs, TabPane, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { reviewRedemption } from '@/services/redemptions'
import { refreshApprovals } from '@/stores/approvals'

const demo = useDemo()
const session = useSession()
const route = useRoute()
const focusId = ref(String(route.query.focus ?? ''))
const activeTab = ref('pending')

const LABEL: Record<string, string> = { pending: '待审核', approved: '已通过', fulfilled: '已发放', rejected: '已驳回' }
const TONE: Record<string, 'coral' | 'green' | 'purple' | 'gray'> = {
  pending: 'coral', approved: 'purple', fulfilled: 'green', rejected: 'gray',
}

const pendingCount = computed(() => demo.redemptions.filter((item) => item.status === 'pending').length)
const rows = computed<Record<string, unknown>[]>(() => demo.redemptions
  .filter((item) => item.status === activeTab.value)
  .map((item) => ({ ...item, memberName: demo.members.find((member) => member.id === item.memberId)?.nameDisplay ?? item.memberId })))

const columns: DataTableColumn[] = [
  { title: '单号', dataIndex: 'id', width: 80 },
  { title: '申请成员', dataIndex: 'memberName', width: 150 },
  { title: '商品', dataIndex: 'itemName', width: 170 },
  { title: '积分', dataIndex: 'cost', width: 80 },
  { title: '申请时间', dataIndex: 'applied', width: 150 },
  { title: '联系方式', dataIndex: 'contact' },
  { title: '状态', dataIndex: 'status', width: 90 },
  { title: '操作', dataIndex: 'actions', width: 180 },
]

async function review(id: string, action: 'approve' | 'reject' | 'fulfill'): Promise<void> {
  const result = await reviewRedemption(id, action, session.account || '烟火')
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await refreshApprovals()
}

/** 审批消息跳转：定位到目标兑换单（表格内已置顶高亮） */
async function focusRedemption(id: string): Promise<void> {
  if (!id) return
  activeTab.value = 'pending'
  await nextTick()
  document.querySelector('.data-table__focus-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
onMounted(() => { void focusRedemption(focusId.value) })
watch(() => route.query.focus, (value) => {
  focusId.value = String(value ?? '')
  void focusRedemption(focusId.value)
})
</script>

<template>
  <main class="redemptions">
    <PageHeader title="兑换审核" :subtitle="`待审 ${pendingCount} 单 · 提交即扣减 / 通过待发放 / 驳回返还`" eyebrow="REDEMPTIONS" />
    <section class="redemptions__kpis">
      <KpiCard label="待审核" :value="pendingCount" tone="coral" />
      <KpiCard label="已通过" :value="demo.redemptions.filter((i) => i.status === 'approved').length" tone="purple" />
      <KpiCard label="已发放" :value="demo.redemptions.filter((i) => i.status === 'fulfilled').length" tone="success" />
      <KpiCard label="已驳回" :value="demo.redemptions.filter((i) => i.status === 'rejected').length" tone="yellow" />
    </section>

    <section class="redemptions__panel">
      <Tabs v-model:activeKey="activeTab">
        <TabPane key="pending" tab="待审核" />
        <TabPane key="approved" tab="已通过" />
        <TabPane key="fulfilled" tab="已发放" />
        <TabPane key="rejected" tab="已驳回" />
      </Tabs>
      <DataTable :columns="columns" :rows="rows" :focus-id="focusId" search-placeholder="搜索单号 / 商品 / 成员" :page-size="10">
        <template #cell="{ column, record }">
          <template v-if="column.dataIndex === 'memberName'">
            <div class="redemptions__member"><AvatarBubble :name="String(record.memberName)" :size="24" />{{ record.memberName }}</div>
          </template>
          <template v-else-if="column.dataIndex === 'status'">
            <StatusTag :value="String(record.status)" :label="LABEL[String(record.status)] ?? String(record.status)" :tone="TONE[String(record.status)] ?? 'gray'" />
          </template>
          <template v-else-if="column.dataIndex === 'actions'">
            <div class="redemptions__actions">
              <template v-if="record.status === 'pending'">
                <button type="button" @click="review(String(record.id), 'approve')">通过（待发放）</button>
                <button type="button" class="is-danger" @click="review(String(record.id), 'reject')">驳回</button>
              </template>
              <button v-else-if="record.status === 'approved'" type="button" @click="review(String(record.id), 'fulfill')">确认发放</button>
              <span v-else class="redemptions__done">{{ (record.timeline as { text: string }[]).at(-1)?.text }}</span>
            </div>
          </template>
        </template>
      </DataTable>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.redemptions {
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-4; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; }
  &__member { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; }
  &__actions { display: flex; gap: _tokens.$sp-2; button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }
  &__done { color: _tokens.$text-muted; font-size: 10px; }
}
</style>
