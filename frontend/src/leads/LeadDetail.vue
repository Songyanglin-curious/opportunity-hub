<script setup lang="ts">
import { computed } from 'vue'
import { Download, MessagesSquare, MessageSquarePlus, ClipboardCheck } from '@lucide/vue'
import { effective, type Lead } from '../domain'
import { code, titleOf } from '../workflow'
import { leadProgress } from '../progress'
import { useHub } from '../store'
import { api } from '../api'
import Flow from '../components/Flow.vue'
import Badge from '../components/Badge.vue'
import HistoryList from '../components/HistoryList.vue'
import Tools from './Tools.vue'
const { lead } = defineProps<{ lead: Lead }>()
const hub = useHub()
const active = computed(() => hub.s.requests.find((r) => !r.replied && r.ids.includes(lead.id)))
const history = computed(() =>
  hub.s.events
    .filter((e) => e.leadId === lead.id)
    .map((e) => ({ ...e, title: hub.name(e.actor) + ' · ' + e.kind }))
)
const claims = computed(() =>
  hub.s.evidence
    .filter((e) => e.leadId === lead.id)
    .map((e) => {
      const claim = hub.s.claims.find((c) => c.id === e.claimId)!
      return {
        id: claim.id,
        name: hub.s.projects.find((p) => p.id === claim.projectId)!.name,
        status: e.related === 0 ? '此线索未关联' : claim.status,
      }
    })
)
async function download(id: number, name: string) {
  const actor = hub.s.me.id
  try {
    const file = await api.download(actor, id)
    if (hub.s.me.id !== actor) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(file)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  } catch {
    hub.notify('材料下载失败，请检查权限。')
  }
}
</script>
<template>
  <div class="detail">
    <div class="between">
      <small>{{ code(lead.id) }} · {{ lead.created.slice(0, 16) }}</small>
      <Badge :text="effective(lead, hub.s.today)" />
    </div>
    <h2>{{ titleOf(lead) }}</h2>
    <p v-if="lead.content.includes('\n')">{{ lead.content.split('\n').slice(1).join('\n') }}</p>
    <Flow :key="lead.revision" :flow="leadProgress(hub.s, lead)">
      <Tools :items="[lead]" group="primary" />
      <button v-if="active" class="btn small" @click="hub.open({ kind: '协作详情', id: active.id })">
        {{ active.assignee === hub.s.me.id ? '去回复' : '查看协作进度' }}
      </button>
    </Flow>
    <component :is="hub.s.me.permissions.includes('review') ? 'details' : 'div'" class="aux-actions">
      <summary v-if="hub.s.me.permissions.includes('review')">更多操作</summary>
      <div class="tools">
        <Tools :items="[lead]" group="more" />
        <button class="btn small" @click="hub.open({ kind: '补充说明', id: lead.id })">
          <MessageSquarePlus />
          补充说明
        </button>
      </div>
    </component>
    <dl>
      <dt>客户</dt>
      <dd>{{ lead.customer || '未填写' }}</dd>
      <dt>提交人</dt>
      <dd>{{ hub.name(lead.author) }}</dd>
      <dt>经办人</dt>
      <dd>{{ hub.name(lead.owner) }}</dd>
      <dt>获知日期</dt>
      <dd>{{ lead.occurred }}</dd>
      <template v-if="lead.reviewOn">
        <dt>复看日期</dt>
        <dd>{{ lead.reviewOn }}</dd>
      </template>
      <template v-if="lead.background">
        <dt>信息来源</dt>
        <dd>{{ lead.background }}</dd>
      </template>
      <template v-if="lead.tags">
        <dt>标签</dt>
        <dd>{{ lead.tags }}</dd>
      </template>
    </dl>
    <button
      v-for="f in hub.s.files.filter((f) => f.leadId === lead.id)"
      :key="f.id"
      class="link"
      @click="download(f.id, f.name)"
    >
      <Download />
      {{ f.name }}
    </button>
    <button
      v-for="r in hub.s.requests.filter((r) => r.replied && r.ids.includes(lead.id))"
      :key="r.id"
      class="link"
      @click="hub.open({ kind: '协作详情', id: r.id })"
    >
      <MessagesSquare />
      查看核实回复 · 共 {{ r.ids.length }} 条线索
    </button>
    <button v-for="c in claims" :key="c.id" class="link" @click="hub.open({ kind: '审核详情', id: c.id })">
      <ClipboardCheck />
      {{ c.name }} · {{ c.status }}
    </button>
    <details class="flow-fold">
      <summary>全部处理记录</summary>
      <HistoryList :items="history" />
    </details>
  </div>
</template>
