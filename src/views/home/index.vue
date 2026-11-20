<script setup lang="ts">
/** 家族端 home：按登录角色重定向到对应工作台落地页 */
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { homePathOf, useSession } from '@/stores/session'

const router = useRouter()

onMounted(() => {
  const session = useSession()
  const target = homePathOf(session.role)
  router.replace(target === '/login' ? '/dashboard' : target)
})
</script>

<template>
  <main class="family-home">
    <p>正在进入工作台…</p>
  </main>
</template>

<style scoped lang="scss">
.family-home {
  @include flex-center;
  min-height: 100vh;
  color: $text-secondary;
}
</style>
