import { createPinia } from 'pinia'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { permissionNames, type Actor, type Claim, type Permission } from '../src/domain'
import Judge from '../src/projects/Judge.vue'
import { useHub } from '../src/store'
import { claimProgress } from '../src/progress'
import { catalog } from './access-fixture'

export interface Observation {
  allowed: boolean
  inQueue: boolean
  directed: boolean
  button: boolean
  recovery: boolean
}

/** 检查本人的退回申请。按现有规则，重新提交要求 submit。 */
export function findings(o: Observation): string[] {
  const issues: string[] = []
  if (o.allowed) {
    if (!o.inQueue || !o.directed || !o.button) issues.push('可办理却缺少待办、指引或入口')
  } else {
    if (o.inQueue || o.directed) issues.push('无权办理仍被催办')
    if (o.button) issues.push('无权办理却有操作入口')
    if (!o.recovery) issues.push('未说明限制和后续去处')
  }
  return issues
}

const created = '2026-12-15 12:00:00'
const project = {
  id: 91,
  area: 1,
  publisher: 6,
  code: 'P',
  name: '测试公示',
  customer: '示例',
  summary: '核对退回后的办理责任',
  launched: created.slice(0, 10),
  created,
}
const claim: Claim = {
  id: 31,
  applicant: 2,
  projectId: project.id,
  reason: '补充证明',
  status: '待补充',
  revision: 2,
  created,
  updated: created,
}

export async function observe(permissions: Permission[]): Promise<Observation> {
  const me: Actor = {
    id: claim.applicant,
    name: '申请人',
    area: 1,
    areaName: '示例',
    primaryOwner: 0,
    permissions,
    roles: catalog.roles.filter((r) => r.permissions.some((p) => permissions.includes(p))).map((r) => r.role),
  }
  const pinia = createPinia()
  const app = createSSRApp({ render: () => h(Judge, { claim }) })
  app.use(pinia)
  const hub = useHub(pinia)
  hub.data = {
    me,
    members: [
      me,
      { ...me, id: 6, name: '初审人', roles: ['projectOwner'], permissions: ['publish', 'audit'] },
    ],
    access: catalog,
    today: created.slice(0, 10),
    leads: [],
    events: [],
    requests: [],
    files: [],
    stats: null,
    projects: [project],
    claims: [claim],
    evidence: [
      { claimId: claim.id, leadId: 42, customer: '示例', content: '原始依据', related: null, created },
    ],
    decisions: [
      { id: 2, claimId: claim.id, actor: 6, outcome: '待补充', body: '请补充材料', created, evidenceIds: [] },
    ],
  }
  const html = await renderToString(app)
  const flow = claimProgress(hub.s, project, claim)
  if (!html.includes(flow.title)) throw new Error('实际详情未呈现当前办理提示，需核查取证入口')
  // 历史和步骤也有「补充申请」字样，只判断可操作按钮。
  const button = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].some(
    ([, attrs, body]) =>
      !/\bdisabled\b|aria-disabled="true"/.test(attrs) && body.replace(/<[^>]+>/g, '').trim() === '补充申请',
  )
  const message = flow.title + ' ' + flow.hint
  return {
    allowed: permissions.includes('submit'),
    inQueue: hub.tasks.some(
      (t) => t.panel.kind === '审核详情' && t.panel.id === claim.id && t.action === '去补充',
    ),
    directed: flow.title === '请你补充申请',
    button,
    recovery: /权限|无权/.test(message) && /联系|转交|管理员|待分配/.test(message),
  }
}

/** 只统计合成快照的覆盖面，不推算真实用户比例。 */
export async function audit() {
  const permissions = Object.keys(permissionNames) as Permission[]
  if (!permissions.length || permissions.length > 12) throw new Error('权限数超出枚举范围，请改用代表性组合')
  const counts = new Map<string, number>()
  let failed = 0
  for (let mask = 1; mask < 2 ** permissions.length; mask++) {
    const issues = findings(await observe(permissions.filter((_, i) => mask & (1 << i))))
    if (issues.length) failed++
    for (const issue of issues) counts.set(issue, (counts.get(issue) ?? 0) + 1)
  }
  return { total: 2 ** permissions.length - 1, failed, issues: Object.fromEntries(counts) }
}
