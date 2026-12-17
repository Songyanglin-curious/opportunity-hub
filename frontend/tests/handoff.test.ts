import { expect, test } from 'vitest'
import { findings, observe } from './handoff'

const available = { allowed: true, inQueue: true, directed: true, button: true, recovery: false }
const blocked = { allowed: false, inQueue: false, directed: false, button: false, recovery: true }

test('保留办理资格时，真实待办和详情允许补充；撤权后无提交入口', async () => {
  expect(findings(await observe(['submit']))).toEqual([])
  expect((await observe(['review'])).button).toBe(false)
})

test('不会把单独隐藏待办或错误屏蔽所有人当作解决问题', () => {
  expect(findings(available)).toEqual([])
  expect(findings(blocked)).toEqual([])
  for (const bad of [
    { ...blocked, directed: true },
    { ...blocked, inQueue: true },
    { ...blocked, recovery: false },
    { ...blocked, button: true },
    { ...available, button: false },
    { ...available, inQueue: false },
    { ...available, directed: false },
  ])
    expect(findings(bad).length).toBeGreaterThan(0)
})
