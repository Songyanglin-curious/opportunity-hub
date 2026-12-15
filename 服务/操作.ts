import type { Pool } from 'mysql2/promise'
import { shanghai, type Command, type Actor } from '../共享/契约.ts'
import { rows, write, transaction, type Conn } from './存储.ts'
import { check, member, need, command } from './校验.ts'
import { handleLead } from './线索.ts'
import { handleProject } from './公示.ts'

async function roles(c: Conn, me: Actor, cmd: Extract<Command, { type: 'roles' }>) {
  need(me, 'admin')
  const who = await member(c, cmd.member, me.area)
  const roles = [...new Set(cmd.roles)]
  check(roles.length, '成员至少需要一种角色。')
  check(who.id !== me.id || roles.includes('admin'), '请保留自己的管理权限。')
  if (!roles.includes('review')) {
    check(!who.primaryOwner, '默认收件人需要保留研判权限。')
    const [pending] = await rows(c, "SELECT id FROM leads WHERE owner=? AND status<>'已办结' LIMIT 1", [who.id])
    check(!pending, '请先转交该成员尚未办结的线索。')
  }
  if (!roles.includes('assist')) {
    const [pending] = await rows(c, 'SELECT id FROM requests WHERE assignee=? AND replied IS NULL LIMIT 1', [
      who.id,
    ])
    check(!pending, '请先完成该成员的协作待办。')
  }
  await write(c, 'UPDATE members SET roles=? WHERE id=?', [JSON.stringify(roles), who.id])
  return who.id
}

export async function execute(
  pool: Pool,
  actor: number,
  input: Command,
  token: string = crypto.randomUUID(),
  now = shanghai()
) {
  const parsed = command.safeParse(input)
  check(parsed.success, '请检查必填项、日期和内容长度。')
  const cmd = parsed.data
  return transaction(
    pool,
    async (c) => {
      // 同一工作范围串行写入，锁内校验版本、权限及重试凭据。不同范围互不等待。
      const [space] = await rows(
        c,
        'SELECT id FROM areas WHERE id=(SELECT area FROM members WHERE id=?) FOR UPDATE',
        [actor]
      )
      check(space, '未找到演示身份。', 403)
      const me = await member(c, actor)
      const [receipt] = await rows<{ resultId: number }>(
        c,
        'SELECT resultId FROM receipts WHERE actor=? AND token=?',
        [actor, token]
      )
      if (receipt) return receipt.resultId
      let result: number
      switch (cmd.type) {
        case 'roles':
          result = await roles(c, me, cmd)
          break
        case 'publish':
        case 'apply':
        case 'judge':
          result = await handleProject(c, me, cmd, now)
          break
        default:
          result = await handleLead(c, me, cmd, now)
      }
      await write(c, 'INSERT INTO receipts VALUES (?,?,?)', [actor, token, result])
      return result
    },
    'write'
  )
}
