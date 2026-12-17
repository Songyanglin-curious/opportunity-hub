<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, watchEffect } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NConfigProvider, zhCN, dateZhCN } from 'naive-ui'
import {
  Bell,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronsUpDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Building2,
  LayoutDashboard,
  Menu,
  PanelsTopLeft,
  Plus,
  RefreshCw,
  Users,
  X,
} from '@lucide/vue'
import { useHub } from './store'
import { shanghai } from './domain'
import Avatar from './components/Avatar.vue'
import PanelHost from './components/PanelHost.vue'

const hub = useHub()
const route = useRoute()
const router = useRouter()
const menu = ref(false)
const pages = computed(() =>
  [
    { name: 'home', label: '工作台', icon: LayoutDashboard },
    { name: 'leads', label: '线索中心', icon: ClipboardList },
    { name: 'projects', label: '项目公示', icon: PanelsTopLeft },
    { name: 'statistics', label: '统计分析', icon: ChartNoAxesCombined, hidden: !hub.data?.stats },
    { name: 'members', label: '成员权限', icon: Users, hidden: !hub.data?.me.permissions.includes('admin') },
  ].filter((p) => !p.hidden)
)
const current = computed(() => pages.value.find((p) => p.name === route.name))
const date = computed(() =>
  new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
    timeZone: 'Asia/Shanghai',
  }).format(new Date(hub.s.today))
)
watchEffect(() => {
  if (current.value) document.title = current.value.label + ' · 商机汇'
  else if (hub.data && route.name) void router.replace('/')
})
watch(
  () => hub.panel,
  () => {
    menu.value = false
  }
)
function go(name: string) {
  menu.value = false
  void router.push({ name })
}
async function refresh() {
  if (await hub.load(hub.s.me.id)) hub.notify('已刷新')
}
function refreshDay() {
  if (
    hub.data &&
    !document.hidden &&
    !hub.panel &&
    !hub.busy &&
    !hub.loading &&
    shanghai().slice(0, 10) !== hub.s.today
  )
    void hub.load(hub.s.me.id)
}
let clock: ReturnType<typeof setInterval>
onMounted(() => {
  void hub.load()
  const guide = new URLSearchParams(location.search).get('guide')
  if (guide === 'lead' || guide === 'project') hub.open({ kind: '使用指南' })
  clock = setInterval(refreshDay, 30000)
  document.addEventListener('visibilitychange', refreshDay)
})
onUnmounted(() => {
  clearInterval(clock)
  document.removeEventListener('visibilitychange', refreshDay)
})
</script>
<template>
  <NConfigProvider
    :locale="zhCN"
    :date-locale="dateZhCN"
    :theme-overrides="{
      common: {
        primaryColor: '#08735b',
        primaryColorHover: '#045d48',
        primaryColorPressed: '#064b3c',
        borderRadius: '8px',
      },
    }"
  >
    <div v-if="!hub.data || !current" class="splash">
      <img src="/mark.svg" alt="" />
      {{ hub.error || '正在加载商机汇…' }}
      <button v-if="hub.error" class="btn" @click="hub.load()">重新加载</button>
    </div>
    <template v-else>
      <button v-if="menu" aria-label="收起菜单" class="veil" @click="menu = false" />
      <aside :class="['sidebar', { visible: menu }]">
        <div class="brand">
          <img src="/mark.svg" alt="" />
          商机汇
          <button aria-label="关闭菜单" class="mobile" @click="menu = false"><X /></button>
        </div>
        <nav>
          <span>工作空间</span>
          <button
            v-for="p in pages"
            :key="p.name"
            :class="{ active: current.name === p.name }"
            @click="go(p.name)"
          >
            <component :is="p.icon" />
            {{ p.label }}
            <b v-if="p.name === 'home' && hub.tasks.length">{{ hub.tasks.length }}</b>
          </button>
        </nav>
        <svg class="waves" viewBox="0 0 200 210" aria-hidden="true">
          <path
            v-for="(_, i) in 19"
            :key="i"
            :d="`M-15 ${55 + i * 6} Q 40 ${160 + i * 3} 100 ${84 + i * 5} T 220 ${69 + i * 7}`"
          />
        </svg>
        <button class="help" @click="hub.open({ kind: '使用指南' })">
          <CircleHelp />
          使用指南
          <ChevronRight />
        </button>
      </aside>
      <main>
        <header class="toolbar">
          <button class="icon mobile" aria-label="打开菜单" @click="menu = true"><Menu /></button>
          <span class="crumb">
            <Building2 />
            {{ hub.s.me.areaName }}
            <ChevronRight />
            {{ current.label }}
          </span>
          <div class="utilities">
            <button class="demo" @click="hub.open({ kind: '切换身份' })">
              <i />
              演示模式
            </button>
            <button
              class="icon"
              aria-label="刷新数据"
              title="刷新数据"
              :disabled="hub.busy || hub.loading"
              @click="refresh"
            >
              <RefreshCw />
            </button>
            <button
              class="icon"
              aria-label="消息与反馈"
              title="消息与反馈"
              @click="hub.open({ kind: '消息与反馈' })"
            >
              <Bell />
            </button>
            <button class="profile" aria-label="切换身份" @click="hub.open({ kind: '切换身份' })">
              <Avatar :name="hub.s.me.name" />
              <strong>{{ hub.s.me.name }}</strong>
              <ChevronsUpDown />
            </button>
          </div>
        </header>
        <div class="content">
          <div class="page-heading">
            <div>
              <h1>{{ current.label }}</h1>
              <span>{{ current.name === 'home' ? date : hub.s.me.areaName }}</span>
            </div>
            <button
              v-if="hub.s.me.permissions.includes('submit') && ['home', 'leads'].includes(current.name)"
              class="btn primary"
              @click="hub.open({ kind: '登记线索' })"
            >
              <Plus />
              登记线索
            </button>
            <button
              v-if="current.name === 'projects' && hub.s.me.permissions.includes('publish')"
              class="btn primary"
              @click="hub.open({ kind: '发布公示' })"
            >
              <Plus />
              发布公示
            </button>
          </div>
          <div v-if="hub.error && !hub.panel" class="error" role="alert">
            {{ hub.error }}
            <button class="link" :disabled="hub.loading" @click="refresh">重试刷新</button>
          </div>
          <div class="stack" :inert="hub.saved"><RouterView :key="route.fullPath + hub.s.me.id" /></div>
        </div>
      </main>
      <PanelHost v-if="hub.panel" :key="hub.panel.kind" :panel="hub.panel" />
      <div v-if="hub.tip" class="toast" role="status">
        <CheckCircle2 />
        {{ hub.tip }}
      </div>
    </template>
  </NConfigProvider>
</template>
