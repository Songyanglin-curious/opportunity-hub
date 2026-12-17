import type { components } from './generated/api'

type Schema = components['schemas']
export type Actor = Schema['Actor']
export type Lead = Schema['Lead']
export type Claim = Schema['Claim']
export type Project = Schema['Project']
export type Snapshot = Schema['Snapshot']
export type RequestItem = Schema['RequestItem']
export type Role = Schema['Role']
export type Permission = Schema['Permission']
export type AccessCatalog = Schema['AccessCatalog']
export type RoleDefinition = Schema['RoleDefinition']
export type Operation = Schema['Operation']
export type Material = Schema['Material']
export type Command = Schema['Command']
export type ActionResult = Schema['ActionResult']
export type ErrorResponse = Schema['ErrorResponse']
export type LeadState = Lead['status']

export const roleNames = {
  employee: '普通员工',
  analyst: '商机研判员',
  projectOwner: '项目负责人',
  contributionReviewer: '贡献审核人',
  administrator: '系统管理员',
} as const satisfies Record<Role, string>

export const permissionNames = {
  submit: '线索登记',
  review: '联合研判',
  assist: '协作核实',
  publish: '发布公示',
  audit: '关联初审',
  confirm: '贡献复核',
  stats: '范围统计',
  admin: '成员管理',
} as const satisfies Record<Permission, string>

export const shanghai = (date = new Date()) =>
  new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ')
export const dayAfter = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10)
export const effective = (lead: Lead, today: string): LeadState =>
  lead.status === '待复看' && lead.reviewOn && lead.reviewOn <= today ? '待研判' : lead.status
export const actions: Record<Operation, string> = {
  close: '办结',
  defer: '安排复看',
  reopen: '重新开启',
  assign: '转交',
  ask: '请求核实',
  tag: '设置标签',
}
