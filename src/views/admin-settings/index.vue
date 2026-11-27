<script setup lang="ts">
/** 管理员设置（画板 12 派生）：账号资料与安全设置 */
import { reactive, ref } from 'vue'
import { Input, Switch, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { useSession, can } from '@/stores/session'
import { hashUid } from '@/constants'

const demo = useDemo()
const session = useSession()
const twoFactor = ref(false)
const form = reactive({ name: demo.tenant.admin.name, contact: 'admin@xingyuan.example', timeout: 30 })

const initialPassword = `Xy@2026#${hashUid(demo.tenant.admin.account) % 10000}`

function save(): void {
  if (!can('admin-settings', session)) { message.error('当前角色无权修改管理员设置'); return }
  demo.tenant.admin.name = form.name
  message.success('管理员资料已保存（演示态）')
}

function resetPassword(): void {
  if (!can('admin-settings', session)) { message.error('当前角色无权重置密码'); return }
  message.success(`密码已重置：Xy@2026#${(hashUid(form.name + Date.now()) % 10000)}`)
}
</script>

<template>
  <main class="admin-settings">
    <PageHeader title="管理员设置" subtitle="租户级管理员账号资料与安全配置" eyebrow="ADMIN SETTINGS" />
    <section class="admin-settings__grid">
      <form class="admin-settings__panel" @submit.prevent="save">
        <h2>账号资料</h2>
        <label>管理员账号<Input :value="demo.tenant.admin.account" disabled /></label>
        <label>显示名称<Input v-model:value="form.name" /></label>
        <label>联系邮箱<Input v-model:value="form.contact" /></label>
        <label>会话超时（分钟）<Input v-model:value="form.timeout" type="number" /></label>
        <button type="submit" class="admin-settings__primary">保存资料</button>
      </form>

      <aside class="admin-settings__panel">
        <h2>安全设置</h2>
        <div class="admin-settings__row"><span>初始密码</span><strong class="font-number">{{ initialPassword }}</strong></div>
        <div class="admin-settings__row"><span>两步验证</span><Switch v-model:checked="twoFactor" /></div>
        <div class="admin-settings__row"><span>账号状态</span><StatusTag :value="demo.tenant.admin.status" :label="demo.tenant.admin.status === 'active' ? '启用' : '停用'" /></div>
        <button type="button" class="admin-settings__reset" @click="resetPassword">重置密码</button>
        <p class="admin-settings__note">密码与验证开关仅作前端演示，刷新后恢复初始态。</p>
      </aside>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.admin-settings {
  &__grid { display: grid; grid-template-columns: 1.1fr 1fr; gap: _tokens.$sp-4; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-6; h2 { font-family: _tokens.$font-title; font-size: 16px; margin-bottom: _tokens.$sp-4; } label { display: block; margin-bottom: _tokens.$sp-4; font-size: 12px; color: _tokens.$text-secondary; :deep(.ant-input) { display: block; margin-top: _tokens.$sp-2; } } }
  &__primary { padding: 9px 20px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 13px; }
  &__row { @include _mixins.flex-between; padding: _tokens.$sp-3 0; border-bottom: 1px solid _tokens.$border-color; font-size: 12px; color: _tokens.$text-secondary; }
  &__reset { margin-top: _tokens.$sp-4; padding: 8px 16px; border-radius: _tokens.$radius-md; background: rgba(_tokens.$color-danger, .1); color: _tokens.$color-danger; font-size: 12px; }
  &__note { margin-top: _tokens.$sp-4; color: _tokens.$text-muted; font-size: 11px; line-height: 1.7; }
}
</style>
