export const roleNames = {
  submit: '线索登记',
  review: '联合研判',
  assist: '协作核实',
  publish: '发布公示',
  audit: '关联初审',
  confirm: '贡献复核',
  stats: '范围统计',
  admin: '成员管理',
} as const
export type Role = keyof typeof roleNames
export type Actor = {
  id: number
  name: string
  area: number
  areaName: string
  roles: Role[]
  primaryOwner: number
}
export type LeadState = '待研判' | '核实中' | '待复看' | '已办结'
export type Lead = {
  id: number
  area: number
  customer: string
  content: string
  background: string
  tags: string
  author: number
  owner: number
  created: string
  occurred: string
  reviewOn: string | null
  status: LeadState
  revision: number
}
export type EventItem = { id: number; leadId: number; actor: number; kind: string; body: string; created: string }
export type RequestItem = {
  id: number
  issuer: number
  assignee: number
  question: string
  answer: string | null
  due: string
  created: string
  replied: string | null
  ids: number[]
}
export type Project = {
  id: number
  publisher: number
  code: string
  name: string
  customer: string
  summary: string
  launched: string
  created: string
}
export type ClaimState = '待初审' | '待复核' | '待补充' | '未关联' | '已认定' | '未认定'
export type Claim = {
  id: number
  projectId: number
  applicant: number
  reason: string
  revision: number
  status: ClaimState
  created: string
  updated: string
}
export type Evidence = {
  claimId: number
  leadId: number
  customer: string
  content: string
  created: string
  related: number | null
}
export type Decision = {
  id: number
  claimId: number
  actor: number
  outcome: string
  body: string
  evidenceIds: number[]
  created: string
}
export type Snapshot = {
  today: string
  me: Actor
  members: Actor[]
  leads: Lead[]
  events: EventItem[]
  files: { id: number; leadId: number; name: string }[]
  requests: RequestItem[]
  projects: Project[]
  claims: Claim[]
  evidence: Evidence[]
  decisions: Decision[]
  stats: {
    days: { date: string; total: number }[]
    stages: { status: LeadState; total: number }[]
    requests: number
    applications: number
    related: number
    recognized: number
  } | null
}
export const shanghai = (date = new Date()) =>
  new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ')
export const dayAfter = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
export const effective = (lead: Lead, today: string): LeadState =>
  lead.status === '待复看' && lead.reviewOn && lead.reviewOn <= today ? '待研判' : lead.status
export type Ref = Pick<Lead, 'id' | 'revision'>
export type Operation = 'close' | 'defer' | 'reopen' | 'assign' | 'ask' | 'tag'
export const actions: Record<Operation, string> = {
  close: '办结',
  defer: '安排复看',
  reopen: '重新开启',
  assign: '转交',
  ask: '请求核实',
  tag: '设置标签',
}
export type Material = { name: string; base64: string }
export type Command =
  | {
      type: 'submit'
      content: string
      customer?: string
      occurred?: string
      tags?: string
      background?: string
      material?: Material
    }
  | { type: 'append'; lead: Ref; body: string; material?: Material }
  | { type: 'process'; op: Operation; leads: Ref[]; body: string; target?: number; date?: string }
  | { type: 'reply'; id: number; body: string }
  | { type: 'publish'; code: string; name: string; customer: string; summary: string; launched: string }
  | { type: 'apply'; projectId: number; ids: number[]; reason: string; revision?: number }
  | {
      type: 'judge'
      claim: Ref
      step: 'audit' | 'confirm'
      result: 'return' | 'accept' | 'reject'
      body: string
      ids?: number[]
    }
  | { type: 'roles'; member: number; roles: Role[] }
