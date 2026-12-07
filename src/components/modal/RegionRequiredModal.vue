<script setup lang="ts">
/**
 * 地区资料补录提示（弱验证，不拦截系统）。
 * 触发：登录后检测到本人档案未填写省 / 市 / 区县时提示一次。
 * 约束：可填、可不填；点右上角 × / 遮罩 / ESC / “稍后再说”均可关闭，
 * 关闭后不影响任何功能，后续可在个人中心补录。
 *
 * 下拉数据来自入库行政区元数据（/api/geo/regions → geoRegionTree），与地图/统计同源；
 * 选中即拿到 6 位 adcode 直写 region_code，不再靠离线树文本反查。
 * 使用原生 <select>：系统级渲染，不受 Modal 遮罩 / z-index / 内容区裁剪影响。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { Modal, message } from 'ant-design-vue'
import { getGeoRegionTree, adcodeOf, matchByText, namesOfCode, type GeoRegionNode } from '@/services/geoRegionTree'
import { getMyProfile } from '@/api/members'
import { updateMyRegion } from '@/api/profile'
import { useSession } from '@/stores/session'
import type { Member } from '@/types'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ (e: 'saved'): void; (e: 'close'): void }>()

const session = useSession()
const saving = ref(false)
const tree = ref<GeoRegionNode[]>([])

const form = reactive({ province: '', city: '', district: '' })
const provinces = computed(() => tree.value.map((node) => node.name))
const provinceNode = computed(() => tree.value.find((node) => node.name === form.province))
const cityNode = computed(() => provinceNode.value?.children?.find((node) => node.name === form.city))
const cities = computed(() => provinceNode.value?.children?.map((node) => node.name) ?? [])
const districts = computed(() => cityNode.value?.children?.map((node) => node.name) ?? [])

/** 已录入过的地区回填（校验失败重进时不丢失）；优先按 region_code 定位，兼容旧文本数据 */
onMounted(async () => {
  tree.value = await getGeoRegionTree()
  try {
    const me: Member = await getMyProfile()
    const byCode = namesOfCode(tree.value, me.regionCode ?? '')
    const byText = !byCode && me.province && me.city && me.district
      ? matchByText(tree.value, me.province, me.city, me.district)
      : null
    const matched = byCode ?? byText
    if (matched) Object.assign(form, matched)
  } catch { /* 取不到档案时保持空白，不影响补录 */ }
})

function onProvinceChange(): void {
  form.city = ''
  form.district = ''
}
function onCityChange(): void {
  form.district = ''
}

/** 关闭提示不是注销：仅收起弹窗，用户仍可正常使用系统 */
function onClose(): void {
  emit('close')
}

async function submit(): Promise<void> {
  if (saving.value) return
  const adcode = adcodeOf(tree.value, form.province, form.city, form.district)
  if (!adcode) {
    message.warning('请选择完整的省 / 市 / 区县')
    return
  }
  saving.value = true
  try {
    const result = await updateMyRegion(form.province, form.city, form.district, adcode)
    if (!result.ok) {
      message.error(result.message || '地区资料保存失败')
      return
    }
    emit('saved')
  } catch (error) {
    message.error((error as Error).message || '地区资料保存失败')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Modal
    :open="props.open"
    :closable="true"
    :mask-closable="true"
    :keyboard="true"
    :footer="null"
    :width="620"
    class="region-prompt"
    @cancel="onClose"
  >
    <div class="region-prompt__body">
      <div class="region-prompt__icon" aria-hidden="true">⌖</div>
      <h2>完善所在地区（选填）</h2>
      <p class="region-prompt__lead">
        地区信息仅用于地图展示与地区排名，不影响系统使用。可现在填写，也可稍后在个人中心补录。
      </p>
      <p class="region-prompt__account">
        当前账号：{{ session.account }}<span v-if="session.name"> · {{ session.name }}</span>
      </p>

      <div class="region-prompt__fields">
        <label>
          <span>省份</span>
          <select v-model="form.province" @change="onProvinceChange">
            <option value="">请选择省份</option>
            <option v-for="province in provinces" :key="province" :value="province">{{ province }}</option>
          </select>
        </label>
        <label>
          <span>城市</span>
          <select v-model="form.city" :disabled="!form.province" @change="onCityChange">
            <option value="">请选择城市</option>
            <option v-for="city in cities" :key="city" :value="city">{{ city }}</option>
          </select>
        </label>
        <label>
          <span>区县</span>
          <select v-model="form.district" :disabled="!form.city">
            <option value="">请选择区县</option>
            <option v-for="district in districts" :key="district" :value="district">{{ district }}</option>
          </select>
        </label>
      </div>

      <a-button type="primary" block size="large" :loading="saving" class="region-prompt__submit" @click="submit">
        保存地区资料
      </a-button>
      <button type="button" class="region-prompt__skip" @click="onClose">稍后再说，去个人中心补录</button>
      <p class="region-prompt__note">保存后仍可在个人中心随时修改。</p>
    </div>
  </Modal>
</template>

<style scoped lang="scss">
.region-prompt {
  &__body { padding: 8px 4px 4px; text-align: center; }
  &__icon {
    width: 48px; height: 48px; margin: 0 auto 12px; border-radius: 50%;
    display: grid; place-items: center; font-size: 26px; color: #fff;
    background: linear-gradient(135deg, #2f6fed, #5b8def);
  }
  h2 { margin: 0 0 8px; font-size: 22px; font-weight: 700; color: #1b2436; }
  &__lead { margin: 0 auto 10px; max-width: 480px; font-size: 14px; line-height: 1.7; color: #5a6478; }
  &__account { margin: 0 0 20px; font-size: 12px; color: #8b95a7; }
  &__fields {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 24px; text-align: left;
    label { display: flex; flex-direction: column; gap: 6px; font-size: 13px; color: #38445c; }
    select {
      width: 100%; height: 38px; padding: 0 8px; border: 1px solid #d9d9e3; border-radius: 8px;
      background: #fff; color: #1b2436; font-size: 13px; cursor: pointer; outline: none;
      &:focus { border-color: #6C4CF0; box-shadow: 0 0 0 2px rgba(108, 76, 240, .12); }
      &:disabled { background: #f5f5f8; color: #a6adba; cursor: not-allowed; }
    }
  }
  &__submit { height: 44px; }
  &__skip {
    margin: 14px auto 0; padding: 0; border: 0; background: transparent;
    font-size: 13px; color: #2f6fed; cursor: pointer; text-decoration: underline;
    &:hover { color: #1a52b8; }
  }
  &__note { margin: 12px 0 0; font-size: 12px; color: #9aa3b3; }
}
</style>
