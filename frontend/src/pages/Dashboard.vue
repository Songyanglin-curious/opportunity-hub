<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowUpRight,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  FolderKanban,
  Handshake,
  Inbox,
  MessagesSquare,
  ScanSearch,
} from '@lucide/vue'
import { short, type Task } from '../workflow'
import { useHub } from '../store'
import Empty from '../components/Empty.vue'
import Tabs from '../components/Tabs.vue'
import Pager from '../components/Pager.vue'
import Trend from '../components/Trend.vue'
import Updates from '../components/Updates.vue'

const iconMap = {
  '研判': ScanSearch,
  '协作': MessagesSquare,
  '审核': ClipboardCheck,
  '补充': FileText,
  '全部': Inbox,
}
const tones = { '研判': 'green', '协作': 'blue', '审核': 'gold', '补充': 'purple', '全部': 'gray' }

const router = useRouter()
const hub = useHub()
const tab = ref('全部')
const page = ref(1)
const tabs = computed(() =>
  ['全部', '研判', '协作', '审核', '补充'].filter(
    (t) => t === '全部' || t === tab.value || hub.tasks.some((w) => w.category === t)
  )
)
const queue = computed(() => hub.tasks.filter((t) => tab.value === '全部' || t.category === tab.value))
const size = 7
watch(tab, () => {
  page.value = 1
})
watch(queue, () => {
  page.value = Math.min(page.value, Math.ceil(queue.value.length / size) || 1)
})
const cards = computed(() => {
  const { s, tasks } = hub
  const personal = s.leads.filter((l) => l.author === s.me.id)
  const cards = [
    {
      visible: s.me.permissions.includes('review'),
      label: '待我研判',
      tab: '研判',
      icon: ScanSearch,
      tone: 'green',
      caption: tasks.filter((t) => t.category === '研判' && t.due && t.due <= s.today).length + ' 条复看到期',
    },
    {
      visible: s.me.permissions.includes('assist'),
      label: '协作待办',
      tab: '协作',
      icon: Handshake,
      tone: 'blue',
      caption: tasks.filter((t) => t.category === '协作' && t.due && t.due < s.today).length + ' 条已逾期',
    },
    {
      visible: s.me.permissions.includes('audit') || s.me.permissions.includes('confirm'),
      label: '待我审核',
      tab: '审核',
      icon: ClipboardCheck,
      tone: 'gold',
      caption: '关联与贡献',
    },
    {
      visible: true,
      label: '我的线索',
      tab: '个人',
      icon: FolderKanban,
      tone: 'purple',
      caption: personal.filter((l) => l.status === '已办结').length + ' 条已办结',
    },
  ]

  return cards
    .filter((c) => c.visible)
    .map((c) => ({
      ...c,
      total: c.tab === '个人' ? personal.length : tasks.filter((t) => t.category === c.tab).length,
    }))
})
function time(t: Task) {
  if (!t.due) return short(t.time).slice(0, 5)
  if (t.due === hub.s.today) return t.category === '研判' ? '今日复看' : '今日截止'
  if (t.due < hub.s.today) return t.category === '研判' ? '复看已到期' : '已逾期'
  return '至 ' + t.due.slice(5)
}
function select(category: string) {
  if (category === '个人') void router.push({ name: 'leads', query: { mine: '1' } })
  else {
    tab.value = category
    page.value = 1
  }
}
</script>
<template>
  <div class="metrics">
    <button v-for="c in cards" :key="c.label" class="card metric" @click="select(c.tab)">
      <span class="metric-top">
        <span :class="['tile', c.tone]"><component :is="c.icon" /></span>
        {{ c.label }}
        <ArrowUpRight />
      </span>
      <span class="metric-base">
        <strong>{{ c.total }}</strong>
        <small :class="{ late: c.caption.includes('逾期') && !c.caption.startsWith('0') }">
          {{ c.caption }}
        </small>
      </span>
    </button>
  </div>
  <div class="columns">
    <section class="card queue">
      <div class="queue-head">
        <h2>
          我的待办
          <span class="count">{{ hub.tasks.length }}</span>
        </h2>
        <Tabs v-model="tab" :items="tabs" />
      </div>
      <button
        v-for="t in queue.slice((page - 1) * size, page * size)"
        :key="t.key"
        class="task"
        @click="hub.open(t.panel)"
      >
        <span :class="['tile', tones[t.category]]"><component :is="iconMap[t.category]" /></span>
        <span class="task-text">
          <strong>{{ t.title }}</strong>
          <small>{{ t.detail }}</small>
        </span>
        <span :class="['when', { late: t.due && t.due < hub.s.today, now: t.due === hub.s.today }]">
          <Clock3 v-if="t.due && t.due < hub.s.today" />
          {{ time(t) }}
        </span>
        <span class="task-action">
          {{ t.action }}
          <ChevronRight />
        </span>
      </button>
      <Empty v-if="!queue.length">这一栏的待办都处理完了</Empty>
      <Pager v-if="queue.length > size" v-model="page" :total="queue.length" :size="size" />
    </section>
    <aside class="insights">
      <Trend />
      <Updates />
    </aside>
  </div>
</template>
