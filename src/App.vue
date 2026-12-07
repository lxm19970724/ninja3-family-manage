<script setup lang="ts">
import { ConfigProvider } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { antdTheme } from '@/theme/antd'
import RegionPromptModal from '@/components/modal/RegionRequiredModal.vue'
import { closeRegionPrompt, markRegionPromptSaved, useSession } from '@/stores/session'
import { refreshDemo } from '@/stores/demo'

const session = useSession()

/** 地区补录保存成功：收起提示并刷新本人数据，不跳页、不阻断使用 */
async function onRegionSaved(): Promise<void> {
  markRegionPromptSaved()
  await refreshDemo(session.role)
}
</script>

<template>
  <ConfigProvider :locale="zhCN" :auto-insert-space-in-button="false" :theme="antdTheme">
    <router-view />
    <RegionPromptModal
      :open="session.regionPromptOpen"
      @saved="onRegionSaved"
      @close="closeRegionPrompt"
    />
  </ConfigProvider>
</template>
