<<<<<<< HEAD
<script setup lang="ts">
/** 公告与动态（画板 08）：发布、置顶、动态审核、发布趋势与重大变更自动公告 */
import { computed, reactive, ref } from 'vue'
import { Tabs, TabPane, Switch, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import BarChart from '@/components/BarChart.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import { useDemo } from '@/stores/demo'
import { autoAnnounce, publishAnnouncement, reviewMoment, togglePinned } from '@/services/content'
import { getMemberByUid } from '@/constants/memberLookup'

const demo = useDemo()
const tab = ref('notice')
const form = reactive({ title: '', content: '', pinned: false })

const trend = computed(() => Array.from({ length: 7 }, (_, index) => {
  const day = String(8 + index).padStart(2, '0')
  return { label: `11-${day}`, value: demo.announcements.filter((item) => item.publishedAt.slice(8, 10) === day).length }
}))

async function publish(): Promise<void> {
  if (!form.title.trim()) { message.warning('请填写公告标题'); return }
  if (await publishAnnouncement(form.title.trim(), form.content, form.pinned)) {
    message.success('公告已发布')
    form.title = ''
    form.content = ''
    form.pinned = false
  } else message.error('当前角色无权发布公告')
}

async function pin(id: string): Promise<void> {
  const item = demo.announcements.find((a) => a.id === id)
  if (item && await togglePinned(id, !item.pinned)) message.success('置顶状态已更新')
  else message.error('当前角色无权置顶公告')
}

async function moderate(id: string, approve: boolean): Promise<void> {
  if (await reviewMoment(id, approve)) message.success(approve ? '动态已通过' : '动态已隐藏')
  else message.error('当前角色无权审核动态')
}

async function demoAutoAnnounce(): Promise<void> {
  await autoAnnounce('重大变更示例', '由管理员手动触发的自动公告演示，正式流程由任命/结算服务自动调用。')
  message.success('已生成一条自动公告')
}
</script>

<template>
  <main class="content">
    <PageHeader title="公告与动态" subtitle="公告发布、动态审核与发布趋势" eyebrow="CONTENT">
      <template #actions>
        <button type="button" class="content__btn" @click="demoAutoAnnounce">生成重大变更公告</button>
      </template>
    </PageHeader>

    <section class="content__panel">
      <Tabs v-model:activeKey="tab">
        <TabPane key="notice" tab="公告管理">
          <form class="content__form" @submit.prevent="publish">
            <input v-model="form.title" class="content__input" placeholder="公告标题" />
            <input v-model="form.content" class="content__input" placeholder="公告内容" />
            <label class="content__pin">置顶 <Switch v-model:checked="form.pinned" /></label>
            <button type="submit" class="content__btn">发布公告</button>
          </form>
          <div class="content__list">
            <article v-for="item in demo.announcements" :key="item.id" class="content__item">
              <div>
                <strong>{{ item.title }}</strong>
                <StatusTag v-if="item.auto" value="auto" label="重大变更自动公告" tone="purple" />
                <StatusTag v-else :value="item.status" :label="item.status === 'published' ? '已发布' : '草稿'" :tone="item.status === 'published' ? 'green' : 'gray'" />
              </div>
              <p>{{ item.content }}</p>
              <div class="content__meta">
                <span>{{ item.publisher }} · {{ item.publishedAt || '未发布' }}</span>
                <button type="button" @click="pin(item.id)">{{ item.pinned ? '取消置顶' : '置顶' }}</button>
              </div>
            </article>
          </div>
        </TabPane>

        <TabPane key="moment" tab="动态审核">
          <article v-for="moment in demo.moments" :key="moment.id" class="content__item">
            <div class="content__moment-head">
              <AvatarBubble :name="getMemberByUid(moment.memberId)?.nameDisplay ?? moment.memberId" :size="26" />
              <strong>{{ getMemberByUid(moment.memberId)?.nameDisplay ?? moment.memberId }}</strong>
              <span>{{ moment.time }}</span>
            </div>
            <p v-if="moment.content">{{ moment.content }}</p>
            <div v-if="moment.images?.length" class="content__moment-images">
              <img v-for="(url, index) in moment.images" :key="url + index" :src="url" :alt="`动态图片 ${index + 1}`" />
            </div>
            <div class="content__meta">
              <span>♡ {{ moment.likes }} · 评论 {{ moment.comments.length }}</span>
              <button type="button" @click="moderate(moment.id, true)">通过</button>
              <button type="button" @click="moderate(moment.id, false)">隐藏</button>
            </div>
          </article>
        </TabPane>

        <TabPane key="trend" tab="发布趋势">
          <BarChart :items="trend" color="var(--brand-coral)" :height="160" />
          <p class="content__note">按公告发布时间统计近 7 日；数据来自 useDemo() 内存态。</p>
        </TabPane>
      </Tabs>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.content {
  &__btn { padding: 8px 14px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; }
  &__form { display: flex; gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-4; flex-wrap: wrap; }
  &__input { flex: 1; min-width: 180px; padding: 7px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 12px; }
  &__pin { @include _mixins.flex-center; gap: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; }
  &__list { display: grid; gap: _tokens.$sp-3; }
  &__item { padding: _tokens.$sp-4; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; > div:first-child { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; } p { margin: _tokens.$sp-2 0; color: _tokens.$text-secondary; font-size: 12px; line-height: 1.7; } }
  &__meta { @include _mixins.flex-between; font-size: 11px; color: _tokens.$text-muted; button { color: _tokens.$brand-purple; } }
  &__moment-head { @include _mixins.flex-center; justify-content: flex-start !important; gap: _tokens.$sp-2; strong { font-size: 12px; } span { color: _tokens.$text-muted; font-size: 10px; } }
  &__moment-images { display: flex; flex-wrap: wrap; gap: _tokens.$sp-2; margin: _tokens.$sp-2 0; img { width: 64px; height: 64px; object-fit: cover; border-radius: _tokens.$radius-sm; border: 1px solid _tokens.$border-color; } }
  &__note { margin-top: _tokens.$sp-4; color: _tokens.$text-muted; font-size: 11px; }
}
</style>
=======
<script setup lang="ts">
/** 公告与动态（画板 08）：发布、置顶、动态审核、发布趋势与重大变更自动公告 */
import { computed, reactive, ref } from 'vue'
import { Tabs, TabPane, Switch, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import BarChart from '@/components/BarChart.vue'
import StatusTag from '@/components/StatusTag.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import { useDemo } from '@/stores/demo'
import { autoAnnounce, publishAnnouncement, reviewMoment, togglePinned } from '@/services/content'
import { getMemberByUid } from '@/constants/memberLookup'

const demo = useDemo()
const tab = ref('notice')
const form = reactive({ title: '', content: '', pinned: false })

const trend = computed(() => Array.from({ length: 7 }, (_, index) => {
  const day = String(8 + index).padStart(2, '0')
  return { label: `11-${day}`, value: demo.announcements.filter((item) => item.publishedAt.slice(8, 10) === day).length }
}))

async function publish(): Promise<void> {
  if (!form.title.trim()) { message.warning('请填写公告标题'); return }
  if (await publishAnnouncement(form.title.trim(), form.content, form.pinned)) {
    message.success('公告已发布')
    form.title = ''
    form.content = ''
    form.pinned = false
  } else message.error('当前角色无权发布公告')
}

async function pin(id: string): Promise<void> {
  const item = demo.announcements.find((a) => a.id === id)
  if (item && await togglePinned(id, !item.pinned)) message.success('置顶状态已更新')
  else message.error('当前角色无权置顶公告')
}

async function moderate(id: string, approve: boolean): Promise<void> {
  if (await reviewMoment(id, approve)) message.success(approve ? '动态已通过' : '动态已隐藏')
  else message.error('当前角色无权审核动态')
}

async function demoAutoAnnounce(): Promise<void> {
  await autoAnnounce('重大变更示例', '由管理员手动触发的自动公告演示，正式流程由任命/结算服务自动调用。')
  message.success('已生成一条自动公告')
}
</script>

<template>
  <main class="content">
    <PageHeader title="公告与动态" subtitle="公告发布、动态审核与发布趋势" eyebrow="CONTENT">
      <template #actions>
        <button type="button" class="content__btn" @click="demoAutoAnnounce">生成重大变更公告</button>
      </template>
    </PageHeader>

    <section class="content__panel">
      <Tabs v-model:activeKey="tab">
        <TabPane key="notice" tab="公告管理">
          <form class="content__form" @submit.prevent="publish">
            <input v-model="form.title" class="content__input" placeholder="公告标题" />
            <input v-model="form.content" class="content__input" placeholder="公告内容" />
            <label class="content__pin">置顶 <Switch v-model:checked="form.pinned" /></label>
            <button type="submit" class="content__btn">发布公告</button>
          </form>
          <div class="content__list">
            <article v-for="item in demo.announcements" :key="item.id" class="content__item">
              <div>
                <strong>{{ item.title }}</strong>
                <StatusTag v-if="item.auto" value="auto" label="重大变更自动公告" tone="purple" />
                <StatusTag v-else :value="item.status" :label="item.status === 'published' ? '已发布' : '草稿'" :tone="item.status === 'published' ? 'green' : 'gray'" />
              </div>
              <p>{{ item.content }}</p>
              <div class="content__meta">
                <span>{{ item.publisher }} · {{ item.publishedAt || '未发布' }}</span>
                <button type="button" @click="pin(item.id)">{{ item.pinned ? '取消置顶' : '置顶' }}</button>
              </div>
            </article>
          </div>
        </TabPane>

        <TabPane key="moment" tab="动态审核">
          <article v-for="moment in demo.moments" :key="moment.id" class="content__item">
            <div class="content__moment-head">
              <AvatarBubble :name="getMemberByUid(moment.memberId)?.nameDisplay ?? moment.memberId" :size="26" />
              <strong>{{ getMemberByUid(moment.memberId)?.nameDisplay ?? moment.memberId }}</strong>
              <span>{{ moment.time }}</span>
            </div>
            <p v-if="moment.content">{{ moment.content }}</p>
            <div v-if="moment.images?.length" class="content__moment-images">
              <img v-for="(url, index) in moment.images" :key="url + index" :src="url" :alt="`动态图片 ${index + 1}`" />
            </div>
            <div class="content__meta">
              <span>♡ {{ moment.likes }} · 评论 {{ moment.comments.length }}</span>
              <button type="button" @click="moderate(moment.id, true)">通过</button>
              <button type="button" @click="moderate(moment.id, false)">隐藏</button>
            </div>
          </article>
        </TabPane>

        <TabPane key="trend" tab="发布趋势">
          <BarChart :items="trend" color="var(--brand-coral)" :height="160" />
          <p class="content__note">按公告发布时间统计近 7 日；数据来自 useDemo() 内存态。</p>
        </TabPane>
      </Tabs>
    </section>
  </main>
</template>

<style scoped lang="scss">

@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.content {
  &__btn { padding: 8px 14px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; }
  &__form { display: flex; gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-4; flex-wrap: wrap; }
  &__input { flex: 1; min-width: 180px; padding: 7px 10px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; font-size: 12px; }
  &__pin { @include _mixins.flex-center; gap: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; }
  &__list { display: grid; gap: _tokens.$sp-3; }
  &__item { padding: _tokens.$sp-4; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; > div:first-child { @include _mixins.flex-center; justify-content: flex-start; gap: _tokens.$sp-2; } p { margin: _tokens.$sp-2 0; color: _tokens.$text-secondary; font-size: 12px; line-height: 1.7; } }
  &__meta { @include _mixins.flex-between; font-size: 11px; color: _tokens.$text-muted; button { color: _tokens.$brand-purple; } }
  &__moment-head { @include _mixins.flex-center; justify-content: flex-start !important; gap: _tokens.$sp-2; strong { font-size: 12px; } span { color: _tokens.$text-muted; font-size: 10px; } }
  &__moment-images { display: flex; flex-wrap: wrap; gap: _tokens.$sp-2; margin: _tokens.$sp-2 0; img { width: 64px; height: 64px; object-fit: cover; border-radius: _tokens.$radius-sm; border: 1px solid _tokens.$border-color; } }
  &__note { margin-top: _tokens.$sp-4; color: _tokens.$text-muted; font-size: 11px; }
}
</style>
>>>>>>> e2e07b26207a1e52bee349957622245eb21488bf
