<script setup lang="ts">
import { computed, reactive } from 'vue'
import { NCheckbox, NCheckboxGroup } from 'naive-ui'
import { roleNames, permissionNames, type Actor, type Permission, type RoleDefinition } from '../domain'
import { accessDraft, assignment, effectivePermissions } from '../access'
import { useHub } from '../store'
import FormFooter from './FormFooter.vue'

const { actor } = defineProps<{ actor: Actor }>()
const hub = useHub()
const catalog = hub.s.access
const draft = reactive(accessDraft(actor, catalog))
const initiallyAdjusted = draft.excluded.length > 0
const command = computed(() => assignment(actor.id, draft, catalog))
const effective = computed(() => effectivePermissions(command.value, catalog))
const adjustable = computed(() => catalog.roles.filter(r => draft.roles.includes(r.role) && r.permissions.length > 1))

function description(definition: RoleDefinition) {
  const enabled = definition.permissions.filter(p => !draft.excluded.includes(p))
  const labels = enabled.map(p => permissionNames[p]).join('、')
  return enabled.length === definition.permissions.length ? labels : labels + '（已调整）'
}

function lockReason(definition: RoleDefinition) {
  if (actor.primaryOwner && definition.permissions.includes('review')) return '默认收件人需保留研判权限'
  if (actor.id === hub.s.me.id && definition.permissions.includes('admin')) return '需保留自己的管理权限'
  return ''
}
function limit(definition: RoleDefinition, permission: Permission) {
  return effective.value.includes(permission) && definition.permissions.filter(p=>effective.value.includes(p)).length === 1
}
function togglePermission(permission: Permission, enabled: boolean) {
  if (enabled) draft.excluded = draft.excluded.filter(p => p !== permission)
  else draft.excluded.push(permission)
}
</script>
<template>
  <form class="access-form" @submit.prevent="hub.send(command, '成员权限已更新')">
    <div class="between">
      <h3>{{ actor.name }} · {{ actor.areaName }}</h3>
      <small>已选 {{ draft.roles.length }} 个角色</small>
    </div>
    <NCheckboxGroup v-model:value="draft.roles" class="options" aria-label="角色">
      <NCheckbox v-for="r in catalog.roles" :key="r.role" :value="r.role" :aria-label="roleNames[r.role]" :disabled="!!lockReason(r)">
        <strong>{{ roleNames[r.role] }}</strong>
        <small>{{ description(r) }}</small>
        <small v-if="lockReason(r)" class="reason">{{ lockReason(r) }}</small>
      </NCheckbox>
    </NCheckboxGroup>
    <section>
      <h3>附加权限</h3>
      <NCheckboxGroup v-model:value="draft.extra" class="options" aria-label="附加权限">
        <NCheckbox v-for="p in catalog.extraPermissions" :key="p" :value="p" :aria-label="permissionNames[p]">
          <strong>{{permissionNames[p]}}</strong>
          <small v-if="p === 'stats'">查看本区汇总数据，不增加线索阅读权限</small>
        </NCheckbox>
      </NCheckboxGroup>
    </section>
    <details v-if="adjustable.length" :open="initiallyAdjusted">
      <summary>调整角色内权限</summary>
      <small>每个角色至少保留一项权限。调整仅对该成员生效。</small>
      <div v-for="r in adjustable" :key="r.role" class="custom">
        <strong>{{ roleNames[r.role] }}</strong>
        <NCheckbox v-for="p in r.permissions" :key="p" :checked="effective.includes(p)"
          :disabled="limit(r,p)" @update:checked="togglePermission(p,$event)">
          {{permissionNames[p]}}
        </NCheckbox>
      </div>
    </details>
    <div class="note" aria-live="polite">
      <strong>生效权限</strong>
      <div>{{effective.map(p => permissionNames[p]).join('、') || '请至少分配一个角色或一项附加权限。'}}</div>
    </div>
    <FormFooter label="保存权限" :disabled="!effective.length" />
  </form>
</template>

<style scoped>
.access-form h3 { margin: 0; }
.options {
  margin-top: 8px;
  border: 1px solid var(--line);
  border-radius: 10px;
  overflow: hidden;
}
.access-form > .options { margin-top: -8px; flex-shrink: 0; }
.options .n-checkbox {
  width: 100%;
  display: flex;
  padding: 11px 14px;
  border-bottom: 1px solid var(--line);
}
.options .n-checkbox:last-child { border-bottom: none; }
.options .n-checkbox--checked { background: #f4faf7; }
.options strong { color: var(--ink); font-size: 14px; }
.options small { margin-left: 12px; color: #58716a; }
.options .reason { display: block; margin: 3px 0 0; color: var(--brand); }
.custom { display:flex; align-items:center; gap: 12px; flex-wrap:wrap; margin-top: 12px; }
.custom strong { min-width: 6em; font-size: 13px; }
details summary { color: var(--brand); margin-bottom: 5px; }
@media (max-width: 480px) {
  .options .n-checkbox { padding: 10px; }
  section .options small { display: block; margin: 2px 0 0; }
  .custom { gap: 8px; }
  .custom strong { min-width: 5em; }
}
</style>
