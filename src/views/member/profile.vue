<script setup lang="ts">
/** 成员空间 · 个人资料（画板 22 派生）：资料展示 + 地区补录（省 / 市 / 区县三级） */
import { computed, reactive, watch } from 'vue'
import { message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import AvatarBubble from '@/components/AvatarBubble.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useDemo } from '@/stores/demo'
import { useSession } from '@/stores/session'
import { REGION_TREE } from '@/mock/region'
import { ROLE_LABEL } from '@/stores/session'
import { citiesOf, districtsOf, updateMyRegion } from '@/services/profile'

const demo = useDemo()
const session = useSession()

const me = computed(() => demo.members.find((item) => item.account === session.account)
  ?? demo.members.find((item) => item.account === '200116265'))

const form = reactive({ province: '', city: '', district: '' })
const provinces = REGION_TREE.map((item) => item.name)

watch(me, (member) => {
  form.province = member?.province ?? ''
  form.city = member?.city ?? ''
  form.district = member?.district ?? ''
}, { immediate: true })

const cities = computed(() => citiesOf(form.province).map((item) => item.name))
const districts = computed(() => districtsOf(form.province, form.city).map((item) => item.name))

function onProvinceChange(): void {
  form.city = ''
  form.district = ''
}
function onCityChange(): void {
  form.district = ''
}
function save(): void {
  if (!me.value) { message.error('成员身份未登记'); return }
  const result = updateMyRegion(me.value.id, form.province, form.city, form.district)
  message[result.ok ? 'success' : 'error'](result.message)
}
/** Excel 无职业 / 等级字段，统一显示「—」 */
function orDash(value: string | number | null): string {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}
</script>

<template>
  <main class="my-profile">
    <PageHeader title="个人资料" :subtitle="'账号信息与地区补录 · UID 全程字符串'" eyebrow="MY PROFILE" />

    <section class="profile-grid">
      <article class="profile-card">
        <div class="profile-card__head">
          <AvatarBubble :name="me?.name ?? '成员'" :size="64" />
          <div>
            <h2>{{ me?.name ?? '家族成员' }}</h2>
            <p>{{ me?.title || '家族成员' }} · {{ ROLE_LABEL[me?.role ?? 'member'] }}</p>
            <StatusTag :value="me?.status ?? 'active'" :label="me?.status === 'active' ? '在家族' : '已离开'" />
          </div>
        </div>
        <dl class="profile-card__list">
          <div><dt>UID（账号）</dt><dd class="font-number">{{ me?.account ?? '—' }}</dd></div>
          <div><dt>内部编号</dt><dd class="font-number">{{ me?.id ?? '—' }}</dd></div>
          <div><dt>职业（Excel 无此字段）</dt><dd>{{ orDash(me?.job ?? null) }}</dd></div>
          <div><dt>等级（Excel 无此字段）</dt><dd>{{ orDash(me?.level ?? null) }}</dd></div>
          <div><dt>家族队伍</dt><dd>{{ orDash(me?.team ?? null) }}</dd></div>
          <div><dt>加入时间</dt><dd>{{ me?.join ?? '—' }}</dd></div>
          <div><dt>挑战次数（Excel 真值）</dt><dd class="font-number">{{ me?.challengeCount ?? 0 }}</dd></div>
          <div>
            <dt>字段来源</dt>
            <dd>
              <StatusTag value="excel" label="UID/昵称/加入/挑战=Excel" tone="purple" />
              <StatusTag value="synthetic" label="职位/积分/地区=合成" tone="gray" />
            </dd>
          </div>
        </dl>
      </article>

      <article class="region-card">
        <h2>地区补录</h2>
        <p class="region-card__hint">原 Excel 无地区字段；请选择省 / 市 / 区县三级，数据来自内置离线地区树。</p>
        <div class="region-card__form">
          <label>省份
            <select v-model="form.province" @change="onProvinceChange">
              <option value="">请选择省份</option>
              <option v-for="province in provinces" :key="province" :value="province">{{ province }}</option>
            </select>
          </label>
          <label>城市
            <select v-model="form.city" :disabled="!form.province" @change="onCityChange">
              <option value="">请选择城市</option>
              <option v-for="city in cities" :key="city" :value="city">{{ city }}</option>
            </select>
          </label>
          <label>区县
            <select v-model="form.district" :disabled="!form.city">
              <option value="">请选择区县</option>
              <option v-for="district in districts" :key="district" :value="district">{{ district }}</option>
            </select>
          </label>
          <button type="button" class="region-card__save" @click="save">保存地区资料</button>
        </div>
        <div class="region-card__current">
          <p class="region-card__label">当前地区</p>
          <p>{{ [me?.province, me?.city, me?.district].filter(Boolean).join(' / ') || '—（尚未补录）' }}</p>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped lang="scss">
.profile-grid { display: grid; grid-template-columns: 1.2fr 1fr; gap: $sp-4; }
.profile-card, .region-card { @include card; padding: $sp-5; h2 { font-size: 16px; } }
.profile-card { &__head { @include flex-center; justify-content: flex-start; gap: $sp-4; padding-bottom: $sp-4; border-bottom: 1px solid $border-color; h2 { font-size: 18px; } p { margin: 2px 0 $sp-2; color: $text-secondary; font-size: 12px; } } &__list { margin-top: $sp-3; div { @include flex-between; gap: $sp-3; padding: $sp-2 0; border-bottom: 1px solid $border-color; } dt { color: $text-muted; font-size: 12px; } dd { color: $text-primary; font-size: 12px; text-align: right; @include flex-center; justify-content: flex-end; flex-wrap: wrap; gap: $sp-1; } } }
.region-card { &__hint { margin: $sp-2 0 $sp-4; color: $text-muted; font-size: 11px; line-height: 1.6; } &__form { display: grid; gap: $sp-3; label { display: grid; gap: $sp-1; font-size: 12px; color: $text-secondary; } select { padding: 8px 10px; border: 1px solid $border-color; border-radius: $radius-md; font-size: 12px; background: $card-white; &:disabled { opacity: .55; } } } &__save { margin-top: $sp-1; padding: 9px 16px; border-radius: $radius-md; background: $brand-purple; color: $text-inverse; font-size: 12px; } &__current { margin-top: $sp-4; padding: $sp-3; border-radius: $radius-md; background: $bg-page; } &__label { color: $text-muted; font-size: 11px; } &__current p:last-child { margin-top: $sp-1; font-size: 13px; } }
@media (max-width: 1100px) { .profile-grid { grid-template-columns: 1fr; } }
</style>
