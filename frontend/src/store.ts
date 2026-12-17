import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import type { Actor, Command, Snapshot } from './domain'
import { api, message } from './api'
import { afterAction, tasksFor, type Panel } from './workflow'

export const useHub = defineStore('hub', () => {
  const data = shallowRef<Snapshot>()
  const people = shallowRef<Actor[]>([])
  const panel = shallowRef<Panel | null>(null)
  const error = ref('')
  const tip = ref('')
  const busy = ref(false)
  const loading = ref(false)
  const saved = ref(false)
  let generation = 0
  let pending: { action: string; token: string } | undefined
  let timer: ReturnType<typeof setTimeout>

  // Pages mount only once a complete snapshot is available.
  const s = computed(() => data.value!)
  const name = (id: number) => s.value.members.find((m) => m.id === id)?.name || '成员'
  const tasks = computed(() => tasksFor(s.value, name))

  function invalidateRefresh() {
    generation++
    loading.value = false
  }

  function open(next: Panel | null) {
    if (busy.value || saved.value) return
    // Freeze the version presented to the editor, including when a refresh was already in flight.
    if (next && data.value && loading.value) invalidateRefresh()
    panel.value = next
    error.value = ''
  }

  function notify(text: string) {
    clearTimeout(timer)
    tip.value = text
    timer = setTimeout(() => {
      tip.value = ''
    }, 3400)
  }

  async function load(actor?: number) {
    const current = ++generation
    loading.value = true
    try {
      const users = await api.people()
      if (current !== generation) return
      const id =
        actor || users.find((u) => u.id === Number(localStorage.getItem('hub-user')))?.id || users[0]?.id
      if (!id) throw Error('演示尚未初始化，请先运行 pnpm simulate。')
      const snapshot = await api.snapshot(id)
      if (current !== generation) return
      localStorage.setItem('hub-user', String(id))
      people.value = users
      data.value = snapshot
      saved.value = false
      error.value = ''
      return snapshot
    } catch (e) {
      if (current === generation)
        error.value = saved.value ? '操作已保存，刷新数据失败，请重试刷新。' : message(e)
    } finally {
      if (current === generation) loading.value = false
    }
  }

  async function switchUser(id: number) {
    if (busy.value) return
    busy.value = true
    try {
      if (!(await load(id))) return false
      panel.value = null
      tip.value = ''
      pending = undefined
      return true
    } finally {
      busy.value = false
    }
  }

  async function send(command: Command, success: string) {
    if (busy.value || saved.value) return false
    const actor = s.value.me.id
    const action = JSON.stringify([actor, command])
    if (pending?.action !== action) pending = { action, token: crypto.randomUUID() }
    busy.value = true
    error.value = ''
    invalidateRefresh()
    try {
      const result = await api.execute(actor, command, pending.token)
      pending = undefined
      saved.value = true
      panel.value = null
      const next = await load(actor)
      if (next) {
        panel.value = afterAction(next, command, result)
        if (!panel.value) notify(success)
      }
      return true
    } catch (e) {
      error.value = message(e)
      return false
    } finally {
      busy.value = false
    }
  }

  return {
    data,
    s,
    people,
    panel,
    error,
    busy,
    loading,
    saved,
    tip,
    tasks,
    name,
    open,
    notify,
    load,
    switchUser,
    send,
  }
})
