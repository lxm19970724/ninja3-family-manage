<script setup lang="ts">
/** 家族设置（画板 24 派生）：家族资料、称号管理、门槛与演示数据重置 */
import { computed, reactive, ref } from 'vue'
import { Input, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import { useDemo, resetDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { padId } from '@/mock/utils'

const demo = useDemo()
const session = useSession()
const resetOpen = ref(false)
const newTitle = ref('')
const form = reactive({ name: demo.tenant.name, leader: demo.tenant.leader, motto: demo.tenant.motto })

const canEdit = computed(() => can('settings', session))

function saveProfile(): void {
  if (!canEdit.value) { message.error('当前角色无权修改家族设置'); return }
  demo.tenant.name = form.name
  demo.tenant.leader = form.leader
  demo.tenant.motto = form.motto
  message.success('家族资料已保存')
}

function addTitle(): void {
  if (!canEdit.value || !newTitle.value.trim()) return
  demo.tenant.titles.push({
    id: padId('TT', demo.tenant.titles.length + 1, 2),
    name: newTitle.value.trim(),
    color: 'var(--brand-purple)',
    desc: '自定义称号',
  })
  newTitle.value = ''
  message.success('称号已添加')
}

function removeTitle(id: string): void {
  if (!canEdit.value) return
  const index = demo.tenant.titles.findIndex((title) => title.id === id)
  if (index >= 0) demo.tenant.titles.splice(index, 1)
}

function applyReset(): void {
  if (!canEdit.value) { message.error('当前角色无权重置'); return }
  resetDemo()
  Object.assign(form, { name: demo.tenant.name, leader: demo.tenant.leader, motto: demo.tenant.motto })
  resetOpen.value = false
  message.success('演示数据已重置为 schema 初始态')
}
</script>

<template>
  <main class="settings">
    <PageHeader title="家族设置" subtitle="家族资料、称号管理与演示数据" eyebrow="SETTINGS" />
    <section class="settings__grid">
      <form class="settings__panel" @submit.prevent="saveProfile">
        <h2>家族资料</h2>
        <label>家族名称<Input v-model:value="form.name" /></label>
        <label>族长<Input v-model:value="form.leader" /></label>
        <label>家族口号<Input v-model:value="form.motto" /></label>
        <button type="submit" class="settings__primary">保存资料</button>
      </form>

      <aside class="settings__panel">
        <h2>称号管理</h2>
        <div class="settings__titles">
          <div v-for="title in demo.tenant.titles" :key="title.id" class="settings__title">
            <StatusTag :value="title.name" :label="title.name" tone="purple" />
            <span>{{ title.desc }}</span>
            <button type="button" @click="removeTitle(title.id)">删除</button>
          </div>
        </div>
        <div class="settings__add">
          <input v-model="newTitle" placeholder="新称号名称" />
          <button type="button" @click="addTitle">添加</button>
        </div>
      </aside>
    </section>

    <section class="settings__panel settings__danger">
      <h2>重置演示数据</h2>
      <p>会清空本次会话中的任命、结算、审核、续费等全部临时修改，恢复到 100 人初始态。</p>
      <button type="button" class="settings__reset" @click="resetOpen = true">重置演示数据</button>
    </section>

    <ConfirmModal
      :open="resetOpen"
      title="确认重置家族演示数据？"
      content="所有临时修改将被丢弃，数据恢复到 schema 真值构造的初始态。"
      confirm-text="立即重置"
      danger
      @confirm="applyReset"
      @cancel="resetOpen = false"
    />
  </main>
</template>

<style scoped lang="scss">
.settings {
  &__grid { display: grid; grid-template-columns: 1.1fr 1fr; gap: $sp-4; margin-bottom: $sp-4; }
  &__panel { @include card; padding: $sp-6; h2 { font-family: $font-title; font-size: 16px; margin-bottom: $sp-4; } label { display: block; margin-bottom: $sp-4; font-size: 12px; color: $text-secondary; :deep(.ant-input) { display: block; margin-top: $sp-2; } } }
  &__primary { padding: 9px 20px; border-radius: $radius-md; background: $brand-purple; color: $text-inverse; font-size: 13px; }
  &__titles { display: grid; gap: $sp-2; }
  &__title { @include flex-between; gap: $sp-2; padding: $sp-2 0; border-bottom: 1px solid $border-color; span { flex: 1; color: $text-muted; font-size: 11px; } button { color: $color-danger; font-size: 11px; } }
  &__add { display: flex; gap: $sp-2; margin-top: $sp-4; input { flex: 1; padding: 7px 10px; border: 1px solid $border-color; border-radius: $radius-md; font-size: 12px; } button { padding: 7px 14px; border-radius: $radius-md; background: $brand-purple; color: $text-inverse; font-size: 12px; } }
  &__danger { border-left: 3px solid $color-danger; p { color: $text-secondary; font-size: 12px; margin-bottom: $sp-4; } }
  &__reset { padding: 8px 18px; border-radius: $radius-md; background: rgba($color-danger, .1); color: $color-danger; font-size: 12px; }
}
</style>
