<script setup lang="ts">
/** 战报结算确认（画板 16）：明细校验 + 未登记 UID 拦截 + 幂等提示 */
import { computed, ref, watch } from 'vue'
import { Modal, Checkbox } from 'ant-design-vue'
import type { AbyssReport, Member } from '@/types'
import StatusTag from '@/components/StatusTag.vue'
import { formatDamage } from '@/utils/formatNumber'

interface Props { open: boolean; report: AbyssReport; members: Member[]; settled: boolean }
const props = defineProps<Props>()
const emit = defineEmits<{ confirm: [createMissing: boolean]; cancel: [] }>()

const createMissing = ref(true)
watch(() => props.open, (open) => { if (open) createMissing.value = true })

const unregistered = computed(() => props.report.rows.filter((row) => row.unregistered === true))
const absent = computed(() => props.report.rows.filter((row) => row.absent === true))
const qualified = computed(() => props.report.rows.filter((row) => row.qualified === true && !row.unregistered))
const details = computed(() => props.report.rows.slice(0, 12))
const memberByUid = computed(() => new Set(props.members.map((member) => member.account)))

function isUnregistered(uid: string): boolean {
  return !memberByUid.value.has(uid)
}
</script>

<template>
  <Modal
    :open="open"
    title="战报结算确认"
    ok-text="确认结算"
    :width="720"
    @ok="emit('confirm', createMissing)"
    @cancel="emit('cancel')"
  >
    <div class="settle">
      <div class="settle__summary">
        <div><strong class="font-number">{{ report.rows.length }}</strong><span>战报行数</span></div>
        <div><strong class="font-number">{{ qualified.length }}</strong><span>达标可发</span></div>
        <div><strong class="font-number">{{ absent.length }}</strong><span>未参与（灰显）</span></div>
        <div><strong class="font-number">{{ unregistered.length }}</strong><span>未登记 UID</span></div>
      </div>

      <p v-if="settled" class="settle__dup">该周次已结算，重复提交将被幂等拦截且不会产生新流水。</p>

      <div v-if="unregistered.length" class="settle__issue">
        <strong>未登记 UID 拦截</strong>
        <p v-for="row in unregistered" :key="row.uid">
          第 {{ row.rank }} 名 {{ row.nameDisplay }}（UID {{ row.uid }}）不在成员表，需先补建账号。
        </p>
        <Checkbox v-model:checked="createMissing">结算前自动补建未登记账号（补建后本次可正常发放）</Checkbox>
      </div>

      <div class="settle__table">
        <div v-for="row in details" :key="row.uid" class="settle__row" :class="{ 'is-absent': row.absent === true }">
          <span class="settle__rank font-number">{{ row.rank }}</span>
          <span class="settle__name">{{ row.nameDisplay }}</span>
          <span class="settle__uid font-number">{{ row.uid }}</span>
          <span class="settle__damage font-number">{{ formatDamage(row.damage) }}</span>
          <span class="font-number">×{{ row.challenges }}</span>
          <StatusTag
            :value="isUnregistered(row.uid) ? 'unregistered' : row.absent ? 'absent' : row.qualified ? 'qualified' : 'unqualified'"
            :label="isUnregistered(row.uid) ? '未登记' : row.absent ? '未参与' : row.qualified ? '达标' : '未达标'"
            :tone="isUnregistered(row.uid) ? 'coral' : row.absent ? 'gray' : row.qualified ? 'green' : 'yellow'"
          />
        </div>
      </div>
      <p class="settle__note">灰显行（absent=true）为真实未参与记录，保留展示但不发分、不过滤。</p>
    </div>
  </Modal>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.settle {
  &__summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-4; div { padding: _tokens.$sp-3; border-radius: _tokens.$radius-md; background: _tokens.$bg-page; text-align: center; } strong { display: block; font-size: 18px; } span { font-size: 10px; color: _tokens.$text-muted; } }
  &__dup { margin-bottom: _tokens.$sp-3; padding: _tokens.$sp-3; border-radius: _tokens.$radius-md; background: rgba(_tokens.$brand-coral, .1); color: _tokens.$brand-coral; font-size: 12px; }
  &__issue { margin-bottom: _tokens.$sp-4; padding: _tokens.$sp-4; border-radius: _tokens.$radius-md; background: rgba(_tokens.$brand-coral, .08); strong { color: _tokens.$brand-coral; font-size: 12px; } p { margin: _tokens.$sp-2 0; color: _tokens.$text-secondary; font-size: 12px; } }
  &__table { max-height: 260px; overflow-y: auto; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; }
  &__row { display: grid; grid-template-columns: 36px 1.4fr 1.2fr 1fr 48px 72px; align-items: center; gap: _tokens.$sp-2; padding: 7px _tokens.$sp-3; border-bottom: 1px solid _tokens.$border-color; font-size: 11px; &.is-absent { opacity: .45; background: _tokens.$bg-page; } }
  &__rank { color: _tokens.$brand-purple; }
  &__name { @include _mixins.ellipsis; }
  &__uid, &__damage { color: _tokens.$text-secondary; }
  &__note { margin-top: _tokens.$sp-2; color: _tokens.$text-muted; font-size: 11px; }
}
</style>
