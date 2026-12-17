import { beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useHub } from '../src/store'
import { api } from '../src/api'
import type { Actor, Command, Snapshot } from '../src/domain'

vi.mock('../src/api', async (load) => ({
  ...(await load<typeof import('../src/api')>()),
  api: { people: vi.fn(), snapshot: vi.fn(), execute: vi.fn() },
}))
const person = (id: number): Actor => ({
  id,
  name: '成员' + id,
  area: 1,
  areaName: '示例',
  roles: ['employee'],
  permissions: ['submit'],
  primaryOwner: 0,
})
const view = (id: number): Snapshot => ({
  today: '2026-12-16',
  me: person(id),
  members: [person(1), person(2)],
  leads: [],
  events: [],
  files: [],
  requests: [],
  projects: [],
  claims: [],
  evidence: [],
  decisions: [],
  stats: null,
  access: { roles: [], extraPermissions: [] },
})
const cmd: Command = { type: 'submit', content: '线索' }
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  vi.stubGlobal('localStorage', { getItem: vi.fn(), setItem: vi.fn() })
  vi.mocked(api.people).mockResolvedValue(view(1).members)
  vi.mocked(api.snapshot).mockImplementation(async (id) => view(id))
})
test('身份切换后忽略迟到的旧快照与错误', async () => {
  const hub = useHub()
  await hub.load(1)
  for (const fail of [false, true]) {
    const old = Promise.withResolvers<Snapshot>()
    vi.mocked(api.snapshot).mockReturnValueOnce(old.promise)
    const loading = hub.load(1)
    await Promise.resolve()
    await hub.switchUser(2)
    if (fail) old.reject(new Error('旧身份失败'))
    else old.resolve(view(1))
    await loading
    expect(hub.s.me.id).toBe(2)
    expect(hub.error).toBe('')
    expect(localStorage.setItem).toHaveBeenLastCalledWith('hub-user', '2')
  }
})
test('结果未知时原样重试复用键，修改内容使用新键，防止双击', async () => {
  const hub = useHub()
  await hub.load()
  const execute = vi.mocked(api.execute).mockRejectedValue(new Error('连接中断'))
  await Promise.all([hub.send(cmd, ''), hub.send(cmd, '')])
  await hub.send(cmd, '')
  await hub.send({ ...cmd, content: '新内容' }, '')
  const keys = execute.mock.calls.map((call) => call[2])
  expect(keys).toHaveLength(3)
  expect(keys[0]).toBe(keys[1])
  expect(keys[2]).not.toBe(keys[0])
})
test('已保存但刷新失败时仅重新读取', async () => {
  const hub = useHub()
  await hub.load()
  vi.mocked(api.execute).mockResolvedValue(1)
  vi.mocked(api.snapshot).mockRejectedValueOnce(new Error('中断'))
  hub.open({ kind: '登记线索' })
  expect(await hub.send(cmd, '')).toBe(true)
  expect(hub.panel).toBeNull()
  expect(hub.error).toContain('已保存')
  expect(await hub.send(cmd, '')).toBe(false)
  await hub.load(1)
  expect(hub.saved).toBe(false)
  expect(api.execute).toHaveBeenCalledOnce()
})

test('打开表单后迟到的后台刷新不替换用户正在查看的版本', async () => {
  const hub = useHub()
  await hub.load(1)
  const refresh = Promise.withResolvers<Snapshot>()
  vi.mocked(api.snapshot).mockReturnValueOnce(refresh.promise)
  const loading = hub.load(1)
  await Promise.resolve()
  hub.open({ kind: '登记线索' })
  refresh.resolve({ ...view(1), today: '2026-12-17' })
  await loading
  expect(hub.s.today).toBe('2026-12-16')
  expect(hub.loading).toBe(false)
})
