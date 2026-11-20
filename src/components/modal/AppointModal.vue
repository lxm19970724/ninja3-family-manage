<script setup lang="ts">
/** 任命弹窗（画板 14）：候选人 + 权限交接提示 + 二次确认 */
import { computed, ref, watch } from 'vue'
import { Modal, Select } from 'ant-design-vue'
import type { FamilyRole, Member } from '@/types'
import { ROLE_LABEL } from '@/stores/session'

interface Props { open: boolean; member: Member | null; roles: FamilyRole[] }
const props = defineProps<Props>()
const emit = defineEmits<{ confirm: [role: FamilyRole]; cancel: [] }>()

const selected = ref<FamilyRole | undefined>(undefined)
const roleOptions = computed(() => props.roles.map((role) => ({ value: role, label: ROLE_LABEL[role] })))

watch(() => props.open, (open) => {
  if (open) selected.value = props.roles[0]
})

function confirm(): void {
  if (!selected.value) return
  emit('confirm', selected.value)
}
</script>

<template>
  <Modal
    :open="open"
    title="任命家族职位"
    ok-text="确认任命"
    @ok="confirm"
    @cancel="emit('cancel')"
  >
    <div v-if="member" class="appoint">
      <p class="appoint__name">候选人：<strong>{{ member.name }}</strong>（UID {{ member.account }}）</p>
      <label class="appoint__field">任命为
        <Select v-model:value="selected" :options="roleOptions" class="appoint__select" placeholder="选择职位" />
      </label>
      <div class="appoint__warning">
        <strong>权限交接提示</strong>
        <p>族长 / 副族长任命后拥有成员管理与战报结算权限；请确认候选人已知晓职责，此操作会记入成员变动并自动发布公告。</p>
      </div>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
.appoint {
  &__name { color: $text-secondary; margin-bottom: $sp-4; }
  &__field { display: block; font-size: 12px; color: $text-secondary; }
  &__select { display: block; margin-top: $sp-2; }
  &__warning { margin-top: $sp-4; padding: $sp-4; border-radius: $radius-md; background: rgba($brand-coral, .08); strong { color: $brand-coral; font-size: 12px; } p { margin-top: $sp-2; color: $text-secondary; font-size: 12px; line-height: 1.7; } }
}
</style>
