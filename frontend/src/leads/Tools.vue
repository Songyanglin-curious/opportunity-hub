<script setup lang="ts">
import { computed } from 'vue'
import { ClipboardCheck, CalendarClock, RotateCcw, MessagesSquare, UserRoundPlus, Tag } from '@lucide/vue'
import { actions, type Lead, type Operation } from '../domain'
import { useHub } from '../store'
const { items, group = 'all' } = defineProps<{ items: Lead[]; group?: 'all' | 'primary' | 'more' }>()
const hub = useHub()
const icons = {
  ask: MessagesSquare,
  defer: CalendarClock,
  close: ClipboardCheck,
  assign: UserRoundPlus,
  tag: Tag,
  reopen: RotateCcw,
}
const groups: Record<string, Operation[]> = {
  all: Object.keys(icons) as Operation[],
  primary: ['close', 'ask', 'defer'],
  more: ['assign', 'tag', 'reopen'],
}
const options = computed(() =>
  groups[group].filter((op) =>
    items.every(
      (l) =>
        op === 'tag' ||
        (op === 'reopen'
          ? l.status === '已办结'
          : l.status !== '已办结' && (op === 'assign' || l.status !== '核实中'))
    )
  )
)
</script>
<template>
  <div v-if="hub.s.me.permissions.includes('review') && items.length" class="tools">
    <button
      v-for="op in options"
      :key="op"
      type="button"
      :class="['btn small', { primary: group === 'primary' && op === 'close' }]"
      @click="hub.open({ kind: '联合研判', leads: items, op })"
    >
      <component :is="icons[op]" />
      {{ actions[op] }}
    </button>
  </div>
</template>
