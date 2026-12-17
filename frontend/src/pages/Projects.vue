<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, BriefcaseBusiness, ChevronRight } from '@lucide/vue'
import { useHub } from '../store'
import { mine } from '../workflow'
import Tabs from '../components/Tabs.vue'
import Badge from '../components/Badge.vue'
import Empty from '../components/Empty.vue'
import SearchBox from '../components/SearchBox.vue'
const hub = useHub()
const tab = ref('项目公示')
const query = ref('')
const approval = computed(() => hub.s.me.permissions.includes('audit') || hub.s.me.permissions.includes('confirm'))
const projects = computed(() =>
  hub.s.projects.filter((p) =>
    [p.name, p.code, p.customer, p.summary].join(' ').toLowerCase().includes(query.value.trim().toLowerCase())
  )
)
const list = computed(() =>
  hub.s.claims.filter((c) =>
    tab.value === '我的申请' ? c.applicant === hub.s.me.id : mine(c, hub.s) && c.applicant !== hub.s.me.id
  )
)
</script>
<template>
  <section class="card">
    <div class="queue-head">
      <Tabs v-model="tab" :items="['项目公示', '我的申请', ...(approval ? ['待我审核'] : [])]" />
      <SearchBox v-if="tab === '项目公示'" v-model="query" placeholder="搜索项目或客户" />
    </div>
    <template v-if="tab === '项目公示'">
      <button
        v-for="p in projects"
        :key="p.id"
        class="project"
        @click="hub.open({ kind: '公示详情', id: p.id })"
      >
        <span class="tile green"><BriefcaseBusiness /></span>
        <span class="task-text">
          <small>{{ p.code }} · {{ p.customer }}</small>
          <strong>{{ p.name }}</strong>
          <small>{{ p.summary }}</small>
        </span>
        <span class="right">
          <small>{{ p.created.slice(0, 10) }} 公示</small>
          <span class="link">
            查看详情
            <ArrowRight />
          </span>
        </span>
      </button>
      <Empty v-if="!projects.length">暂无匹配项目</Empty>
    </template>
    <template v-else>
      <button v-for="c in list" :key="c.id" class="task" @click="hub.open({ kind: '审核详情', id: c.id })">
        <span class="task-text">
          <strong>{{ hub.s.projects.find((p) => p.id === c.projectId)?.name }}</strong>
          <small>
            {{ hub.name(c.applicant) }} · {{ hub.s.evidence.filter((e) => e.claimId === c.id).length }} 条线索
            · {{ c.updated.slice(0, 10) }}
          </small>
        </span>
        <Badge :text="c.status" />
        <ChevronRight />
      </button>
      <Empty v-if="!list.length">
        {{ tab === '我的申请' ? '从项目详情引用本人提交的历史线索' : '目前没有待审核的申请' }}
      </Empty>
    </template>
  </section>
</template>
