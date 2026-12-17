import { expect, test } from 'vitest'
import type { Actor, Permission } from '../src/domain'
import { catalog } from './access-fixture'
import { duty, roleSummary } from '../src/workflow'
import { accessDraft, assignment, effectivePermissions } from '../src/access'

const actor: Actor = {
  id: 3, area: 1, areaName: '示例', name: '成员', primaryOwner: 0,
  roles: ['employee'], permissions: ['submit'],
}

test('编辑原有成员不会自动增加协作核实权限', () => {
  const draft = accessDraft(actor, catalog)
  expect(draft.excluded).toEqual(['assist'])
  draft.extra.push('stats')
  const cmd = assignment(actor.id, draft, catalog)
  expect(effectivePermissions(cmd,catalog)).toEqual(['submit','stats'])
  expect(roleSummary(actor)).toBe('普通员工')
  expect(duty(actor)).not.toContain('核实')
})

test('切换角色后不提交无关的排除权限，重新勾选保留原有调整', () => {
  const draft = accessDraft(actor, catalog)
  draft.roles = ['projectOwner']
  const cmd = assignment(actor.id,draft,catalog)
  expect(cmd.excludedPermissions).toEqual([])
  expect(effectivePermissions(cmd,catalog)).toEqual(['publish','audit'])
  draft.roles.push('employee')
  expect(effectivePermissions(assignment(actor.id,draft,catalog),catalog)).toEqual(['submit','publish','audit'])
})

test('统计是附加权限，角色与默认收件标志独立显示', () => {
  const person:Actor = { ...actor,roles:['contributionReviewer'],permissions:['confirm','stats'] }
  expect(roleSummary(person)).toBe('贡献审核人')
  expect(duty(person)).toContain('认定贡献')
  expect(duty(person)).toContain('统计')
  person.roles=['administrator']
  person.permissions=['admin']
  expect(roleSummary(person)).toBe('系统管理员')
  expect(duty(person)).toBe('为本区成员分配角色')
  expect(roleSummary({...actor,roles:['analyst'],permissions:['review'],primaryOwner:1})).toBe('默认收件人 · 商机研判员')
  expect(roleSummary({...actor,roles:[],permissions:['stats']})).toBe('未分配角色')
})

test('所有非空历史权限组合经编辑回填后保持不变',()=>{
  const permissions: Permission[] = [...catalog.roles.flatMap(r=>r.permissions), ...catalog.extraPermissions]
  for(let mask=1;mask<2**permissions.length;mask++){
    const granted=permissions.filter((_,i)=>mask & (1 << i))
    const roles=catalog.roles.filter(r=>r.permissions.some(p=>granted.includes(p))).map(r=>r.role)
    const draft=accessDraft({...actor,roles,permissions:granted},catalog)
    expect(effectivePermissions(assignment(actor.id,draft,catalog),catalog)).toEqual(granted)
  }
})
