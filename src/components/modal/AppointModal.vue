<!--
 * @Author: lixuming
 * @Date: 2026-11-24 15:23:05
 * @LastEditors: lixuming 1493311067@qq.com
 * @LastEditTime: 2026-12-02 15:45:37
 * @Description: 
 * @FilePath: \ninja3-family-manage\src\components\modal\AppointModal.vue
-->
<script setup lang="ts">
/** 统一身份设置弹窗：族长 / 副族长 / 长老 / 豪杰 / 精英 / 新锐 / 成员 是同一套互斥身份 */
import { computed, ref, watch } from 'vue'
import { Modal, Select } from 'ant-design-vue'

interface Quota { current: number; limit: number; full: boolean }
interface Props {
  open: boolean
  memberName: string
  identities: string[]
  /** 管理职位名额：key 为中文身份名（副族长/长老） */
  quotas?: Record<string, Quota>
  /** 当前成员的身份，用于允许「本人已是该角色」重复设置不受名额限制 */
  currentIdentity?: string
}
const props = defineProps<Props>()
const emit = defineEmits<{ confirm: [identity: string]; cancel: [] }>()

const selected = ref<string | undefined>(undefined)

function quotaOf(identity: string): Quota | undefined {
  return props.quotas?.[identity]
}

function isFull(identity: string): boolean {
  // 本人已是该身份时不受名额限制（重复设置不新增名额）
  if (identity === props.currentIdentity) return false
  return quotaOf(identity)?.full === true
}

function optionLabel(identity: string): string {
  const q = quotaOf(identity)
  if (!q || q.limit <= 0) return identity
  return `${identity}（${q.current}/${q.limit}${isFull(identity) ? '，已满' : ''}）`
}

const options = computed(() => props.identities.map((identity) => ({
  value: identity,
  label: optionLabel(identity),
  disabled: isFull(identity),
})))

watch(() => [props.open, props.identities, props.quotas] as const, ([open]) => {
  if (open) {
    // 默认选中第一个未达上限的身份
    selected.value = props.identities.find((identity) => !isFull(identity))
  }
}, { immediate: true })

function confirm(): void {
  if (!selected.value || isFull(selected.value)) return
  emit('confirm', selected.value)
}
</script>

<template>
  <Modal
    :open="open"
    title="设置家族身份"
    ok-text="确认设置"
    @ok="confirm"
    @cancel="emit('cancel')"
  >
    <div v-if="open" class="appoint">
      <p class="appoint__name">成员：<strong>{{ memberName }}</strong></p>
      <label class="appoint__field">身份
        <Select v-model:value="selected" :options="options" class="appoint__select" placeholder="选择身份" />
      </label>
      <div class="appoint__warning">
        <strong>说明</strong>
        <p>族长 / 副族长 / 长老拥有对应管理权限；豪杰 / 精锐为固定荣誉身份，不额外开放管理页面。该操作会记入成员变动并自动发布职位变更公告。</p>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.appoint {
  &__name { color: _tokens.$text-secondary; margin-bottom: _tokens.$sp-4; }
  &__field { display: block; font-size: 12px; color: _tokens.$text-secondary; }
  &__select { display: block; margin-top: _tokens.$sp-2; }
  &__warning { margin-top: _tokens.$sp-4; padding: _tokens.$sp-4; border-radius: _tokens.$radius-md; background: rgba(_tokens.$brand-coral, .08); strong { color: _tokens.$brand-coral; font-size: 12px; } p { margin-top: _tokens.$sp-2; color: _tokens.$text-secondary; font-size: 12px; line-height: 1.7; } }
}
</style>
