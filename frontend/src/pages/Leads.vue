<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronRight, X } from '@lucide/vue'
import { effective, dayAfter } from '../domain'
import { useHub } from '../store'
import { code, titleOf, short } from '../workflow'
import LeadDetail from '../leads/LeadDetail.vue'
import Tools from '../leads/Tools.vue'
import Tabs from '../components/Tabs.vue'
import Pager from '../components/Pager.vue'
import Badge from '../components/Badge.vue'
import SearchBox from '../components/SearchBox.vue'
import Empty from '../components/Empty.vue'

const hub = useHub()
const tab = ref(useRoute().query.mine === '1' ? '我提交的' : '全部线索')
const query = ref('')
const status = ref('')
const period = ref('')
const page = ref(1)
const selected = ref<number[]>([])
const focus = ref<number>()
const allow = computed(() => hub.s.me.permissions.includes('review'))
const leads = computed(() => {
  const s = hub.s
  const start = dayAfter(s.today, -((new Date(s.today).getUTCDay() + 6) % 7))
  return s.leads.filter(
    (l) =>
      (tab.value === '我提交的'
        ? l.author === s.me.id
        : tab.value === '我经办的'
          ? l.owner === s.me.id
          : true) &&
      (period.value !== 'week' || l.created.slice(0, 10) >= start) &&
      (period.value !== 'review' || (l.reviewOn && l.reviewOn <= s.today)) &&
      (!status.value || effective(l, s.today) === status.value) &&
      [l.customer, l.tags, l.content, l.background, code(l.id), hub.name(l.author)]
        .join(' ')
        .toLowerCase()
        .includes(query.value.trim().toLowerCase())
  )
})
const size = 9
const displayed = computed(() => leads.value.slice((page.value - 1) * size, page.value * size))
const pick = computed(() => displayed.value.find((l) => l.id === focus.value) || displayed.value[0])
const chosen = computed(() => leads.value.filter((l) => selected.value.includes(l.id)))
const all = computed(
  () => displayed.value.length > 0 && displayed.value.every((l) => selected.value.includes(l.id))
)
watch([tab, query, status, period], () => {
  selected.value = []
  page.value = 1
  focus.value = undefined
})
watch(page, () => {
  focus.value = undefined
})
watch(
  () => hub.s.leads,
  () => {
    selected.value = []
    page.value = Math.min(page.value, Math.ceil(leads.value.length / size) || 1)
  }
)
function toggleAll() {
  const ids = displayed.value.map((l) => l.id)
  selected.value = all.value
    ? selected.value.filter((id) => !ids.includes(id))
    : [...new Set([...selected.value, ...ids])]
}
function inspect(id: number) {
  focus.value = id
  if (window.matchMedia('(max-width: 1080px)').matches) hub.open({ kind: '线索详情', id })
}
</script>
<template>
  <div class="card lead-card">
    <div class="queue-head">
      <Tabs v-model="tab" :items="['全部线索', '我提交的', ...(allow ? ['我经办的'] : []), '协作记录']" />
      <small v-if="tab !== '协作记录'">{{ leads.length }} 条线索</small>
    </div>
    <template v-if="tab === '协作记录'">
      <Empty v-if="!hub.s.requests.length">暂无协作记录</Empty>
      <button
        v-for="r in hub.s.requests"
        :key="r.id"
        class="task"
        @click="hub.open({ kind: '协作详情', id: r.id })"
      >
        <span class="task-text">
          <strong>{{ r.question }}</strong>
          <small>{{ hub.name(r.issuer) }} → {{ hub.name(r.assignee) }} · {{ r.due }} 前</small>
        </span>
        <Badge :text="r.answer ? '已回复' : '核实中'" />
        <ChevronRight />
      </button>
    </template>
    <template v-else>
      <div class="filters">
        <SearchBox v-model="query" placeholder="搜索客户、内容、标签或提交人" />
        <select v-model="status" aria-label="办理状态">
          <option value="">全部状态</option>
          <option v-for="v in ['待研判', '核实中', '待复看', '已办结']" :key="v">{{ v }}</option>
        </select>
        <select v-model="period" aria-label="时间范围">
          <option value="">全部时间</option>
          <option value="week">本周新增</option>
          <option value="review">复看到期</option>
        </select>
      </div>
      <div v-if="chosen.length" class="bulk">
        <div>
          已选 {{ chosen.length }} 条
          <button class="icon" aria-label="取消选择" @click="selected = []"><X /></button>
        </div>
        <Tools :items="chosen" />
      </div>
      <div class="lead-layout">
        <section class="lead-list">
          <div class="lead-title">
            <input v-if="allow" type="checkbox" aria-label="选择本页" :checked="all" @change="toggleAll" />
            <span>线索与客户</span>
            <span>状态</span>
          </div>
          <div v-for="l in displayed" :key="l.id" :class="['lead-row', { chosen: pick?.id === l.id }]">
            <input
              v-if="allow"
              v-model="selected"
              :aria-label="'选择 ' + code(l.id)"
              type="checkbox"
              :value="l.id"
            />
            <button @click="inspect(l.id)">
              <span class="task-text">
                <strong>{{ titleOf(l) }}</strong>
                <small>{{ l.customer || '未填客户' }} · {{ short(l.created) }}</small>
              </span>
              <Badge :text="effective(l, hub.s.today)" />
            </button>
          </div>
          <Empty v-if="!leads.length">没有符合条件的线索</Empty>
          <Pager v-model="page" :total="leads.length" :size="size" />
        </section>
        <section class="inspector">
          <LeadDetail v-if="pick" :key="pick.id" :lead="pick" />
          <Empty v-else>选择线索查看内容</Empty>
        </section>
      </div>
    </template>
  </div>
</template>
