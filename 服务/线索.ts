import {
  actions,
  effective,
  type Actor,
  type Command,
  type Lead,
  type Material,
  type Ref,
  type RequestItem,
} from '../共享/契约.ts'
import { rows, write, type Conn } from './存储.ts'
import { check, distinct, need, member } from './校验.ts'

type Work = Extract<Command, { type: 'submit' | 'process' | 'append' | 'reply' }>
async function event(c: Conn, ids: number[], actor: number, kind: string, body: string, now: string) {
  const id = await write(c, 'INSERT INTO activities (actor,kind,body,created) VALUES (?,?,?,?)', [
    actor,
    kind,
    body,
    now,
  ])
  await write(c, 'INSERT INTO activity_leads VALUES ?', [ids.map((n) => [id, n])])
}
async function attach(c: Conn, id: number, material?: Material) {
  if (!material) return
  const file = Buffer.from(material.base64, 'base64')
  check(file.length <= 2 * 1024 * 1024, '附件不能超过 2 MB。')
  await write(c, 'INSERT INTO materials (leadId,name,payload) VALUES (?,?,?)', [id, material.name, file])
}
async function checked(c: Conn, area: number, refs: Ref[]) {
  const ids = refs.map((l) => l.id)
  distinct(ids)
  const items = await rows<Lead>(c, 'SELECT * FROM leads WHERE id IN (?) AND area=? FOR UPDATE', [ids, area])
  check(items.length === ids.length, '线索不存在或不在当前范围内。', 403)
  check(
    items.every((l) => refs.some((r) => r.id === l.id && r.revision === l.revision)),
    '线索已更新，请刷新后重新选择。',
    409
  )
  return items
}
export async function handleLead(c: Conn, me: Actor, cmd: Work, now: string) {
  const day = now.slice(0, 10)
  if (cmd.type === 'submit') {
    need(me, 'submit')
    check(!cmd.occurred || cmd.occurred <= day, '获知日期不能晚于今天。')
    const [owner] = await rows<Actor>(c, 'SELECT id FROM members WHERE area=? AND primaryOwner=1', [me.area])
    check(owner, '当前范围尚未配置收件人。')
    const id = await write(
      c,
      `INSERT INTO leads (area,author,owner,customer,content,background,tags,occurred,created,status)
      VALUES (?,?,?,?,?,?,?,?,?,'待研判')`,
      [
        me.area,
        me.id,
        owner.id,
        cmd.customer || '',
        cmd.content,
        cmd.background || '',
        cmd.tags || '',
        cmd.occurred || day,
        now,
      ]
    )
    await attach(c, id, cmd.material)
    await event(c, [id], me.id, '登记', '提交线索', now)
    return id
  }
  if (cmd.type === 'append') {
    const [l] = await checked(c, me.area, [cmd.lead])
    check(l.author === me.id || me.roles.includes('review'), '仅提交人或研判人员可补充。', 403)
    await event(c, [l.id], me.id, '补充说明', cmd.body, now)
    await attach(c, l.id, cmd.material)
    await write(c, 'UPDATE leads SET revision=revision+1 WHERE id=?', [l.id])
    return l.id
  }
  if (cmd.type === 'reply') {
    need(me, 'assist')
    const [req] = await rows<RequestItem>(c, 'SELECT * FROM requests WHERE id=? AND area=? FOR UPDATE', [
      cmd.id,
      me.area,
    ])
    check(req && req.assignee === me.id, '只能回复指派给自己的协作。', 403)
    check(!req.replied, '此协作已经回复。', 409)
    const linked = await rows<{ leadId: number }>(c, 'SELECT leadId FROM request_leads WHERE requestId=?', [
      cmd.id,
    ])
    const ids = linked.map((x) => x.leadId)
    await write(c, 'UPDATE requests SET answer=?,replied=? WHERE id=?', [cmd.body, now, cmd.id])
    await write(c, "UPDATE leads SET status='待研判',revision=revision+1 WHERE id IN (?)", [ids])
    await event(c, ids, me.id, '核实回复', cmd.body, now)
    return cmd.id
  }

  need(me, 'review')
  const items = await checked(c, me.area, cmd.leads)
  const ids = items.map((l) => l.id)
  const op = cmd.op
  let body = cmd.body
  let result = ids[0]
  if (op === 'tag') {
    check(body.length <= 200, '标签过长。')
    await write(c, 'UPDATE leads SET tags=?,revision=revision+1 WHERE id IN (?)', [body, ids])
  } else if (op === 'assign') {
    check(cmd.target, '请选择新的经办人。')
    const target = await member(c, cmd.target, me.area)
    need(target, 'review')
    check(
      items.every((l) => l.status !== '已办结'),
      '请先重新开启已办结的线索。'
    )
    await write(c, 'UPDATE leads SET owner=?,revision=revision+1 WHERE id IN (?)', [target.id, ids])
    body = `转交给${target.name} · ${body}`
  } else {
    check(
      items.every((l) =>
        op === 'reopen' ? l.status === '已办结' : effective(l, day) === '待研判' || l.status === '待复看'
      ),
      '所选线索中有状态不符的记录，请检查核实请求或办结状态。',
      409
    )
    const status = { ask: '核实中', defer: '待复看', close: '已办结', reopen: '待研判' }[op]
    if (op === 'defer') {
      check(cmd.date && cmd.date > day, '请选择未来的复看日期。')
      body = `${cmd.date} 复看 · ${body}`
    }
    if (op === 'ask') {
      check(cmd.target && cmd.date && cmd.date >= day, '请选择协作人和有效的答复期限。')
      const to = await member(c, cmd.target, me.area)
      need(to, 'assist')
      result = await write(
        c,
        'INSERT INTO requests (area,issuer,assignee,question,due,created) VALUES (?,?,?,?,?,?)',
        [me.area, me.id, to.id, body, cmd.date, now]
      )
      await write(c, 'INSERT INTO request_leads VALUES ?', [ids.map((n) => [result, n])])
      body = `请${to.name}在 ${cmd.date} 前核实 · ${body}`
    }
    await write(c, 'UPDATE leads SET status=?,reviewOn=?,owner=?,revision=revision+1 WHERE id IN (?)', [
      status,
      op === 'defer' ? cmd.date : null,
      me.id,
      ids,
    ])
  }
  await event(c, ids, me.id, actions[op], body, now)
  return result
}
