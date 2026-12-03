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
import type {
  PointApplyItem, PointDeductItem, PointRule, RuleCondition,
  TriggerType, RuleScope, ConditionField,
} from '@/types'
import { formatDamage } from '@/utils/formatNumber'
import { dryRunRuleApi, type PointRulePayload, type DryRunResult } from '@/api/points'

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

// ---- 加减分规则编辑：v2 分步表单（触发 → 范围 → 条件 → 动作） ----
const ruleModalOpen = ref(false)
const editingRuleId = ref<string | null>(null)
const ruleForm = ref<PointRulePayload>(blankRule())
const ruleSaving = ref(false)
const activeStep = ref(0)
const isV2 = ref(true)
const dryRunResult = ref<DryRunResult | null>(null)
const dryRunning = ref(false)

const TRIGGER_LABELS: Record<string, string> = {
  MANUAL_BATCH: '手动结算（点击结算时对选中战报执行）',
  MANUAL_MEMBER: '手动选人（管理员指定成员加减分）',
  ON_UPLOAD: '上传战报时（每次导入自动执行）',
  ON_MONTH_END: '月末最后一周（按月累计自动执行）',
}
const SCOPE_LABELS: Record<string, string> = {
  ABYSS_ROW: '战报中的成员（逐行匹配）',
  ALL_MEMBERS: '全体在编成员',
  SPECIFIED_MEMBERS: '指定成员（下方名单）',
}
const FIELD_LABELS: Record<string, string> = {
  rank: '名次', damage: '单次伤害', challenges: '挑战次数', attendanceMonth: '本月出勤次数',
  leaveMonth: '本月请假次数', qualifiedMonth: '本月达标次数', points: '当前积分', role: '家族身份', status: '成员状态',
}
const OP_LABELS: Record<string, string> = {
  gte: '≥', lte: '≤', gt: '>', lt: '<', eq: '=', ne: '≠', between: '介于', in: '属于',
}
const NUMERIC_FIELDS = new Set(['rank', 'damage', 'challenges', 'attendanceMonth', 'leaveMonth', 'qualifiedMonth', 'points'])

function blankRule(): PointRulePayload {
  return {
    name: '', description: '', type: 'manual', cond: '', formula: '',
    points: 0, cap: 0, priority: 10, enabled: true, threshold: undefined,
    tiers: [], over: {
      // 保持旧字段以兼容后端实体必填语义
      rank: 0, minChallenges: 0, points: 0,
      // v2 配置
      specVersion: 2, triggerType: 'ON_UPLOAD', scope: 'ABYSS_ROW', conditionJoin: 'AND',
      conditions: [], action: { mode: 'FIXED', points: 0 }, idempotency: 'PER_REPORT',
    },
  }
}

function openRuleModal(rule?: PointRule): void {
  if (!canManage.value) { message.warning('当前角色无权修改积分规则'); return }
  editingRuleId.value = rule?.id ?? null
  dryRunResult.value = null
  activeStep.value = 0
  if (!rule) {
    isV2.value = true
    ruleForm.value = blankRule()
  } else {
    const over = rule.over ? { ...rule.over } : undefined
    const v2 = over?.specVersion === 2
    isV2.value = v2
    ruleForm.value = {
      id: rule.id, name: rule.name, description: rule.desc, type: rule.type,
      cond: rule.cond, formula: rule.formula, points: rule.points, cap: rule.cap,
      priority: rule.priority, enabled: rule.enabled, threshold: rule.threshold,
      tiers: rule.tiers?.map((t) => ({ ...t })), over,
    }
    if (!v2) {
      // 旧规则：保留原字段，表单按旧模式展示，保存时不升级
      ruleForm.value.over = over ?? { rank: 0, minChallenges: 0, points: 0 }
    }
  }
  ruleModalOpen.value = true
}

