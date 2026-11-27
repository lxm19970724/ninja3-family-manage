<script setup lang="ts">
/** 演示专用角色切换：仅用于查看各角色菜单，不代表真实身份切换入口 */
import { computed } from 'vue'
import { Select } from 'ant-design-vue'
import type { Role } from '@/types'
import { ALL_ROLES, ROLE_LABEL, switchRole, useSession } from '@/stores/session'

interface Props { mini?: boolean }
const props = withDefaults(defineProps<Props>(), { mini: false })
const session = useSession()
const options = computed(() => ALL_ROLES.map((role) => ({ value: role, label: ROLE_LABEL[role] })))

function onChange(role: Role): void {
  switchRole(role)
}
</script>

<template>
  <div class="role-switcher" :class="{ 'role-switcher--mini': mini }">
    <span class="role-switcher__badge">演示专用</span>
    <Select
      :value="session.role"
      :options="options"
      size="small"
      :style="{ minWidth: mini ? '96px' : '132px' }"
      aria-label="切换演示角色"
      @change="(value) => { if (value !== undefined) onChange(String(value) as Role) }"
    />
  </div>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.role-switcher {
  display: flex;
  align-items: center;
  gap: _tokens.$sp-2;
  &__badge {
    font-size: 11px;
    color: _tokens.$brand-purple;
    background: rgba(_tokens.$brand-purple, .1);
    padding: 2px 6px;
    border-radius: _tokens.$radius-sm;
    white-space: nowrap;
  }
  &--mini &__badge { display: none; }
}
</style>
