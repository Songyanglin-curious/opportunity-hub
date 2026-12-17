import {
  effective,
  roleNames,
  type Actor,
  type Claim,
  type Command,
  type Lead,
  type Operation,
  type RequestItem,
  type Permission,
  type Snapshot,
} from './domain.ts'

export type Panel =
  | { kind: '登记线索' | '切换身份' | '发布公示' | '消息与反馈' | '使用指南' }
  | {
      kind: '线索详情' | '补充说明' | '协作详情' | '公示详情' | '关联申请' | '审核详情' | '分配角色'
      id: number
    }
  | { kind: '联合研判'; leads: Lead[]; op: Operation }
export type Tab = '全部' | '研判' | '协作' | '审核' | '补充'
export type Task = {
  category: Tab
  key: string
  title: string
  detail: string
  action: string
  due?: string
  time: string
  panel: Panel
}
export const short = (s: string) => s.slice(5, 16)
export const code = (id: number) => 'XS-' + String(id).padStart(4, '0')
export const titleOf = (l: Lead) => l.content.split('\n')[0]
export function mine(c: Claim, s: Snapshot) {
  if (c.applicant === s.me.id) return c.status === '待补充'
  return (
    (c.status === '待初审' && s.me.permissions.includes('audit')) ||
    (c.status === '待复核' && s.me.permissions.includes('confirm'))
  )
}
export const overdue = (r: RequestItem, today: string) => !r.replied && r.due < today
export function tasksFor(s: Snapshot, name: (id: number) => string) {
  const tasks: Task[] = []
  const me = s.me.id
  for (const l of s.leads)
    if (l.owner === me && s.me.permissions.includes('review') && effective(l, s.today) === '待研判') {
      tasks.push({
        category: '研判',
        key: 'l' + l.id,
        title: titleOf(l),
        detail: `${l.customer || '未填客户'} · ${name(l.author)} 提交`,
        action: '去研判',
        due: l.reviewOn || undefined,
        time: l.created,
        panel: { kind: '线索详情', id: l.id },
      })
    }
  for (const r of s.requests)
    if (!r.replied && me === r.assignee) {
      tasks.push({
        category: '协作',
        key: 'r' + r.id,
        title: r.question,
        detail: `${name(r.issuer)} 发起 · 协作核实`,
        action: '去核实',
        due: r.due,
        time: r.created,
        panel: { kind: '协作详情', id: r.id },
      })
    }
  for (const c of s.claims)
    if (mine(c, s)) {
      const own = c.applicant === me
      tasks.push({
        category: own ? '补充' : '审核',
        key: 'c' + c.id,
        title: s.projects.find((p) => p.id === c.projectId)!.name,
        detail: `${name(c.applicant)} 申请关联 · ${c.status}`,
        action: own ? '去补充' : c.status === '待初审' ? '去初审' : '去复核',
        time: c.updated,
        panel: { kind: '审核详情', id: c.id },
      })
    }
  return tasks.sort(
    (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || b.time.localeCompare(a.time)
  )
}

const duties: Record<Permission, string> = {
  submit: '提交线索、申请关联',
  review: '安排核实、复看或办结',
  assist: '回复核实请求',
  publish: '发布项目公示',
  audit: '逐条判断线索是否相关',
  confirm: '决定是否认定贡献',
  stats: '查看本区统计',
  admin: '为本区成员分配角色',
}

export function roleSummary(person: Actor) {
  const roles = person.roles.map((role) => roleNames[role])
  const title = roles.length === Object.keys(roleNames).length ? '全部角色' : roles.join(' · ') || '未分配角色'
  return person.primaryOwner ? '默认收件人 · ' + title : title
}

export function duty(person: Actor) {
  const { permissions } = person
  if (permissions.length === Object.keys(duties).length)
    return person.primaryOwner ? '接收本区新线索，安排核实、复看或办结' : '办理本区所有业务，管理成员权限'
  if (permissions.length === 1 && permissions.includes('submit'))
    return '提交线索、查看反馈，申请关联已公示项目'
  return permissions.map((permission) => duties[permission]).join('，')
}

export function afterAction(s: Snapshot, cmd: Command, resultId: number): Panel | null {
  if (cmd.type === 'process' && cmd.leads.length > 1) return null
  if (cmd.type === 'submit' || cmd.type === 'append' || cmd.type === 'process') {
    const id = cmd.type === 'process' ? cmd.leads[0].id : resultId
    if (s.leads.some((l) => l.id === id)) return { kind: '线索详情', id }
  }
  if (cmd.type === 'reply' && s.requests.some((r) => r.id === resultId))
    return { kind: '协作详情', id: resultId }
  if (cmd.type === 'publish' && s.projects.some((p) => p.id === resultId))
    return { kind: '公示详情', id: resultId }
  if ((cmd.type === 'apply' || cmd.type === 'judge') && s.claims.some((c) => c.id === resultId))
    return { kind: '审核详情', id: resultId }
  return null
}
