import { expect, test } from 'vitest'
import type { Actor, Claim, Lead, Project, Snapshot } from '../src/domain'
import { claimProgress, leadProgress } from '../src/progress'
import { tasksFor } from '../src/workflow'

const created = '2026-12-16 10:00:00'
const today = created.slice(0, 10)
const owner: Actor = {
  id: 1,
  name: '经办人',
  area: 1,
  areaName: '测试',
  primaryOwner: 1,
  roles: ['analyst', 'projectOwner', 'contributionReviewer'],
  permissions: ['review', 'audit', 'confirm'],
}
const author: Actor = { ...owner, id: 2, name: '登记人', primaryOwner: 0, roles: ['employee', 'projectOwner'], permissions: ['submit', 'audit'] }

const lead: Lead = {
  id: 4,
  area: 1,
  content: '原始信息',
  background: '',
  customer: '',
  tags: '',
  author: 2,
  owner: 1,
  occurred: today,
  created,
  status: '待复看',
  reviewOn: '2026-12-17',
  revision: 2,
}
const snapshot: Snapshot = {
  me: owner,
  today,
  members: [owner, author],
  leads: [lead],
  requests: [],
  files: [],
  projects: [],
  claims: [],
  evidence: [],
  decisions: [],
  stats: null,
  access: { roles: [], extraPermissions: [] },
  events: [
    { id: 2, leadId: 4, actor: 1, kind: '安排复看', created, body: '等答复' },
    { id: 1, leadId: 4, actor: 2, kind: '登记', created, body: '登记' },
  ],
}
const project: Project = {
  id: 3,
  area: 1,
  publisher: 1,
  code: 'A',
  customer: '示例',
  name: '示例项目',
  summary: '摘要',
  launched: today,
  created,
}
const claim: Claim = {
  id: 5,
  applicant: 2,
  projectId: 3,
  reason: '协助',
  created,
  updated: created,
  status: '待初审',
  revision: 1,
}

test('复看到期同步恢复节点和待办，保持数据库原状态', () => {
  const next = { ...snapshot, today: '2026-12-17' }
  expect(leadProgress(snapshot, lead).title).toContain('复看')
  expect(tasksFor(snapshot, String)).toHaveLength(0)
  const progress = leadProgress(next, lead)
  expect(progress.steps[progress.current].label).toBe('继续研判')
  expect(progress.steps[0].record?.body).toBe(lead.content)
  expect(tasksFor(next, String).map((t) => t.panel)).toEqual([{ kind: '线索详情', id: 4 }])
  expect(lead.status).toBe('待复看')
})

test('重开后的当前流程不显示上一轮复看和办结结论', () => {
  const reopened: Lead = { ...lead, status: '待研判', reviewOn: null, revision: 4 }
  const view = {
    ...snapshot,
    leads: [reopened],
    events: [
      { ...snapshot.events[0], id: 4, kind: '重新开启', body: '新增情况' },
      { ...snapshot.events[0], id: 3, kind: '办结', body: '上一轮反馈' },
      ...snapshot.events,
    ],
  }
  const progress = leadProgress(view, reopened)
  expect(progress.steps.map((step) => step.label)).toEqual(['登记线索', '重新研判', '收到反馈'])
  expect(progress.hint).not.toContain('上一轮反馈')
})

test('申请人无法自审，初审全部无关时没有复核节点', () => {
  const view = { ...snapshot, me: author, claims: [claim], projects: [project] }
  expect(tasksFor(view, String)).toEqual([])
  const initial = claimProgress(view, project, claim)
  expect(initial.steps[initial.current].person).toBe(owner.name)
  const unrelated = claimProgress(view, project, { ...claim, status: '未关联' })
  expect(unrelated.ended).toBe(true)
  expect(unrelated.steps.map((step) => step.label)).not.toContain('贡献复核')
})
