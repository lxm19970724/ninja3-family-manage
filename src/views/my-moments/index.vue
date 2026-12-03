<script setup lang="ts">
/** 成员空间 · 家族动态：朋友圈式图文发布（文本 + 最多 9 图）、九宫格浏览、点赞评论 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import KpiCard from '@/components/KpiCard.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { getMemberByUid } from '@/constants/memberLookup'
import { uploadMomentImage } from '@/api/content'
import { commentMoment, likeMoment, publishMoment } from '@/services/content'

const demo = useDemo()
const session = useSession()

const MAX_IMAGES = 9
const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

const draft = ref('')
const pendingImages = ref<string[]>([])
const uploading = ref(false)
const publishing = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const commentDraft = ref<Record<string, string>>({})
const openComments = ref<Record<string, boolean>>({})

/** 大图预览：images + 当前索引 */
const viewer = ref<{ images: string[]; index: number } | null>(null)

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))
const sortedMoments = computed(() => [...demo.moments].sort((a, b) => b.time.localeCompare(a.time)))
const totalImages = computed(() => demo.moments.reduce((sum, m) => sum + imagesOf(m).length, 0))

function imagesOf(moment: { images?: string[] }): string[] {
  return Array.isArray(moment.images) ? moment.images : []
}
function nameOf(memberId: string): string {
  return demo.members.find((item) => item.id === memberId)?.name
    ?? getMemberByUid(memberId)?.name
    ?? memberId
}
function avatarOf(memberId: string): string {
  return demo.members.find((item) => item.id === memberId)?.avatar ?? ''
}
function timeLabel(time: string): string {
  if (!time) return ''
  const normalized = time.replace('T', ' ')
  const [date = '', clock = ''] = normalized.split(' ')
  return date.length >= 10 ? `${date.slice(5)} ${clock.slice(0, 5)}` : normalized
}
function gridClass(count: number): string {
  if (count === 1) return 'is-single'
  if (count === 2) return 'is-two'
  if (count === 4) return 'is-four'
  return 'is-grid'
}

/** 选图后立即上传，成功后显示缩略图；失败的文件不影响其它文件 */
async function onPickImages(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return
  const room = MAX_IMAGES - pendingImages.value.length
  if (room <= 0) { message.warning('一条动态最多 9 张图片'); return }

  const selected = files.slice(0, room)
  if (files.length > room) message.warning(`最多 9 张，已保留前 ${room} 张`)
  uploading.value = true
  try {
    for (const file of selected) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        message.error(`${file.name}：仅支持 jpg / png / gif / webp`)
        continue
      }
      if (file.size > MAX_IMAGE_SIZE) {
        message.error(`${file.name}：图片不能超过 5MB`)
        continue
      }
      try {
        const { url } = await uploadMomentImage(file)
        pendingImages.value.push(url)
      } catch {
        message.error(`${file.name}：上传失败，请重试`)
      }
    }
  } finally {
    uploading.value = false
  }
}

function removeImage(index: number): void {
  pendingImages.value.splice(index, 1)
}

async function publish(): Promise<void> {
  if (uploading.value) { message.warning('图片还在上传中，请稍候'); return }
  if (!draft.value.trim() && pendingImages.value.length === 0) {
    message.warning('写点什么或添加图片再发布')
    return
  }
  publishing.value = true
  const ok = await publishMoment(draft.value, [...pendingImages.value])
  publishing.value = false
  if (ok) {
    draft.value = ''
    pendingImages.value = []
    message.success('动态已发布')
  } else {
    message.error('发布失败：请确认已登录且后端服务已重启（新增了图片接口）')
  }
}

async function like(id: string): Promise<void> {
  if (!await likeMoment(id)) message.error('点赞失败，请检查权限')
}
async function submitComment(id: string): Promise<void> {
  const text = commentDraft.value[id] ?? ''
  if (!text.trim()) { message.warning('评论内容不能为空'); return }
  if (await commentMoment(id, text)) {
    commentDraft.value[id] = ''
    message.success('评论已发布')
  } else message.error('评论失败，请检查内容或权限')
}

