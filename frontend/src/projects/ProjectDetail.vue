<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { useHub } from '../store'
import { claimProgress } from '../progress'
import Flow from '../components/Flow.vue'
import Badge from '../components/Badge.vue'
const { id } = defineProps<{ id: number }>()
const hub = useHub()
const project = hub.s.projects.find((p) => p.id === id)!
const claims = hub.s.claims.filter((c) => c.projectId === id)
const own = claims.find((c) => c.applicant === hub.s.me.id)
</script>
<template>
  <div class="detail">
    <small>{{ project.code }} · {{ project.created.slice(0, 10) }} 公示</small>
    <h2>{{ project.name }}</h2>
    <p>{{ project.summary }}</p>
    <dl>
      <dt>客户</dt>
      <dd>{{ project.customer }}</dd>
      <dt>立项日期</dt>
      <dd>{{ project.launched }}</dd>
      <dt>发布人</dt>
      <dd>{{ hub.name(project.publisher) }}</dd>
      <dt>公示范围</dt>
      <dd>{{ hub.s.me.areaName }}</dd>
    </dl>
    <Flow v-if="own || hub.s.me.permissions.includes('submit')" :flow="claimProgress(hub.s, project, own)">
      <button v-if="own" class="btn small" @click="hub.open({ kind: '审核详情', id: own.id })">
        查看我的申请
      </button>
      <button v-else class="btn primary" @click="hub.open({ kind: '关联申请', id })">申请关联线索</button>
    </Flow>
    <h3 v-if="claims.length">关联申请</h3>
    <button
      v-for="c in claims"
      :key="c.id"
      class="selection"
      @click="hub.open({ kind: '审核详情', id: c.id })"
    >
      <span class="task-text">
        <strong>{{ hub.name(c.applicant) }}</strong>
        <small>{{ c.reason }}</small>
      </span>
      <Badge :text="c.status" />
      <ChevronRight />
    </button>
  </div>
</template>