// ---- v2 表单操作 ----
function v2Over() {
  if (!ruleForm.value.over) ruleForm.value.over = { rank: 0, minChallenges: 0, points: 0, specVersion: 2 }
  if (!ruleForm.value.over.conditions) ruleForm.value.over.conditions = []
  if (!ruleForm.value.over.action) ruleForm.value.over.action = { mode: 'FIXED', points: 0 }
  return ruleForm.value.over
}
function addCondition(): void {
  v2Over().conditions!.push({ field: 'damage', op: 'lt', value: 0 })
}
function removeCondition(index: number): void { v2Over().conditions!.splice(index, 1) }
function setTrigger(trigger: TriggerType): void { v2Over().triggerType = trigger }
function setScope(scope: RuleScope): void { v2Over().scope = scope }
function setActionMode(mode: 'FIXED' | 'TIER' | 'FORMULA'): void {
  const action = v2Over().action!
  action.mode = mode
  if (mode === 'TIER' && !action.tiers?.length) action.tiers = [{ from: 1, to: 10, points: 0 }]
  if (mode === 'FORMULA' && !action.formula) action.formula = 'damage/1000000'
}
function addActionTier(): void {
  const action = v2Over().action!
  if (!action.tiers) action.tiers = []
  action.tiers.push({ from: 1, to: 10, points: 0 })
}
function removeActionTier(index: number): void { v2Over().action!.tiers?.splice(index, 1) }
function onConditionFieldChange(c: RuleCondition, index: number): void {
  if (NUMERIC_FIELDS.has(c.field)) c.value = 0
  else c.value = ''
  if (c.op === 'between' && c.value2 == null) c.value2 = 0
  void index
}

function isAutoRule(rule: PointRule): boolean {
  const o = rule.over
  if (o?.specVersion === 2) return !!o.triggerType && !o.triggerType.startsWith('MANUAL')
  return !!o?.trigger
}
function triggerLabel(rule: PointRule): string {
  const o = rule.over
  if (o?.specVersion === 2) return TRIGGER_LABELS[o.triggerType ?? '']?.split('（')[0] ?? '自定义规则'
  if (o?.trigger === 'upload') return o.damageBelow ? '上传·低伤害扣分' : '上传即结算'
  return o?.trigger === 'monthEnd' ? '月末出勤' : o?.trigger === 'monthEndAbsent' ? '请假自动扣分' : '手动结算'
}
function describeRule(rule: PointRule): string {
  const o = rule.over
  if (o?.specVersion === 2) {
    const conds = (o.conditions ?? []).map((c) => `${FIELD_LABELS[c.field] ?? c.field} ${OP_LABELS[c.op] ?? c.op} ${c.value}${c.op === 'between' ? `~${c.value2 ?? 0}` : ''}`).join(o.conditionJoin === 'OR' ? ' 或 ' : ' 且 ')
    const a = o.action
    const act = a?.mode === 'TIER'
      ? (a.tiers ?? []).map((t) => `${t.from}-${t.to}名→${t.points}分`).join(' / ')
      : a?.mode === 'FORMULA' ? `公式 ${a.formula}` : `${a?.points ?? 0} 分`
    return [conds && `当 ${conds}`, act && `则 ${act}`].filter(Boolean).join('，') || '未配置条件与动作'
  }
  if (o?.trigger === 'monthEnd') return `伤害 ≥ ${formatDamage(o.damageFloor ?? demo.tenant.thresholds.damageFloor)} · 本月达 ${o.qualifiedTimes ?? demo.tenant.thresholds.qualifiedTimes} 次 → ${o.bonus ?? demo.tenant.thresholds.qualifiedBonus} 分`
  if (o?.trigger === 'monthEndAbsent') return `本月请假 ≥ ${o.missedTimes ?? demo.tenant.thresholds.monthlyLeaveLimit} 次 → -${Math.abs(o.missedPenalty ?? demo.tenant.thresholds.missedPenalty)} 分`
  if (rule.threshold) return `伤害 ${o?.damageBelow ? '<' : '≥'} ${formatDamage(rule.threshold)} → ${rule.points} 分`
  if (rule.tiers?.length) return rule.tiers.map((t) => `${t.from}-${t.to}名→${t.points}分`).join(' / ')
  return `固定 ${rule.points} 分`
}

