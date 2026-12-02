<script setup lang="ts">
/** 成员空间 · 家族动态（画板 08 派生）：动态流 + 点赞评论 + 发布 */
import { computed, ref } from 'vue'
import { message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { getMemberByUid } from '@/constants/memberLookup'
import { commentMoment, likeMoment, publishMoment } from '@/services/content'

const demo = useDemo()
const session = useSession()
const draft = ref('')
const commentDraft = ref<Record<string, string>>({})
const openComments = ref<Record<string, boolean>>({})

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const sortedMoments = computed(() => [...demo.moments].sort((a, b) => b.time.localeCompare(a.time)))

function nameOf(memberId: string): string {
  return demo.members.find((item) => item.id === memberId)?.name
    ?? getMemberByUid(memberId)?.name
    ?? memberId
}
function avatarOf(memberId: string): string {
  return demo.members.find((item) => item.id === memberId)?.avatar ?? ''
}
async function publish(): Promise<void> {
  if (!me.value) { message.error('成员身份未登记'); return }
  if (await publishMoment(me.value.id, draft.value)) {
    message.success('动态已发布')
    draft.value = ''
  } else message.error('发布失败，请检查内容或权限')
}
async function like(id: string): Promise<void> {
  if (!await likeMoment(id)) message.error('点赞失败，请检查权限')
}
async function submitComment(id: string): Promise<void> {
  const text = commentDraft.value[id] ?? ''
  if (!me.value) { message.error('成员身份未登记'); return }
  if (await commentMoment(id, me.value.nameDisplay, text)) {
    commentDraft.value[id] = ''
    message.success('评论已发布')
  } else message.error('评论内容不能为空或无权评论')
}
</script>

<template>
  <main class="my-moments">
    <PageHeader title="家族动态" :subtitle="'家族成员的最新分享 · 点赞 / 评论 / 发布'" eyebrow="MOMENTS" />

    <section class="my-moments__kpis">
      <KpiCard label="动态总数" :value="demo.moments.length" tone="purple" />
      <KpiCard label="我的动态" :value="demo.moments.filter((m) => m.memberId === me?.id).length" tone="coral" />
      <KpiCard label="点赞合计" :value="demo.moments.reduce((sum, m) => sum + m.likes, 0)" tone="yellow" />
    </section>

    <section class="composer">
      <AvatarBubble :name="me?.nameDisplay ?? session.name ?? '成员'" :avatar="me?.avatar ?? session.avatar" :size="38" />
      <div class="composer__body">
        <textarea v-model="draft" rows="2" placeholder="分享家族新鲜事…" />
        <button type="button" :disabled="!draft.trim()" @click="publish">发布动态</button>
      </div>
    </section>

    <section class="feed">
      <article v-for="moment in sortedMoments" :key="moment.id" class="moment">
        <AvatarBubble :name="nameOf(moment.memberId)" :avatar="avatarOf(moment.memberId)" :size="38" />
        <div class="moment__body">
          <div class="moment__head"><strong>{{ nameOf(moment.memberId) }}</strong><span>{{ moment.time }}</span></div>
          <p class="moment__content">{{ moment.content }}</p>
          <div class="moment__actions">
            <button type="button" @click="like(moment.id)">♡ {{ moment.likes }}</button>
            <button type="button" @click="openComments[moment.id] = !openComments[moment.id]">💬 {{ moment.comments.length }}</button>
          </div>
          <div v-if="openComments[moment.id]" class="moment__comments">
            <p v-for="(comment, index) in moment.comments" :key="index"><strong>{{ comment.name }}：</strong>{{ comment.text }}</p>
            <div class="moment__comment-input">
              <input v-model="commentDraft[moment.id]" placeholder="写下评论…" @keyup.enter="submitComment(moment.id)" />
              <button type="button" @click="submitComment(moment.id)">发送</button>
            </div>
          </div>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.my-moments { &__kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-4; margin-bottom: _tokens.$sp-6; } }
.composer { @include _mixins.card; display: flex; gap: _tokens.$sp-3; padding: _tokens.$sp-4; margin-bottom: _tokens.$sp-4; &__body { flex: 1; textarea { width: 100%; padding: _tokens.$sp-2; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 13px; resize: vertical; } button { margin-top: _tokens.$sp-2; padding: 6px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; &:disabled { opacity: .45; cursor: not-allowed; } } } }
.feed { display: grid; gap: _tokens.$sp-4; }
.moment { @include _mixins.card; display: flex; gap: _tokens.$sp-3; padding: _tokens.$sp-4; &__body { flex: 1; min-width: 0; } &__head { @include _mixins.flex-between; strong { font-size: 13px; } span { color: _tokens.$text-muted; font-size: 10px; } } &__content { margin: _tokens.$sp-2 0; color: _tokens.$text-primary; font-size: 13px; line-height: 1.7; } &__actions { display: flex; gap: _tokens.$sp-4; button { color: _tokens.$text-secondary; font-size: 12px; &:hover { color: _tokens.$brand-purple; } } } &__comments { margin-top: _tokens.$sp-3; padding: _tokens.$sp-3; border-radius: _tokens.$radius-md; background: _tokens.$bg-page; p { font-size: 12px; color: _tokens.$text-secondary; padding: 2px 0; } } &__comment-input { @include _mixins.flex-center; gap: _tokens.$sp-2; margin-top: _tokens.$sp-2; input { flex: 1; padding: 6px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 12px; } button { color: _tokens.$brand-purple; font-size: 12px; } } }
@media (max-width: 1100px) { .my-moments__kpis { grid-template-columns: repeat(2, 1fr); } }
</style>
