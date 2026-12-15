import { z } from 'zod'
import { actions, roleNames, type Command, type Actor, type Role } from '../共享/契约.ts'
import { rows, type Conn } from './存储.ts'

export class Fault extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}
export function check(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new Fault(message, status)
}
export const need = (me: Actor, role: Role) => check(me.roles.includes(role), '当前身份无此操作权限。', 403)
export const id = z.int().positive()
const ref = z.object({ id, revision: id })
const ids = z.array(id).max(100)
const text = (max = 3000) => z.string().trim().min(1).max(max)
const material = z
  .object({
    name: text(120).refine((v) => !/[\\/\x00-\x1f]/.test(v), '文件名不合法'),
    base64: z.string().min(1).max(2796204).base64(),
  })
  .optional()
export const command: z.ZodType<Command> = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('submit'),
    content: text(),
    customer: z.string().trim().max(120).optional(),
    background: z.string().trim().max(3000).optional(),
    occurred: z.iso.date().optional(),
    tags: z.string().trim().max(200).optional(),
    material,
  }),
  z.object({ type: z.literal('append'), lead: ref, body: text(), material }),
  z.object({
    type: z.literal('process'),
    op: z.enum(Object.keys(actions) as (keyof typeof actions)[]),
    leads: z.array(ref).min(1).max(100),
    body: text(),
    target: id.optional(),
    date: z.iso.date().optional(),
  }),
  z.object({ type: z.literal('reply'), id, body: text() }),
  z.object({
    type: z.literal('publish'),
    code: text(50),
    name: text(120),
    customer: text(120),
    summary: text(),
    launched: z.iso.date(),
  }),
  z.object({ type: z.literal('apply'), projectId: id, ids: ids.min(1), reason: text(), revision: id.optional() }),
  z.object({
    type: z.literal('judge'),
    claim: ref,
    step: z.enum(['audit', 'confirm']),
    result: z.enum(['return', 'accept', 'reject']),
    body: text(),
    ids: ids.optional(),
  }),
  z.object({
    type: z.literal('roles'),
    member: id,
    roles: z.array(z.enum(Object.keys(roleNames) as Role[])).max(8),
  }),
])
export const distinct = (values: number[]) =>
  check(new Set(values).size === values.length, '同一条线索不能重复选择。')
export async function member(c: Conn, id: number, area?: number) {
  const [user] = await rows<Actor>(
    c,
    'SELECT m.*,a.name areaName FROM members m JOIN areas a ON a.id=m.area WHERE m.id=?',
    [id]
  )
  check(user && (!area || area === user.area), '成员不在当前工作范围内。', 403)
  return user
}
