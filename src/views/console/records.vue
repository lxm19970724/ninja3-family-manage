<script setup lang="ts">
/** 深渊战报（画板 04/16）：100 行真值、absent 灰显、未登记 UID 提示、幂等结算 */
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import StatusTag from '@/components/StatusTag.vue'
import DataTable, { type DataTableColumn } from '@/components/DataTable.vue'
import SettleModal from '@/components/modal/SettleModal.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { isWeekSettled, settleWeek } from '@/services/abyss'
import { padId } from '@/mock/utils'

const demo = useDemo()
const session = useSession()
const settleOpen = ref(false)
const week = ref(demo.abyssReport.week)

const absent = computed(() => demo.abyssReport.rows.filter((row) => row.absent === true).length)
const unregistered = computed(() => demo.abyssReport.rows.filter((row) => row.unregistered === true).length)
const qualified = computed(() => demo.abyssReport.rows.filter((row) => row.qualified === true).length)
const settled = computed(() => isWeekSettled(week.value))

const columns: DataTableColumn[] = [
  { title: '名次', dataIndex: 'rank', width: 70 },
  { title: '昵称', dataIndex: 'name', width: 180 },
  { title: 'UID', dataIndex: 'uid', width: 130 },
  { title: '伤害', dataIndex: 'damage', width: 130 },
  { title: '挑战次数', dataIndex: 'challenges', width: 90 },
  { title: '结算状态', dataIndex: 'state', width: 110 },
]

const rows = computed<Record<string, unknown>[]>(() => demo.abyssReport.rows.map((row) => ({
  id: `row-${row.rank}`,
  rank: row.rank,
  name: row.name,
  uid: row.uid,
  damage: row.damage.toLocaleString(),
  challenges: row.challenges,
  state: row.absent ? 'absent' : row.unregistered ? 'unregistered' : row.qualified ? 'qualified' : 'unqualified',
  absent: row.absent === true,
})))

function importReport(): void {
  demo.imports.unshift({
    id: padId('IP', demo.imports.length + 1, 2),
    type: 'abyss',
    file: demo.abyssReport.file,
    rows: demo.abyssReport.rows.length,
    ok: demo.abyssReport.rows.length - unregistered.value - absent.value,
    warn: absent.value,
    err: unregistered.value,
    time: new Date().toISOString().slice(0, 16).replace('T', ' '),
    status: 'partial',
  })
  message.success(`解析完成：${demo.abyssReport.rows.length} 行，未登记 ${unregistered.value} 条，未参与 ${absent.value} 条`)
}

function confirmSettle(createMissing: boolean): void {
  const outcome = settleWeek({ week: week.value, operator: session.account || '烟火', createMissing })
  message[outcome.ok ? 'success' : 'error'](outcome.message)
  if (outcome.ok) settleOpen.value = false
}
</script>

<template>
  <main class="records">
    <PageHeader title="深渊战报" :subtitle="`${demo.abyssReport.title} · ${demo.abyssReport.rows.length} 行真值`" eyebrow="RECORDS">
      <template #actions>
        <button type="button" class="records__ghost" @click="importReport">导入解析</button>
        <button type="button" class="records__primary" @click="settleOpen = true">战报结算</button>
      </template>
    </PageHeader>

    <section class="records__kpis">
      <KpiCard label="战报行数" :value="demo.abyssReport.rows.length" tone="purple" />
      <KpiCard label="达标行" :value="qualified" tone="success" />
      <KpiCard label="未参与（灰显）" :value="absent" tone="yellow" />
      <KpiCard label="未登记 UID" :value="unregistered" tone="coral" />
    </section>

    <div v-if="unregistered" class="records__alert">
      第 65 名「鱼忆七秒梦」UID <strong>702084278</strong> 不在成员表：结算前需补建账号；结算弹窗中可一键补建。
    </div>

    <section class="records__panel">
      <DataTable :columns="columns" :rows="rows" search-placeholder="搜索昵称 / UID" :page-size="12">
        <template #cell="{ column, record, text }">
          <span :class="{ 'is-absent': record.absent === true, 'is-missing': record.uid === '702084278' }">
            <template v-if="column.dataIndex === 'state'">
              <StatusTag
                :value="String(record.state)"
                :label="record.state === 'absent' ? '未参与' : record.state === 'unregistered' ? '未登记' : record.state === 'qualified' ? '达标' : '未达标'"
                :tone="record.state === 'absent' ? 'gray' : record.state === 'unregistered' ? 'coral' : record.state === 'qualified' ? 'green' : 'yellow'"
              />
            </template>
            <template v-else>{{ text }}</template>
          </span>
        </template>
      </DataTable>
    </section>

    <SettleModal
      :open="settleOpen"
      :report="demo.abyssReport"
      :members="demo.members"
      :settled="settled"
      @confirm="confirmSettle"
      @cancel="settleOpen = false"
    />
  </main>
</template>

<style scoped lang="scss">
.records {
  &__ghost, &__primary { padding: 8px 16px; border-radius: $radius-md; font-size: 12px; }
  &__ghost { border: 1px solid $border-color; background: $card-white; color: $text-secondary; }
  &__primary { background: $brand-purple; color: $text-inverse; }
  &__kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: $sp-4; margin-bottom: $sp-4; }
  &__alert { margin-bottom: $sp-4; padding: $sp-4; border-left: 3px solid $brand-coral; border-radius: $radius-md; background: rgba($brand-coral, .08); color: $text-secondary; font-size: 12px; strong { color: $brand-coral; } }
  &__panel { @include card; padding: $sp-5; :deep(.is-absent) { opacity: .42; } :deep(.is-missing) { color: $brand-coral; font-weight: 600; } }
}
</style>