function openViewer(images: string[], index: number): void {
  viewer.value = { images, index }
}
function closeViewer(): void {
  viewer.value = null
}
function stepViewer(delta: number): void {
  if (!viewer.value) return
  const len = viewer.value.images.length
  viewer.value.index = (viewer.value.index + delta + len) % len
}
function onKeydown(event: KeyboardEvent): void {
  if (!viewer.value) return
  if (event.key === 'Escape') closeViewer()
  else if (event.key === 'ArrowLeft') stepViewer(-1)
  else if (event.key === 'ArrowRight') stepViewer(1)
}

watch(viewer, (value) => {
  document.body.style.overflow = value ? 'hidden' : ''
})
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <main class="my-moments">
    <PageHeader title="家族动态" subtitle="分享家族新鲜事 · 支持图片与文字" eyebrow="MOMENTS" compact />

    <!-- 朋友圈式封面 -->
    <section class="moments-cover">
      <div class="moments-cover__texture" aria-hidden="true"></div>
      <div class="moments-cover__text">
        <p>FAMILY MOMENTS</p>
        <h2>{{ session.familyName || '家族' }} · 家族圈</h2>
        <span>把每一个值得记住的瞬间，留在这里</span>
      </div>
      <div class="moments-cover__me">
        <AvatarBubble :name="me?.nameDisplay ?? session.name ?? '成员'" :avatar="me?.avatar ?? session.avatar" :size="62" />
      </div>
    </section>

    <section class="my-moments__kpis">
      <KpiCard label="动态总数" :value="demo.moments.length" tone="purple" />
      <KpiCard label="我的动态" :value="demo.moments.filter((m) => m.memberId === me?.id).length" tone="coral" />
      <KpiCard label="图片数量" :value="totalImages" tone="yellow" />
      <KpiCard label="点赞合计" :value="demo.moments.reduce((sum, m) => sum + m.likes, 0)" tone="success" />
    </section>

    <!-- 发布器 -->
    <section class="composer">
      <AvatarBubble :name="me?.nameDisplay ?? session.name ?? '成员'" :avatar="me?.avatar ?? session.avatar" :size="42" />
      <div class="composer__body">
        <textarea v-model="draft" rows="3" placeholder="这一刻的想法…" :disabled="publishing" />
        <div v-if="pendingImages.length" class="composer__images">
          <div v-for="(url, index) in pendingImages" :key="url + index" class="composer__thumb">
            <img :src="url" :alt="`待发布图片 ${index + 1}`" />
            <button type="button" aria-label="移除图片" @click="removeImage(index)">×</button>
          </div>
        </div>
        <div class="composer__footer">
          <div class="composer__tools">
            <input ref="fileInput" type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp" class="composer__file" @change="onPickImages" />
            <button type="button" class="composer__tool" :disabled="uploading || pendingImages.length >= MAX_IMAGES" @click="fileInput?.click()">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <path d="M21 15l-5-5L5 21" />
              </svg>
              <span>{{ uploading ? '上传中…' : `添加图片 ${pendingImages.length}/${MAX_IMAGES}` }}</span>
            </button>
            <span class="composer__hint">单张不超过 5MB</span>
          </div>
          <button type="button" class="composer__publish" :disabled="publishing || uploading" @click="publish">
            {{ publishing ? '发布中…' : '发布动态' }}
          </button>
        </div>
      </div>
    </section>

    <!-- 动态流 -->
    <section class="feed">
      <article v-for="moment in sortedMoments" :key="moment.id" class="moment">
        <AvatarBubble :name="nameOf(moment.memberId)" :avatar="avatarOf(moment.memberId)" :size="42" />
        <div class="moment__body">
          <div class="moment__head">
            <strong>{{ nameOf(moment.memberId) }}</strong>
            <span>{{ timeLabel(moment.time) }}</span>
          </div>
          <p v-if="moment.content" class="moment__content">{{ moment.content }}</p>
          <div v-if="imagesOf(moment).length" class="moment__images" :class="gridClass(imagesOf(moment).length)">
            <img
              v-for="(url, index) in imagesOf(moment)"
              :key="url + index"
              :src="url"
              :alt="`${nameOf(moment.memberId)} 的图片 ${index + 1}`"
              loading="lazy"
              @click="openViewer(imagesOf(moment), index)"
            />
          </div>
          <div class="moment__actions">
            <button type="button" @click="like(moment.id)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 00-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 000-7.8z" />
              </svg>
              <span>{{ moment.likes || '赞' }}</span>
            </button>
            <button type="button" @click="openComments[moment.id] = !openComments[moment.id]">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M21 11.5a8.4 8.4 0 01-9 8.4 9.3 9.3 0 01-3.5-.7L3 21l1.8-5.2A8.4 8.4 0 0112 3.1a8.4 8.4 0 019 8.4z" />
              </svg>
              <span>{{ moment.comments.length || '评论' }}</span>
            </button>
          </div>
          <div v-if="openComments[moment.id]" class="moment__comments">
            <p v-for="(comment, index) in moment.comments" :key="index">
              <strong>{{ comment.name }}：</strong>{{ comment.text }}
            </p>
            <p v-if="!moment.comments.length" class="moment__comments-empty">还没有评论，来说第一句吧</p>
            <div class="moment__comment-input">
              <input v-model="commentDraft[moment.id]" placeholder="写下评论…" @keyup.enter="submitComment(moment.id)" />
              <button type="button" @click="submitComment(moment.id)">发送</button>
            </div>
          </div>
        </div>
      </article>
      <p v-if="!sortedMoments.length" class="feed__empty">还没有动态，来发布第一条吧</p>
    </section>

    <!-- 大图预览 -->
    <div v-if="viewer" class="viewer" role="dialog" aria-modal="true" aria-label="图片预览" @click.self="closeViewer">
      <button type="button" class="viewer__close" aria-label="关闭预览" @click="closeViewer">×</button>
      <button v-if="viewer.images.length > 1" type="button" class="viewer__nav viewer__nav--prev" aria-label="上一张" @click="stepViewer(-1)">‹</button>
      <img class="viewer__img" :src="viewer.images[viewer.index]" alt="动态图片预览" />
      <button v-if="viewer.images.length > 1" type="button" class="viewer__nav viewer__nav--next" aria-label="下一张" @click="stepViewer(1)">›</button>
      <p class="viewer__counter">{{ viewer.index + 1 }} / {{ viewer.images.length }}</p>
    </div>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;

