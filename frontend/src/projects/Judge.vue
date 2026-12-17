<script setup lang="ts">
import { ref } from 'vue'
import { useHub } from '../store'
import type { Claim, Command } from '../domain'
import { mine, code } from '../workflow'
import { claimProgress } from '../progress'
import Badge from '../components/Badge.vue'
import Flow from '../components/Flow.vue'
import FormFooter from '../components/FormFooter.vue'
import HistoryList from '../components/HistoryList.vue'
const { claim } = defineProps<{ claim: Claim }>()
const hub = useHub()
const evidence = hub.s.evidence.filter((e) => e.claimId === claim.id)
const actionable = mine(claim, hub.s) && hub.s.me.id !== claim.applicant
const audit = claim.status === '待初审'
const ids = ref<number[]>([])
const result = ref<Extract<Command, { type: 'judge' }>['result']>('accept')
const body = ref('')
const project = hub.s.projects.find((p) => p.id === claim.projectId)!
const history = hub.s.decisions
  .filter((d) => d.claimId === claim.id)
  .map((d) => ({
    ...d,
    title: hub.name(d.actor) + ' · ' + d.outcome,
    body: d.body + (d.evidenceIds.length ? ' · ' + d.evidenceIds.map(code).join('、') : ''),
  }))
function submit() {
  void hub.send(
    {
      type: 'judge',
      step: audit ? 'audit' : 'confirm',
      claim: { id: claim.id, revision: claim.revision },
      body: body.value,
      result: result.value,
      ids: ids.value,
    },
    '审核结果已记录'
  )
}
</script>
<template>
  <div class="detail">
    <Badge :text="claim.status" />
    <h2>{{ project.name }}</h2>
    <Flow :flow="claimProgress(hub.s, project, claim)">
      <button
        v-if="
          claim.applicant === hub.s.me.id && claim.status === '待补充' && hub.s.me.permissions.includes('submit')
        "
        class="btn primary"
        @click="hub.open({ kind: '关联申请', id: claim.projectId })"
      >
        补充申请
      </button>
    </Flow>
    <p>{{ hub.name(claim.applicant) }}　{{ claim.reason }}</p>
    <h3>{{ actionable && audit ? '逐条勾选确认相关的线索' : '引用的线索' }}</h3>
    <label v-for="e in evidence" :key="e.leadId" class="selection">
      <input
        v-if="actionable && audit"
        v-model="ids"
        type="checkbox"
        :aria-label="'关联 ' + code(e.leadId)"
        :value="e.leadId"
        :disabled="result !== 'accept'"
      />
      <span>
        <small>{{ code(e.leadId) }} · {{ e.customer }} · {{ e.created.slice(0, 10) }}</small>
        <p>{{ e.content }}</p>
      </span>
      <Badge v-if="e.related !== null" :text="e.related ? '已关联' : '未关联'" />
    </label>
    <form v-if="actionable" @submit.prevent="submit">
      <label>
        审核决定
        <select v-model="result">
          <option value="accept">{{ audit ? '确认选中线索并送复核' : '认定贡献' }}</option>
          <option value="reject">{{ audit ? '全部不相关' : '不认定贡献' }}</option>
          <option value="return">退回补充</option>
        </select>
      </label>
      <label>
        审核依据 *
        <textarea v-model="body" name="comment" required maxlength="3000" rows="3" />
      </label>
      <FormFooter
        :label="audit ? '提交初审' : '提交复核'"
        :disabled="audit && result === 'accept' && !ids.length"
      />
    </form>
    <details class="flow-fold">
      <summary>全部审核记录</summary>
      <HistoryList :items="history" />
    </details>
  </div>
</template>