async function runDryRun(): Promise<void> {
  if (!editingRuleId.value) { message.warning('请先保存规则后再试算'); return }
  dryRunning.value = true
  try {
    dryRunResult.value = await dryRunRuleApi(editingRuleId.value)
    message.success(`试算完成：命中 ${dryRunResult.value.hits.length} 人`)
  } catch {
    message.error('试算失败')
  } finally { dryRunning.value = false }
}

async function saveRule(): Promise<void> {
  const form = ruleForm.value
  if (!form.name.trim()) { message.warning('请填写规则名称'); return }
  if (isV2.value) {
    const o = v2Over()
    if (!o.triggerType) { message.warning('请选择触发方式'); return }
    if (!o.scope) { message.warning('请选择作用范围'); return }
    if (o.scope === 'SPECIFIED_MEMBERS' && !o.memberIds?.length) { message.warning('请至少选择一名指定成员'); return }
    const action = o.action!
    if (action.mode === 'FIXED' && (!action.points || action.points === 0)) { message.warning('固定分值不能为 0'); return }
    if (action.mode === 'TIER' && !action.tiers?.length) { message.warning('请配置至少一个名次区间'); return }
    if (action.mode === 'FORMULA' && !action.formula?.trim()) { message.warning('请填写计算公式'); return }
    form.type = 'manual'
    form.cond = (o.conditions ?? []).map((c) => `${FIELD_LABELS[c.field] ?? c.field}${OP_LABELS[c.op] ?? c.op}${c.value}`).join(o.conditionJoin === 'OR' ? ' 或 ' : ' 且 ')
    form.formula = action.mode === 'FORMULA' ? action.formula ?? '' : ''
    form.points = action.mode === 'FIXED' ? action.points ?? 0 : 0
    form.tiers = action.mode === 'TIER' ? action.tiers : []
    form.threshold = undefined
  } else {
    const o = form.over
    if (o?.trigger === 'monthEnd') {
      if (!o.damageFloor || o.damageFloor < 1) { message.warning('请填写伤害达标线'); return }
      if (!o.qualifiedTimes || o.qualifiedTimes < 1) { message.warning('请填写本月需达标次数'); return }
      if (!o.bonus) { message.warning('请填写达标奖励分'); return }
    }
    if (o?.trigger === 'monthEndAbsent') {
      if (!o.missedTimes || o.missedTimes < 1) { message.warning('请填写请假次数'); return }
      if (!o.missedPenalty || Math.abs(o.missedPenalty) < 1) { message.warning('请填写扣分分值'); return }
    }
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
      <p class="rules__hint">规则由「触发方式 + 作用范围 + 条件 + 动作」四段自由组合：手动结算、上传战报时、月末最后一周均可配置；条件支持名次、伤害、出勤、请假等字段；分值为负数即减分。保存后可试算当前战报，命中结果与正式结算一致。</p>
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
          <StatusTag v-if="rule.over?.specVersion === 2" value="v2" label="结构化" tone="purple" />
          <StatusTag v-else :value="rule.type" :label="rule.type === 'tier' ? '名次区间' : rule.type === 'damage' ? '伤害门槛' : rule.type === 'abyss' ? '出勤' : rule.type === 'rank' ? '排名积分' : '人工'" :tone="rule.enabled ? 'purple' : 'gray'" />
          <StatusTag :value="isAutoRule(rule) ? 'auto' : 'manual'" :label="triggerLabel(rule)" :tone="isAutoRule(rule) ? 'green' : 'gray'" />
          <span>优先级：{{ rule.priority }}</span>
        </div>
        <p class="rules__rule-desc">{{ describeRule(rule) }}</p>
      </article>
    </section>

    <Modal v-model:open="ruleModalOpen" :title="editingRuleId ? '编辑加减分规则' : '新建加减分规则'" ok-text="保存" :confirm-loading="ruleSaving" width="720px" @ok="saveRule">
      <div class="rules__wizard">
        <div class="rules__steps">
          <button v-for="(label, i) in ['基本信息', '触发与范围', '条件', '执行动作']" :key="label" type="button"
                  :class="{ 'is-active': activeStep === i, 'is-done': activeStep > i }" @click="activeStep = i">
            <span>{{ i + 1 }}</span>{{ label }}
          </button>
        </div>

        <div v-if="activeStep === 0" class="rules__step">
          <label class="rules__field"><span>规则名称</span><Input v-model:value="ruleForm.name" placeholder="如：深渊伤害不达标自动扣分" /></label>
          <label class="rules__field"><span>说明</span><Input v-model:value="ruleForm.description" placeholder="规则用途说明（选填）" /></label>
          <div class="rules__field-row">
            <label class="rules__field"><span>优先级（大者先命中）</span><InputNumber v-model:value="ruleForm.priority" :min="0" style="width:100%" /></label>
            <label class="rules__field"><span>状态</span>
              <select v-model="ruleForm.enabled" class="rules__select"><option :value="true">启用</option><option :value="false">停用</option></select>
            </label>
          </div>
          <p class="rules__hint">旧版规则（非结构化）在此处编辑时保留原有配置，不会自动升级。</p>
        </div>

        <div v-if="activeStep === 1" class="rules__step">
          <p class="rules__field-title">触发方式</p>
          <div class="rules__choice-grid">
            <button v-for="(label, key) in TRIGGER_LABELS" :key="key" type="button"
                    :class="{ 'is-active': v2Over().triggerType === key }" @click="setTrigger(key as TriggerType)">{{ label }}</button>
          </div>
          <p class="rules__field-title">作用范围</p>
          <div class="rules__choice-grid">
            <button v-for="(label, key) in SCOPE_LABELS" :key="key" type="button"
                    :class="{ 'is-active': v2Over().scope === key }" @click="setScope(key as RuleScope)">{{ label }}</button>
          </div>
          <label v-if="v2Over().scope === 'SPECIFIED_MEMBERS'" class="rules__field">
            <span>指定成员 UID（逗号分隔）</span>
            <Input :value="(v2Over().memberIds ?? []).join(', ')"
                   placeholder="如：123456, 234567"
                   @update:value="(v: string) => v2Over().memberIds = v.split(/[,，]/).map(x => x.trim()).filter(Boolean)" />
          </label>
          <div class="rules__field-row">
            <label class="rules__field"><span>条件组合</span>
              <select v-model="v2Over().conditionJoin" class="rules__select"><option value="AND">同时满足（AND）</option><option value="OR">任一满足（OR）</option></select>
            </label>
            <label class="rules__field"><span>幂等粒度</span>
              <select v-model="v2Over().idempotency" class="rules__select">
                <option value="PER_REPORT">每份战报一次（同日重传回滚重算）</option>
                <option value="PER_MONTH">每月一次</option>
                <option value="NONE">不限制（手动触发）</option>
              </select>
            </label>
          </div>
          <div class="rules__field-row">
            <label class="rules__field"><span>生效开始（选填）</span><Input v-model:value="v2Over().validFrom" placeholder="2026-12-01" /></label>
            <label class="rules__field"><span>生效结束（选填）</span><Input v-model:value="v2Over().validUntil" placeholder="2026-12-31" /></label>
          </div>
        </div>

        <div v-if="activeStep === 2" class="rules__step">
          <div class="rules__sub-head"><strong>条件列表</strong><button type="button" @click="addCondition">+ 添加条件</button></div>
          <p class="rules__help">留空表示对所有对象生效。字段取自战报行与当月累计统计，分值为负数即减分。</p>
          <div v-for="(c, index) in v2Over().conditions" :key="index" class="rules__condition-row">
            <select :value="c.field" class="rules__select" @change="(e: Event) => { c.field = (e.target as HTMLSelectElement).value as ConditionField; onConditionFieldChange(c, index) }">
              <option v-for="(label, key) in FIELD_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
            <select v-model="c.op" class="rules__select">
              <option v-for="(label, key) in OP_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
            <InputNumber :value="Number(c.value)" @update:value="(v) => c.value = Number(v ?? 0)" />
            <template v-if="c.op === 'between'">
              <span>~</span><InputNumber :value="Number(c.value2 ?? 0)" @update:value="(v) => c.value2 = Number(v ?? 0)" />
            </template>
            <button type="button" class="is-danger" @click="removeCondition(index)">删除</button>
          </div>
          <p v-if="!v2Over().conditions?.length" class="rules__hint">暂无条件，规则将对作用范围内所有对象生效。</p>
        </div>

        <div v-if="activeStep === 3" class="rules__step">
          <p class="rules__field-title">执行动作</p>
          <div class="rules__choice-grid">
            <button type="button" :class="{ 'is-active': v2Over().action!.mode === 'FIXED' }" @click="setActionMode('FIXED')">固定分值</button>
            <button type="button" :class="{ 'is-active': v2Over().action!.mode === 'TIER' }" @click="setActionMode('TIER')">名次区间分值</button>
            <button type="button" :class="{ 'is-active': v2Over().action!.mode === 'FORMULA' }" @click="setActionMode('FORMULA')">公式计算</button>
          </div>
          <label v-if="v2Over().action!.mode === 'FIXED'" class="rules__field"><span>分值（负数为减分）</span><InputNumber v-model:value="v2Over().action!.points" style="width:100%" /></label>
          <div v-if="v2Over().action!.mode === 'TIER'">
            <div class="rules__sub-head"><strong>名次区间</strong><button type="button" @click="addActionTier">+ 添加区间</button></div>
            <div v-for="(tier, index) in v2Over().action!.tiers" :key="index" class="rules__condition-row">
              <span>名次</span><InputNumber v-model:value="tier.from" :min="1" /><span>—</span><InputNumber v-model:value="tier.to" :min="1" />
              <span>→</span><InputNumber v-model:value="tier.points" /><span>分</span>
              <button type="button" class="is-danger" @click="removeActionTier(index)">删除</button>
            </div>
          </div>
          <label v-if="v2Over().action!.mode === 'FORMULA'" class="rules__field">
            <span>计算公式</span><Input v-model:value="v2Over().action!.formula" placeholder="如：damage/1000000" />
            <small class="rules__help">可用字段：damage / rank / challenges / attendanceMonth / leaveMonth / points；仅支持 + - * / 与括号。</small>
          </label>
          <label class="rules__field"><span>单次分值上限（选填，绝对值）</span><InputNumber v-model:value="v2Over().action!.cap" :min="0" style="width:100%" /></label>

          <div class="rules__dryrun">
            <button type="button" :disabled="dryRunning || !editingRuleId" @click="runDryRun">试算当前战报</button>
            <span v-if="!editingRuleId" class="rules__help">保存后可试算，不会写入任何积分。</span>
          </div>
          <div v-if="dryRunResult" class="rules__dryrun-result">
            <strong>命中 {{ dryRunResult.hits.length }} 人 · 合计 {{ dryRunResult.totalPoints }} 分</strong>
            <div v-for="hit in dryRunResult.hits.slice(0, 12)" :key="hit.uid" class="rules__dryrun-hit">
              <span>#{{ hit.rank }} {{ hit.name }}（{{ hit.uid }}）</span><span :class="hit.points < 0 ? 'is-minus' : 'is-plus'">{{ hit.points > 0 ? '+' : '' }}{{ hit.points }} 分</span>
            </div>
            <p v-if="dryRunResult.hits.length > 12" class="rules__help">… 其余 {{ dryRunResult.hits.length - 12 }} 人</p>
          </div>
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
  &__auto-fields { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-3; margin-top: _tokens.$sp-3; padding-top: _tokens.$sp-3; border-top: 1px dashed _tokens.$border-color; &--single { grid-template-columns: 1fr; } }
  &__field-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: _tokens.$sp-3; }
  &__select { width: 100%; padding: 6px 8px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; background: _tokens.$card-white; color: _tokens.$text-primary; font-size: 12px; }
  &__sub { margin-top: _tokens.$sp-3; padding: _tokens.$sp-3; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; }
  &__sub-head { @include _mixins.flex-between; margin-bottom: _tokens.$sp-2; strong { font-size: 12px; } button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }
  &__tier-row { display: flex; align-items: center; gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-2; font-size: 11px; color: _tokens.$text-secondary; :deep(.ant-input-number) { width: 90px; } button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }

  // ---- v2 分步表单 ----
  &__rule-desc { margin: _tokens.$sp-2 0 0; padding: _tokens.$sp-2 _tokens.$sp-3; border-radius: _tokens.$radius-md; background: rgba(_tokens.$brand-purple, .06); color: _tokens.$text-secondary; font-size: 12px; line-height: 1.6; }
  &__wizard { min-height: 320px; }
  &__steps { display: flex; gap: _tokens.$sp-1; margin-bottom: _tokens.$sp-4; padding-bottom: _tokens.$sp-3; border-bottom: 1px solid _tokens.$border-color; button { display: flex; align-items: center; gap: 6px; flex: 1; padding: 7px 10px; border: 1px solid transparent; border-radius: _tokens.$radius-md; background: transparent; color: _tokens.$text-muted; font-size: 12px; span { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; background: _tokens.$bg-page; font-size: 11px; } &.is-active { border-color: rgba(_tokens.$brand-purple, .35); background: rgba(_tokens.$brand-purple, .06); color: _tokens.$brand-purple; span { background: _tokens.$brand-purple; color: _tokens.$text-inverse; } } &.is-done { color: _tokens.$brand-purple; } } }
  &__step { min-height: 260px; }
  &__field-title { margin: 0 0 _tokens.$sp-2; font-size: 12px; font-weight: 600; color: _tokens.$text-primary; }
  &__choice-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-4; button { padding: 10px 12px; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; background: _tokens.$card-white; color: _tokens.$text-secondary; font-size: 12px; text-align: left; line-height: 1.5; &.is-active { border-color: _tokens.$brand-purple; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; } } }
  &__condition-row { display: flex; align-items: center; gap: _tokens.$sp-2; margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-secondary; .rules__select { width: auto; min-width: 110px; } :deep(.ant-input-number) { width: 120px; } button { padding: 3px 8px; border-radius: _tokens.$radius-sm; background: rgba(_tokens.$brand-purple, .08); color: _tokens.$brand-purple; font-size: 11px; &.is-danger { color: _tokens.$color-danger; background: rgba(_tokens.$color-danger, .08); } } }
  &__dryrun { display: flex; align-items: center; gap: _tokens.$sp-3; margin-top: _tokens.$sp-4; padding-top: _tokens.$sp-3; border-top: 1px dashed _tokens.$border-color; button { padding: 7px 16px; border-radius: _tokens.$radius-md; background: _tokens.$brand-purple; color: _tokens.$text-inverse; font-size: 12px; &:disabled { opacity: .5; cursor: not-allowed; } } .rules__help { margin: 0; } }
  &__dryrun-result { margin-top: _tokens.$sp-3; padding: _tokens.$sp-3; border: 1px solid _tokens.$border-color; border-radius: _tokens.$radius-md; background: _tokens.$bg-page; strong { display: block; margin-bottom: _tokens.$sp-2; font-size: 12px; color: _tokens.$text-primary; } }
  &__dryrun-hit { display: flex; justify-content: space-between; padding: 3px 0; font-size: 11px; color: _tokens.$text-secondary; .is-plus { color: _tokens.$color-success; } .is-minus { color: _tokens.$color-danger; } }
}
</style>
