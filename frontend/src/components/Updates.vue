<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from '@lucide/vue'
import { useHub } from '../store'
import { short } from '../workflow'
import Empty from './Empty.vue'
defineProps<{ full?: boolean }>()
const hub = useHub()
const activity = computed(() => {
  const { s, open, name } = hub
  const unique = [...new Map(s.events.map((a) => [a.id, a])).values()]
  const customers = new Map(s.leads.map((l) => [l.id, l.customer]))
  return [
    ...unique.map((a) => ({
      key: 'l' + a.id,
      created: a.created,
      action: name(a.actor) + ' · ' + a.kind,
      text: customers.get(a.leadId) || a.body,
      click: () => open({ kind: '线索详情', id: a.leadId }),
    })),
    ...s.decisions.map((d) => ({
      key: 'd' + d.id,
      created: d.created,
      action: name(d.actor) + ' · ' + d.outcome,
      text: d.body,
      click: () => open({ kind: '审核详情', id: d.claimId }),
    })),
    ...s.projects.map((p) => ({
      key: 'p' + p.id,
      created: p.created,
      action: name(p.publisher) + ' · 发布公示',
      text: p.name,
      click: () => open({ kind: '公示详情', id: p.id }),
    })),
    ...s.requests
      .filter((r) => r.assignee === s.me.id && !s.me.permissions.includes('review'))
      .map((r) => ({
        key: 'r' + r.id,
        created: r.created,
        action: name(r.issuer) + ' · 请求核实',
        text: r.question,
        click: () => open({ kind: '协作详情', id: r.id }),
      })),
  ].sort((a, b) => b.created.localeCompare(a.created))
})
</script>
<template>
  <section :class="full ? 'activity' : 'card activity'">
    <div v-if="!full" class="between">
      <h2>近期动态</h2>
      <button class="link" @click="hub.open({ kind: '消息与反馈' })">
        全部
        <ChevronRight />
      </button>
    </div>
    <button v-for="a in activity.slice(0, full ? undefined : 4)" :key="a.key" class="update" @click="a.click">
      <span>
        <b>{{ a.action }}</b>
        <small>{{ short(a.created) }}</small>
      </span>
      <span>{{ a.text }}</span>
    </button>
    <Empty v-if="!activity.length">暂无动态</Empty>
  </section>
</template>
