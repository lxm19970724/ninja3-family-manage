<script setup lang="ts">
/** 积分规则：名次区间 / 伤害门槛 / 出勤 + 加分项配置（由家族管理配置） */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { Input, InputNumber, Modal, message } from 'ant-design-vue'
import PageHeader from '@/components/PageHeader.vue'
import StatusTag from '@/components/StatusTag.vue'
import { useRoute } from 'vue-router'
import { useDemo } from '@/stores/demo'
import { can, useSession } from '@/stores/session'
import { toggleRule, saveRRule, removeRule } from '@/services/points'
import { loadManageItems, saveItem, removeItem } from '@/services/pointApply'
import { loadDeductItems, saveDeductItem, removeDeductItem } from '@/services/pointDeduct'
import type { PointApplyItem, PointDeductItem, PointRule } from '@/types'
import { formatDamage } from '@/utils/formatNumber'
import type { PointRulePayload } from '@/api/points'

const demo = useDemo()
const session = useSession()
const canManage = computed(() => can('rules', session))

/** 从积分详情点击规则名跳转过来时，自动滚动并高亮对应规则卡片 */
const route = useRoute()
const focusedRuleId = ref(String(route.query.focus ?? ''))
watch(() => route.query.focus, (value) => { focusedRuleId.value = String(value ?? '') })
watch([focusedRuleId, () => demo.tenant.rules], async ([id]) => {
  if (!id) return
  await nextTick()
  document.querySelector(`[data-rule-id="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}, { immediate: true })

async function onToggle(ruleId: string): Promise<void> {
  const rule = demo.tenant.rules.find((item) => item.id === ruleId)
  if (rule && await toggleRule(ruleId, rule.enabled)) message.success('规则状态已更新')
  else message.error('当前角色无权修改规则')
}

// ---- 加减分规则编辑（由家族管理配置） ----
const ruleModalOpen = ref(false)
const editingRuleId = ref<string | null>(null)
const ruleForm = ref<PointRulePayload>(blankRule())
const ruleSaving = ref(false)

function blankRule(): PointRulePayload {
  return {
    name: '', description: '', type: 'tier', cond: '', formula: '',
    points: 0, cap: 0, priority: 10, enabled: true, threshold: undefined,
    tiers: [], over: undefined,
  }
}

function openRuleModal(rule?: PointRule): void {
  if (!canManage.value) { message.warning('当前角色无权修改积分规则'); return }
  editingRuleId.value = rule?.id ?? null
  ruleForm.value = rule
    ? {
        id: rule.id, name: rule.name, description: rule.desc, type: rule.type,
        cond: rule.cond, formula: rule.formula, points: rule.points, cap: rule.cap,
        priority: rule.priority, enabled: rule.enabled, threshold: rule.threshold,
        tiers: rule.tiers?.map((t) => ({ ...t })), over: rule.over ? { ...rule.over } : undefined,
      }
    : blankRule()
  ruleModalOpen.value = true
}

function addTier(): void {
  if (!ruleForm.value.tiers) ruleForm.value.tiers = []
  ruleForm.value.tiers.push({ from: 1, to: 10, points: 0 })
}
function removeTier(index: number): void { ruleForm.value.tiers?.splice(index, 1) }
function addOver(): void {
  ruleForm.value.over = { rank: 60, minChallenges: 10, points: 0 }
}

// ---- 自动触发配置（存于规则的 over 对象） ----
const autoTrigger = computed(() => ruleForm.value.over?.trigger ?? '')
function setAutoTrigger(trigger: '' | 'upload' | 'monthEnd' | 'monthEndAbsent'): void {
  if (!trigger) {
    if (ruleForm.value.over?.trigger) delete ruleForm.value.over.trigger
    return
  }
  if (!ruleForm.value.over) ruleForm.value.over = { rank: 0, minChallenges: 0, points: 0 }
  ruleForm.value.over.trigger = trigger
  if (trigger === 'monthEnd') {
    if (ruleForm.value.over.damageFloor == null) ruleForm.value.over.damageFloor = 0
    if (ruleForm.value.over.qualifiedTimes == null) ruleForm.value.over.qualifiedTimes = 4
    if (ruleForm.value.over.bonus == null) ruleForm.value.over.bonus = 10
  } else if (trigger === 'monthEndAbsent') {
    if (ruleForm.value.over.missedTimes == null) ruleForm.value.over.missedTimes = 2
    if (ruleForm.value.over.missedPenalty == null) ruleForm.value.over.missedPenalty = 10
    if (ruleForm.value.over.lowChallenge == null) ruleForm.value.over.lowChallenge = 10
  }
}
function isAutoRule(rule: PointRule): boolean { return !!rule.over?.trigger }
function triggerLabel(rule: PointRule): string {
  return rule.over?.trigger === 'upload' ? '上传即结算'
    : rule.over?.trigger === 'monthEnd' ? '月末出勤'
      : rule.over?.trigger === 'monthEndAbsent' ? '请假自动扣分' : ''
}

async function saveRule(): Promise<void> {
  const form = ruleForm.value
  if (!form.name.trim()) { message.warning('请填写规则名称'); return }
  if (form.type === 'abyss' && !autoTrigger.value && (!form.threshold || form.threshold < 1)) {
    message.warning('请填写应出勤次数（如每周五深渊每月 4 次）'); return
  }
  if (autoTrigger.value === 'monthEnd' && form.over) {
    if (!form.over.damageFloor || form.over.damageFloor < 1) { message.warning('请填写伤害达标线'); return }
    if (!form.over.qualifiedTimes || form.over.qualifiedTimes < 1) { message.warning('请填写本月需达标次数'); return }
    if (!form.over.bonus) { message.warning('请填写达标奖励分（非 0）'); return }
  }
  if (autoTrigger.value === 'monthEndAbsent' && form.over) {
    if (!form.over.missedTimes || form.over.missedTimes < 1) { message.warning('请填写请假次数（如 2 次）'); return }
    if (form.over.missedPenalty == null || Math.abs(form.over.missedPenalty) < 1) { message.warning('请填写扣分分值（如 10，即 -10 分）'); return }
  }
  if (!form.tiers?.length && !form.over && form.type !== 'damage' && form.type !== 'manual' && form.type !== 'abyss') {
    message.warning('请至少配置一个名次区间或超越奖励'); return
  }
  ruleSaving.value = true
  try {
    const result = await saveRRule({ ...form, name: form.name.trim() })
    message[result.ok ? 'success' : 'error'](result.message)
    if (result.ok) ruleModalOpen.value = false
  } finally { ruleSaving.value = false }
}

async function deleteRule(ruleId: string): Promise<void> {
  const result = await removeRule(ruleId)
  message[result.ok ? 'success' : 'error'](result.message)
}

// ---- 加分项配置 ----
const applyItems = ref<PointApplyItem[]>([])
const itemModalOpen = ref(false)
const editingItem = ref<PointApplyItem | null>(null)
const itemForm = ref({ name: '', description: '', points: 3, status: 'on', sortOrder: 0 })

async function loadItems(): Promise<void> {
  applyItems.value = await loadManageItems()
}
onMounted(() => { void loadItems() })

function openItemModal(item?: PointApplyItem): void {
  editingItem.value = item ?? null
  itemForm.value = item
    ? { name: item.name, description: item.description, points: item.points, status: item.status, sortOrder: item.sortOrder }
    : { name: '', description: '', points: 3, status: 'on', sortOrder: applyItems.value.length + 1 }
  itemModalOpen.value = true
}
async function saveApplyItem(): Promise<void> {
  if (!itemForm.value.name.trim()) { message.warning('请填写加分项名称'); return }
  if (itemForm.value.points <= 0) { message.warning('加分值须为正整数'); return }
  const result = await saveItem({ ...itemForm.value, id: editingItem.value?.id })
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) { itemModalOpen.value = false; await loadItems() }
}
async function deleteApplyItem(id: string): Promise<void> {
  const result = await removeItem(id)
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await loadItems()
}
async function toggleApplyItem(item: PointApplyItem): Promise<void> {
  const result = await saveItem({
    id: item.id, name: item.name, description: item.description,
    points: item.points, status: item.status === 'on' ? 'off' : 'on', sortOrder: item.sortOrder,
  })
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await loadItems()
}

// ---- 减分项配置（管理员扣分模板，成员不可申请） ----
const deductItems = ref<PointDeductItem[]>([])
const deductModalOpen = ref(false)
const editingDeductItem = ref<PointDeductItem | null>(null)
const deductForm = ref({ name: '', description: '', points: 5, status: 'on', sortOrder: 0 })

async function loadDeductList(): Promise<void> {
  deductItems.value = await loadDeductItems()
}
onMounted(() => { void loadDeductList() })

function openDeductModal(item?: PointDeductItem): void {
  editingDeductItem.value = item ?? null
  deductForm.value = item
    ? { name: item.name, description: item.description, points: item.points, status: item.status, sortOrder: item.sortOrder }
    : { name: '', description: '', points: 5, status: 'on', sortOrder: deductItems.value.length + 1 }
  deductModalOpen.value = true
}

async function saveDeductConfig(): Promise<void> {
  if (!deductForm.value.name.trim()) { message.warning('请填写减分项名称'); return }
  if (deductForm.value.points <= 0) { message.warning('扣分值须为正整数'); return }
  const result = await saveDeductItem({ ...deductForm.value, id: editingDeductItem.value?.id })
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) { deductModalOpen.value = false; await loadDeductList() }
}

async function deleteDeductConfig(id: string): Promise<void> {
  const result = await removeDeductItem(id)
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await loadDeductList()
}

async function toggleDeductItem(item: PointDeductItem): Promise<void> {
  const result = await saveDeductItem({
    id: item.id, name: item.name, description: item.description,
    points: item.points, status: item.status === 'on' ? 'off' : 'on', sortOrder: item.sortOrder,
  })
  message[result.ok ? 'success' : 'error'](result.message)
  if (result.ok) await loadDeductList()
}
</script>

<template>
  <main class="rules">
    <PageHeader title="积分规则" subtitle="加减分口径由家族管理配置，结算与规则命中一致" eyebrow="RULES" />

    <section v-if="canManage" class="rules__panel">
      <div class="rules__toolbar">
        <h2>加减分规则</h2>
        <button type="button" class="rules__primary" @click="openRuleModal()">+ 新建规则</button>
      </div>
      <p class="rules__hint">规则可设为手动结算或自动触发：上传即结算（每次导入按优先级自动命中和加减分）、月末出勤奖励（本月最后周五上传后按当月伤害达标次数自动发分）、月末请假扣分（未参与或混三计入请假，达阈值自动扣分）。分值为负数即为减分。</p>
    </section>

    <section v-if="canManage" class="rules__panel">
      <div class="rules__toolbar">
        <h2>加分项配置</h2>
        <button type="button" class="rules__primary" @click="openItemModal()">+ 新增加分项</button>
      </div>
      <p class="rules__hint">由家族管理配置加分项与分值，成员申请、审核通过后自动发放积分。停用的加分项不再出现在成员申请列表。</p>
      <div class="rules__items">
        <div v-for="item in applyItems" :key="item.id" class="rules__item">
          <div class="rules__item-main">
            <strong>{{ item.name }}</strong>
            <span class="rules__item-points">+{{ item.points }} 分</span>
            <StatusTag :value="item.status" :label="item.status === 'on' ? '启用' : '停用'" :tone="item.status === 'on' ? 'green' : 'gray'" />
          </div>
          <span class="rules__item-desc">{{ item.description || '—' }}</span>
          <div class="rules__item-actions">
            <button type="button" @click="openItemModal(item)">编辑</button>
            <button type="button" @click="toggleApplyItem(item)">{{ item.status === 'on' ? '停用' : '启用' }}</button>
            <button type="button" class="is-danger" @click="deleteApplyItem(item.id)">删除</button>
          </div>
        </div>
        <p v-if="applyItems.length === 0" class="rules__hint">暂无加分项，点击「新增加分项」创建。</p>
      </div>
    </section>

    <section v-if="canManage" class="rules__panel">
      <div class="rules__toolbar">
        <h2>减分项配置</h2>
        <button type="button" class="rules__primary" @click="openDeductModal()">+ 新增减分项</button>
      </div>
      <p class="rules__hint">由家族管理配置减分项与扣分值，管理员在「积分管理」中直接对成员扣除；成员可申诉，由管理员审批。停用的减分项不可再用于登记。</p>
      <div class="rules__items">
        <div v-for="item in deductItems" :key="item.id" class="rules__item">
          <div class="rules__item-main">
            <strong>{{ item.name }}</strong>
            <span class="rules__item-points rules__item-points--minus">-{{ item.points }} 分</span>
            <StatusTag :value="item.status" :label="item.status === 'on' ? '启用' : '停用'" :tone="item.status === 'on' ? 'green' : 'gray'" />
          </div>
          <span class="rules__item-desc">{{ item.description || '—' }}</span>
          <div class="rules__item-actions">
            <button type="button" @click="openDeductModal(item)">编辑</button>
            <button type="button" @click="toggleDeductItem(item)">{{ item.status === 'on' ? '停用' : '启用' }}</button>
            <button type="button" class="is-danger" @click="deleteDeductConfig(item.id)">删除</button>
          </div>
        </div>
        <p v-if="deductItems.length === 0" class="rules__hint">暂无减分项，点击「新增减分项」创建。</p>
      </div>
    </section>

    <section class="rules__list">
      <article v-for="rule in demo.tenant.rules" :key="rule.id" :data-rule-id="rule.id"
        :class="{ 'is-focused': focusedRuleId === rule.id }" class="rules__card">
        <header>
          <div>
            <h2>{{ rule.name }}</h2>
            <p>{{ rule.desc }}</p>
          </div>
          <div class="rules__card-ops">
            <Switch :checked="rule.enabled" :disabled="!canManage" @change="onToggle(rule.id)" />
            <template v-if="canManage">
              <button type="button" @click="openRuleModal(rule)">编辑</button>
              <button type="button" class="is-danger" @click="deleteRule(rule.id)">删除</button>
            </template>
          </div>
        </header>
        <div class="rules__meta">
          <StatusTag :value="rule.type" :label="rule.type === 'tier' ? '名次区间' : rule.type === 'damage' ? '伤害门槛' : rule.type === 'abyss' ? '出勤' : rule.type === 'rank' ? '排名积分' : '人工'" :tone="rule.enabled ? 'purple' : 'gray'" />
          <StatusTag v-if="isAutoRule(rule)" value="auto" :label="triggerLabel(rule)" tone="green" />
          <span>条件：<code>{{ rule.cond }}</code></span>
          <span>公式：<code>{{ rule.formula }}</code></span>
          <span>优先级：{{ rule.priority }}</span>
        </div>
        <div v-if="rule.tiers" class="rules__tiers">
          <span v-for="tier in rule.tiers" :key="tier.from" class="rules__tier">名次 {{ tier.from }}–{{ tier.to }} → {{ tier.points }} 分</span>
        </div>
        <div v-if="rule.over && !rule.over.trigger" class="rules__tiers">
          <span class="rules__tier">名次 > {{ rule.over.rank }} 且挑战 ≥ {{ rule.over.minChallenges }} → {{ rule.over.points }} 分</span>
        </div>
        <div v-if="rule.threshold" class="rules__tiers">
          <span class="rules__tier">{{ rule.type === 'abyss' ? `应出勤 ${rule.threshold} 次 / 周期` : `伤害 ≥ ${formatDamage(rule.threshold)} 才参与名次奖励` }}</span>
        </div>
        <div v-if="rule.over?.trigger === 'monthEnd'" class="rules__tiers">
          <span class="rules__tier">伤害 ≥ {{ formatDamage(rule.over.damageFloor ?? 0) }} 记一次达标 · 本月达 {{ rule.over.qualifiedTimes ?? 4 }} 次 → {{ rule.over.bonus ?? 0 }} 分</span>
        </div>
        <div v-if="rule.over?.trigger === 'monthEndAbsent'" class="rules__tiers">
          <span class="rules__tier">本月请假（未参与 / 挑战 &lt; {{ rule.over.lowChallenge ?? 10 }}）≥ {{ rule.over.missedTimes ?? 2 }} 次 → -{{ Math.abs(rule.over.missedPenalty ?? 0) }} 分</span>
        </div>
        <p v-if="!rule.tiers?.length && !rule.over && !rule.threshold" class="rules__hint">固定加减 {{ rule.points }} 分，可在家族管理中修改。</p>
      </article>
    </section>

    <Modal v-model:open="ruleModalOpen" :title="editingRuleId ? '编辑加减分规则' : '新建加减分规则'" ok-text="保存" :confirm-loading="ruleSaving" width="620px" @ok="saveRule">
      <div class="rules__form">
        <label class="rules__field"><span>规则名称</span><Input v-model:value="ruleForm.name" placeholder="如：排名积分 / 全勤加分" /></label>
        <label class="rules__field"><span>说明</span><Input v-model:value="ruleForm.description" placeholder="规则说明（选填）" /></label>
        <div class="rules__field-row">
          <label class="rules__field"><span>类型</span>
            <select v-model="ruleForm.type" class="rules__select">
              <option value="tier">名次区间</option>
              <option value="rank">排名积分</option>
              <option value="damage">伤害门槛</option>
              <option value="abyss">出勤</option>
              <option value="manual">固定加减分</option>
            </select>
          </label>
          <label class="rules__field"><span>优先级（大者先命中）</span><InputNumber v-model:value="ruleForm.priority" :min="0" style="width:100%" /></label>
          <label class="rules__field"><span>固定分值（负数为减分）</span><InputNumber v-model:value="ruleForm.points" style="width:100%" /></label>
        </div>
        <div class="rules__field-row">
          <label class="rules__field"><span>条件描述</span><Input v-model:value="ruleForm.cond" placeholder="如：名次 1–10" /></label>
          <label class="rules__field"><span>公式描述</span><Input v-model:value="ruleForm.formula" placeholder="如：+50 分" /></label>
        </div>
        <label class="rules__field"><span>{{ ruleForm.type === 'abyss' ? '应出勤次数' : '伤害门槛（选填，单位点伤害）' }}</span><InputNumber v-model:value="ruleForm.threshold" :min="0" style="width:100%" :placeholder="ruleForm.type === 'abyss' ? '如：4' : undefined" /><small v-if="ruleForm.type === 'abyss'" class="rules__help">按一个统计周期填写，例如深渊每周五一次，一个月约 4 次。</small></label>

        <div class="rules__sub rules__sub--auto">
          <div class="rules__sub-head"><strong>自动触发</strong></div>
          <div class="rules__auto-opts">
            <button type="button" :class="{ 'is-active': autoTrigger === '' }" @click="setAutoTrigger('')">手动结算（接口保留）</button>
            <button type="button" :class="{ 'is-active': autoTrigger === 'upload' }" @click="setAutoTrigger('upload')">上传即加分</button>
            <button type="button" :class="{ 'is-active': autoTrigger === 'monthEnd' }" @click="setAutoTrigger('monthEnd')">月末出勤奖励</button>
            <button type="button" :class="{ 'is-active': autoTrigger === 'monthEndAbsent' }" @click="setAutoTrigger('monthEndAbsent')">请假自动扣分</button>
          </div>
          <p class="rules__help">上传即加分：每次导入战报按优先级自动命中；月末出勤奖励：本月最后周五上传后按达标次数发分；请假自动扣分：每次上传都按本月累计出勤判断，未参与或混三（挑战次数低于阈值）计入请假，达到次数即扣分，每人每月只扣一次。</p>
          <div v-if="autoTrigger === 'monthEnd'" class="rules__auto-fields">
            <label class="rules__field"><span>单次伤害达标线</span><InputNumber v-model:value="ruleForm.over!.damageFloor" :min="1" style="width:100%" /><small class="rules__help">伤害 ≥ 该值记一次达标，如 44000000。</small></label>
            <label class="rules__field"><span>本月需达标次数</span><InputNumber v-model:value="ruleForm.over!.qualifiedTimes" :min="1" style="width:100%" /><small class="rules__help">每周五一次，一个月约 4 次。</small></label>
            <label class="rules__field"><span>达标奖励分（负数为减分）</span><InputNumber v-model:value="ruleForm.over!.bonus" style="width:100%" /></label>
          </div>
          <div v-if="autoTrigger === 'monthEndAbsent'" class="rules__auto-fields">
            <label class="rules__field"><span>请假次数（x）</span><InputNumber v-model:value="ruleForm.over!.missedTimes" :min="1" style="width:100%" /><small class="rules__help">本月请假达到该次数即扣分。请假 = 未参与（缺席/不在名单）+ 混三，如填 2。</small></label>
            <label class="rules__field"><span>混三判定：挑战次数低于</span><InputNumber v-model:value="ruleForm.over!.lowChallenge" :min="0" style="width:100%" /><small class="rules__help">单次挑战次数低于该值算请假，如填 10；填 0 表示不按混三判定。</small></label>
            <label class="rules__field"><span>扣分分值（-xx）</span><InputNumber v-model:value="ruleForm.over!.missedPenalty" :min="1" style="width:100%" /><small class="rules__help">填写正数，例如 10 表示扣 10 分（-10）。</small></label>
          </div>
        </div>

        <div class="rules__sub">
          <div class="rules__sub-head"><strong>名次区间</strong><button type="button" @click="addTier">+ 添加区间</button></div>
          <div v-for="(tier, index) in ruleForm.tiers" :key="index" class="rules__tier-row">
            <span>名次</span>
            <InputNumber v-model:value="tier.from" :min="1" />
            <span>—</span>
            <InputNumber v-model:value="tier.to" :min="1" />
            <span>→</span>
            <InputNumber v-model:value="tier.points" />
            <span>分</span>
            <button type="button" class="is-danger" @click="removeTier(index)">删除</button>
          </div>
          <p v-if="!ruleForm.tiers?.length" class="rules__hint">暂无区间，可添加「第 1–10 名 → 50 分」这样的配置。</p>
        </div>

        <div v-if="!autoTrigger" class="rules__sub">
          <div class="rules__sub-head"><strong>超越奖励</strong><button v-if="!ruleForm.over" type="button" @click="addOver">+ 添加</button><button v-else type="button" class="is-danger" @click="ruleForm.over = undefined">删除</button></div>
          <div v-if="ruleForm.over" class="rules__tier-row">
            <span>名次 ></span>
            <InputNumber v-model:value="ruleForm.over.rank" :min="0" />
            <span>且挑战 ≥</span>
            <InputNumber v-model:value="ruleForm.over.minChallenges" :min="0" />
            <span>→</span>
            <InputNumber v-model:value="ruleForm.over.points" />
            <span>分</span>
          </div>
          <p v-else class="rules__hint">按名次靠后但挑战达标的情况追加奖励分。</p>
        </div>
      </div>
    </Modal>

    <Modal v-model:open="itemModalOpen" :title="editingItem ? '编辑加分项' : '新增加分项'" ok-text="保存" @ok="saveApplyItem">
      <label class="rules__field"><span>名称</span><Input v-model:value="itemForm.name" placeholder="如：深渊全勤" /></label>
      <label class="rules__field"><span>说明</span><Input v-model:value="itemForm.description" placeholder="加分项说明（选填）" /></label>
      <label class="rules__field"><span>分值</span><InputNumber v-model:value="itemForm.points" :min="1" :max="1000" style="width:100%" /></label>
      <label class="rules__field"><span>排序</span><InputNumber v-model:value="itemForm.sortOrder" :min="0" style="width:100%" /></label>
    </Modal>

    <Modal v-model:open="deductModalOpen" :title="editingDeductItem ? '编辑减分项' : '新增减分项'" ok-text="保存" @ok="saveDeductConfig">
      <label class="rules__field"><span>名称</span><Input v-model:value="deductForm.name" placeholder="如：迟到 / 未达标" /></label>
      <label class="rules__field"><span>说明</span><Input v-model:value="deductForm.description" placeholder="减分项说明（选填）" /></label>
      <label class="rules__field"><span>扣分值</span><InputNumber v-model:value="deductForm.points" :min="1" :max="1000" style="width:100%" addon-before="扣除" addon-after="分" /></label>
      <label class="rules__field"><span>排序</span><InputNumber v-model:value="deductForm.sortOrder" :min="0" style="width:100%" /></label>
    </Modal>
  </main>
</template>

<style scoped lang="scss">
@use '@/assets/scss/_mixins.scss' as _mixins;
@use '@/assets/scss/_tokens.scss' as _tokens;
.rules {
  &__list { display: grid; grid-template-columns: repeat(2, 1fr); gap: _tokens.$sp-4; }
  &__card { @include _mixins.card; padding: _tokens.$sp-5; scroll-margin: 24px; header { @include _mixins.flex-between; h2 { font-family: _tokens.$font-title; font-size: 15px; } p { margin-top: _tokens.$sp-1; color: _tokens.$text-secondary; font-size: 11px; } }
    &.is-focused { border-color: _tokens.$brand-purple; box-shadow: 0 0 0 3px rgba(_tokens.$brand-purple, .14); }
  }
  &__card-ops { @include _mixins.flex-center; gap: _tokens.$sp-2; button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }
  &__meta { display: grid; gap: _tokens.$sp-2; margin-top: _tokens.$sp-4; font-size: 11px; color: _tokens.$text-secondary; code { color: _tokens.$brand-purple; } }
  &__tiers { display: flex; flex-wrap: wrap; gap: _tokens.$sp-2; margin-top: _tokens.$sp-3; }
  &__tier { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: _tokens.$bg-page; color: _tokens.$text-secondary; font-size: 10px; }
  &__panel { @include _mixins.card; padding: _tokens.$sp-5; margin-bottom: _tokens.$sp-4; }
  &__toolbar { @include _mixins.flex-between; h2 { font-family: _tokens.$font-title; font-size: 16px; } }
  &__primary { padding: 8px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; }
  &__hint { margin: _tokens.$sp-2 0 _tokens.$sp-3; color: _tokens.$text-muted; font-size: 11px; }
  &__items { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: _tokens.$sp-3; align-items: stretch; > p { grid-column: 1 / -1; } }
  &__item { display: flex; flex-direction: column; gap: _tokens.$sp-2; min-width: 0; padding: _tokens.$sp-3; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; transition: box-shadow .2s, border-color .2s; &:hover { border-color: rgba(_tokens.$brand-purple, .35); box-shadow: 0 2px 10px rgba(0, 0, 0, .04); } }
  &__item-main { display: flex; align-items: center; flex-wrap: wrap; gap: _tokens.$sp-2; strong { font-size: 13px; } }
  &__item-points { margin-left: auto; color: _tokens.$brand-purple; font-size: 12px; font-weight: 600; }
  &__item-points--minus { color: _tokens.$color-danger; }
  &__item-desc { flex: 1; min-height: 28px; color: _tokens.$text-muted; font-size: 11px; line-height: 1.5; }
  &__item-actions { display: flex; align-items: center; justify-content: flex-end; gap: _tokens.$sp-2; margin-top: auto; button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }
  &__field { display: block; margin-bottom: _tokens.$sp-3; span { display: block; margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; } }
  &__help { display: block; margin-top: _tokens.$sp-1; font-size: 11px; color: _tokens.$text-muted; line-height: 1.6; }
  &__sub--auto { border-color: rgba(_tokens.$brand-purple, .35); background: rgba(_tokens.$brand-purple, .03); }
  &__auto-opts { display: flex; gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-2; button { padding: 5px 12px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; background: _tokens.$card-white; color: _tokens.$text-secondary; font-size: 12px; &.is-active { border-color: _tokens.$brand-purple; background: _tokens.$brand-purple; color: _tokens.$text-inverse; } } }
  &__auto-fields { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-3; margin-top: _tokens.$sp-3; padding-top: _tokens.$sp-3; border-top: 1px dashed _tokens.$border-color; }
  &__field-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-3; }
  &__select { width: 100%; padding: 6px 8px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; background: _tokens.$card-white; color: _tokens.$text-primary; font-size: 12px; }
  &__sub { margin-top: _tokens.$sp-3; padding: _tokens.$sp-3; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; }
  &__sub-head { @include _mixins.flex-between; margin-bottom: _tokens.$sp-2; strong { font-size: 12px; } button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }
  &__tier-row { display: flex; align-items: center; gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-2; font-size: 11px; color: _tokens.$text-secondary; :deep(.ant-input-number) { width: 90px; } button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }
}
</style>