.my-moments {
  &__kpis {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: _tokens.$sp-4;
    margin-bottom: _tokens.$sp-6;
  }
}

// —— 封面 ——
.moments-cover {
  @include _mixins.card;
  position: relative;
  height: 148px;
  margin-bottom: _tokens.$sp-5;
  overflow: hidden;
  background: linear-gradient(120deg, rgba(_tokens.$brand-purple, .94), rgba(_tokens.$brand-purple, .72) 48%, rgba(_tokens.$brand-coral, .78));

  &__texture {
    position: absolute;
    inset: 0;
    opacity: .5;
    background:
      radial-gradient(ellipse 55% 130% at 12% 130%, rgba(255, 255, 255, .28), transparent 70%),
      radial-gradient(ellipse 42% 100% at 34% 130%, rgba(255, 255, 255, .2), transparent 72%),
      radial-gradient(ellipse 38% 90% at 62% 140%, rgba(255, 255, 255, .16), transparent 74%),
      repeating-linear-gradient(115deg, transparent 0 28px, rgba(255, 255, 255, .05) 28px 29px);
  }

  &__text {
    position: absolute;
    left: _tokens.$sp-8;
    top: 50%;
    transform: translateY(-50%);
    color: _tokens.$text-inverse;

    p {
      font-family: _tokens.$font-number;
      font-size: 11px;
      letter-spacing: .22em;
      opacity: .78;
      margin-bottom: _tokens.$sp-1;
    }
    h2 {
      font-family: _tokens.$font-title;
      font-size: 24px;
      font-weight: 600;
      letter-spacing: .04em;
    }
    span {
      display: block;
      margin-top: _tokens.$sp-2;
      font-size: 12px;
      opacity: .82;
    }
  }

  &__me {
    position: absolute;
    right: _tokens.$sp-8;
    bottom: -18px;
    padding: 4px;
    border-radius: 50%;
    background: _tokens.$card-white;
    box-shadow: _tokens.$shadow-card;
  }
}

