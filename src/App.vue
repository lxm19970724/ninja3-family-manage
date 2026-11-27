<script setup lang="ts">
import { ConfigProvider } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import { antdTheme } from '@/theme/antd'
</script>

<template>
  <ConfigProvider :locale="zhCN" :auto-insert-space-in-button="false" :theme="antdTheme">
    <router-view />
  </ConfigProvider>
</template>
