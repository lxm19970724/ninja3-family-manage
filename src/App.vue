<script setup lang="ts">
import { ConfigProvider } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { useRouter } from 'vue-router'
import { antdTheme } from '@/theme/antd'
import RegionRequiredModal from '@/components/modal/RegionRequiredModal.vue'
import { homePathOf, isRegionRequired, markRegionCompleted, useSession } from '@/stores/session'
import { refreshDemo } from '@/stores/demo'

const router = useRouter()
const session = useSession()

/** 地区录入成功后：立即解除拦截、补加载业务数据并落到有权限的首页 */
async function onRegionSaved(): Promise<void> {
  markRegionCompleted()
  await refreshDemo(session.role)
  const target = homePathOf(session.role)
  if (router.currentRoute.value.path !== target) await router.replace(target)
}
</script>

<template>
  <ConfigProvider :locale="zhCN" :auto-insert-space-in-button="false" :theme="antdTheme">
    <router-view />
    <RegionRequiredModal :open="isRegionRequired()" @saved="onRegionSaved" />
  </ConfigProvider>
</template>