// —— 发布器 ——
.composer {
  @include _mixins.card;
  display: flex;
  gap: _tokens.$sp-3;
  padding: _tokens.$sp-5;
  margin-bottom: _tokens.$sp-5;

  &__body { flex: 1; min-width: 0; }

  textarea {
    width: 100%;
    padding: _tokens.$sp-2 0;
    border: 0;
    outline: 0;
    resize: vertical;
    min-height: 76px;
    color: _tokens.$text-primary;
    font-family: _tokens.$font-body;
    font-size: 14px;
    line-height: 1.7;
    background: transparent;
    &::placeholder { color: _tokens.$text-muted; }
  }

  &__images {
    display: flex;
    flex-wrap: wrap;
    gap: _tokens.$sp-2;
    margin: _tokens.$sp-2 0;
  }

  &__thumb {
    position: relative;
    width: 76px;
    height: 76px;
    border-radius: _tokens.$radius-sm;
    overflow: hidden;

    img { width: 100%; height: 100%; object-fit: cover; display: block; }
    button {
      position: absolute;
      top: 2px;
      right: 2px;
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: rgba(0, 0, 0, .62);
      color: #fff;
      font-size: 15px;
      line-height: 1;
      @include _mixins.focus-ring;
    }
  }

  &__footer {
    @include _mixins.flex-between;
    gap: _tokens.$sp-3;
    padding-top: _tokens.$sp-3;
    border-top: 1px solid _tokens.$border-color;
  }

  &__tools { display: flex; align-items: center; gap: _tokens.$sp-2; flex-wrap: wrap; }
  &__file { display: none; }

  &__tool {
    @include _mixins.flex-center;
    gap: 6px;
    padding: 7px 12px;
    border: 1px solid _tokens.$border-color;
    border-radius: _tokens.$radius-pill;
    color: _tokens.$text-secondary;
    font-size: 12px;
    transition: all .18s ease;
    @include _mixins.focus-ring;

    svg { width: 16px; height: 16px; }
    &:hover:not(:disabled) { color: _tokens.$brand-purple; border-color: rgba(_tokens.$brand-purple, .4); background: rgba(_tokens.$brand-purple, .05); }
    &:disabled { opacity: .45; cursor: not-allowed; }
  }

  &__hint { color: _tokens.$text-muted; font-size: 11px; }

  &__publish {
    padding: 9px 22px;
    border-radius: _tokens.$radius-pill;
    background: _tokens.$brand-purple;
    color: _tokens.$text-inverse;
    font-size: 13px;
    font-weight: 600;
    transition: opacity .18s ease, transform .18s ease;
    @include _mixins.focus-ring;

    &:hover:not(:disabled) { transform: translateY(-1px); }
    &:disabled { opacity: .5; cursor: not-allowed; }
  }
}

// —— 动态流 ——
.feed { display: grid; gap: _tokens.$sp-4; &__empty { text-align: center; padding: _tokens.$sp-10; color: _tokens.$text-muted; font-size: 13px; } }

