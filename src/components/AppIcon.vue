<script setup lang="ts">
/** 统一线性图标：菜单、面包屑与头部工具共用，颜色随 currentColor 继承。 */
withDefaults(defineProps<{ name: string; size?: number; stroke?: number }>(), {
  size: 18,
  stroke: 1.8,
})

const PATHS: Record<string, string> = {
  dashboard: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  team: 'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-2a4 4 0 0 0-3-3.87M16 2.13a4 4 0 0 1 0 7.75',
  wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7zM3 7V5a2 2 0 0 1 2-2h13M17 13h2',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  users: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  audit: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h6',
  key: 'M21 2l-9 9M15 7l4 4M11 11a5 5 0 1 1-7 7 5 5 0 0 1 7-7z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  chevron: 'M6 9l6 6 6-6',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  profile: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  spark: 'M12 2l2.4 6.6L21 6l-4 6 4 6-6.6-2.6L12 22l-2.4-6.6L3 18l4-6-4-6 6.6 2.6L12 2z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35',
  // —— 家族端扩展图标 ——
  plus: 'M12 5v14M5 12h14',
  setting: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1',
  swap: 'M7 7h13l-3-3M17 17H4l3 3',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z',
  gift: 'M4 11h16v10H4zM2 7h20v4H2zM12 7v14M12 7C9 7 7 6 7 4.5 7 3.5 8 3 9 3c2 0 3 4 3 4zM12 7c3 0 5-1 5-2.5 0-1-1-1.5-2-1.5-2 0-3 4-3 4z',
  notice: 'M3 11l16-6v14L3 13zM6 13v5a2 2 0 0 0 4 0v-3M20 9a3 3 0 0 1 0 6',
  map: 'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3zM9 3v15M15 6v15',
  mobile: 'M7 2h10v20H7zM11 18h2',
  // —— 忍者主题图标 ——
  shuriken: 'M12 2l3 7-3 3-3-3zM22 12l-7 3-3-3 3-3zM12 22l-3-7 3-3 3 3zM2 12l7-3 3 3-3 3zM12 10.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 1 0 0-3.2z',
  kunai: 'M14 3 10 9l2 2 4-6zM9 11l4 4-5 5-4-4zM5 16l3 3-3 2z',
  scroll: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 9h8M8 13h8M8 17h5',
  sword: 'M20 4l-8 8M18 2l4 4-3 3-4-4zM12 12l-8 8M3 21l3-3M9 15l-2-2',
}

const pathOf = (name: string): string => PATHS[name] ?? PATHS.dashboard!
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 24 24" fill="none" stroke="currentColor" :stroke-width="stroke"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path :d="pathOf(name)" />
  </svg>
</template>