.moment {
  @include _mixins.card;
  display: flex;
  gap: _tokens.$sp-3;
  padding: _tokens.$sp-5;

  &__body { flex: 1; min-width: 0; }

  &__head {
    @include _mixins.flex-between;
    strong { font-family: _tokens.$font-title; font-size: 15px; color: _tokens.$text-primary; }
    span { color: _tokens.$text-muted; font-family: _tokens.$font-number; font-size: 11px; }
  }

  &__content {
    margin: _tokens.$sp-2 0 0;
    color: _tokens.$text-primary;
    font-size: 14px;
    line-height: 1.75;
    white-space: pre-wrap;
    word-break: break-word;
  }

  &__images {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 5px;
    max-width: 420px;
    margin-top: _tokens.$sp-3;

    &.is-single { grid-template-columns: minmax(0, 240px); }
    &.is-two { grid-template-columns: repeat(2, minmax(0, 160px)); }
    &.is-four { grid-template-columns: repeat(2, minmax(0, 150px)); }

    img {
      display: block;
      width: 100%;
      aspect-ratio: 1;
      object-fit: cover;
      border-radius: _tokens.$radius-sm;
      cursor: zoom-in;
      transition: filter .18s ease;
      &:hover { filter: brightness(.94); }
    }
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: _tokens.$sp-2;
    margin-top: _tokens.$sp-3;

    button {
      @include _mixins.flex-center;
      gap: 5px;
      padding: 5px 12px;
      border-radius: _tokens.$radius-pill;
      background: _tokens.$bg-page;
      color: _tokens.$text-secondary;
      font-size: 12px;
      transition: all .18s ease;
      @include _mixins.focus-ring;

      svg { width: 15px; height: 15px; }
      &:hover { color: _tokens.$brand-purple; background: rgba(_tokens.$brand-purple, .07); }
    }
  }

  &__comments {
    margin-top: _tokens.$sp-3;
    padding: _tokens.$sp-3;
    border-radius: _tokens.$radius-md;
    background: _tokens.$bg-page;

    p { font-size: 12px; color: _tokens.$text-secondary; line-height: 1.7; padding: 2px 0; }
    strong { color: _tokens.$brand-purple; font-weight: 600; }
    &-empty { color: _tokens.$text-muted; }
  }

  &__comment-input {
    @include _mixins.flex-center;
    gap: _tokens.$sp-2;
    margin-top: _tokens.$sp-2;

    input {
      flex: 1;
      min-width: 0;
      padding: 7px 11px;
      border: 1px solid _tokens.$border-color;
      border-radius: _tokens.$radius-pill;
      background: _tokens.$card-white;
      font-size: 12px;
      outline: 0;
      &:focus { border-color: rgba(_tokens.$brand-purple, .5); }
    }
    button { color: _tokens.$brand-purple; font-size: 12px; font-weight: 600; }
  }
}

// —— 大图预览 ——
.viewer {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, .92);

  &__img { max-width: 88vw; max-height: 84vh; object-fit: contain; }

  &__close {
    position: absolute;
    top: _tokens.$sp-5;
    right: _tokens.$sp-6;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    color: #fff;
    font-size: 26px;
    line-height: 1;
    background: rgba(255, 255, 255, .12);
    @include _mixins.focus-ring;
  }

  &__nav {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 42px;
    height: 42px;
    border-radius: 50%;
    color: #fff;
    font-size: 30px;
    line-height: 1;
    background: rgba(255, 255, 255, .12);
    @include _mixins.focus-ring;
    &--prev { left: _tokens.$sp-6; }
    &--next { right: _tokens.$sp-6; }
  }

  &__counter {
    position: absolute;
    bottom: _tokens.$sp-6;
    color: rgba(255, 255, 255, .75);
    font-family: _tokens.$font-number;
    font-size: 12px;
    letter-spacing: .1em;
  }
}

@media (max-width: 1100px) {
  .my-moments__kpis { grid-template-columns: repeat(2, 1fr); }
}
@media (max-width: 640px) {
  .moments-cover {
    height: 124px;
    &__text { left: _tokens.$sp-4; h2 { font-size: 19px; } span { font-size: 11px; } }
    &__me { right: _tokens.$sp-4; }
  }
  .composer { padding: _tokens.$sp-4; &__hint { display: none; } }
  .moment { padding: _tokens.$sp-4; }
  .viewer {
    &__nav { width: 34px; height: 34px; font-size: 24px; &--prev { left: _tokens.$sp-2; } &--next { right: _tokens.$sp-2; } }
  }
}
</style>
