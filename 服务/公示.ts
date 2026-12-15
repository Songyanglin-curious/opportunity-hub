import type { Actor, Claim, ClaimState, Command, Evidence } from '../共享/契约.ts'
import { rows, write, type Conn } from './存储.ts'
import { check, distinct, need } from './校验.ts'

type Publicity = Extract<Command, { type: 'publish' | 'apply' | 'judge' }>
async function log(c: Conn, id: number, actor: number, outcome: string, body: string, ids: number[], now: string) {
  await write(c, 'INSERT INTO decisions (claimId,actor,outcome,body,evidenceIds,created) VALUES (?,?,?,?,?,?)', [
    id,
    actor,
    outcome,
    body,
    JSON.stringify(ids),
    now,
  ])
}
export async function handleProject(c: Conn, me: Actor, cmd: Publicity, now: string) {
  if (cmd.type === 'publish') {
    need(me, 'publish')
    check(cmd.launched <= now.slice(0, 10), '请在立项后公示。')
    const existing = await rows(c, 'SELECT id FROM projects WHERE area=? AND code=?', [me.area, cmd.code])
    check(!existing.length, '此项目编号已经公示。', 409)
    return write(
      c,
      `INSERT INTO projects (area,publisher,code,name,customer,summary,launched,created)
      VALUES (?,?,?,?,?,?,?,?)`,
      [me.area, me.id, cmd.code, cmd.name, cmd.customer, cmd.summary, cmd.launched, now]
    )
  }
  if (cmd.type === 'apply') {
    need(me, 'submit')
    distinct(cmd.ids)
    const [p] = await rows(c, 'SELECT id FROM projects WHERE id=? AND area=?', [cmd.projectId, me.area])
    check(p, '项目不在当前公示范围。', 403)
    const refs = await rows(c, 'SELECT id FROM leads WHERE id IN (?) AND author=? AND area=?', [
      cmd.ids,
      me.id,
      me.area,
    ])
    check(refs.length === cmd.ids.length, '只能引用本人提交的线索。', 403)
    const [old] = await rows<Claim>(c, 'SELECT * FROM claims WHERE projectId=? AND applicant=? FOR UPDATE', [
      cmd.projectId,
      me.id,
    ])
    let id: number
    if (old) {
      check(old.status === '待补充' && cmd.revision === old.revision, '已提交过申请，请查看审核进度。', 409)
      id = old.id
      await write(c, 'DELETE FROM evidence WHERE claimId=?', [id])
      await write(c, "UPDATE claims SET revision=revision+1,status='待初审',reason=?,updated=? WHERE id=?", [
        cmd.reason,
        now,
        id,
      ])
    } else {
      id = await write(
        c,
        "INSERT INTO claims (projectId,applicant,reason,status,created,updated) VALUES (?,?,?,'待初审',?,?)",
        [cmd.projectId, me.id, cmd.reason, now, now]
      )
    }
    await write(c, 'INSERT INTO evidence (claimId,leadId) VALUES ?', [cmd.ids.map((n) => [id, n])])
    await log(c, id, me.id, old ? '补充申请' : '发起申请', cmd.reason, cmd.ids, now)
    return id
  }

  const [claim] = await rows<Claim>(
    c,
    `SELECT c.* FROM claims c JOIN projects p ON c.projectId=p.id
    WHERE c.id=? AND p.area=? FOR UPDATE`,
    [cmd.claim.id, me.area]
  )
  check(claim && claim.applicant !== me.id, '不能审核本人的申请或范围外的记录。', 403)
  need(me, cmd.step)
  check(
    claim.revision === cmd.claim.revision && claim.status === (cmd.step === 'audit' ? '待初审' : '待复核'),
    '审核环节已变化，请刷新后查看。',
    409
  )
  const evidence = await rows<Evidence>(c, 'SELECT * FROM evidence WHERE claimId=?', [claim.id])
  let status: ClaimState
  let ids = evidence.filter((e) => e.related).map((e) => e.leadId)
  if (cmd.result === 'return') {
    status = '待补充'
  } else if (cmd.step === 'audit') {
    ids = cmd.result === 'reject' ? [] : cmd.ids || []
    distinct(ids)
    check(cmd.result === 'reject' || ids.length > 0, '请勾选确认相关的线索。')
    check(
      ids.every((id) => evidence.some((e) => e.leadId === id)),
      '申请没有包含所选线索。'
    )
    await write(c, 'UPDATE evidence SET related=0 WHERE claimId=?', [claim.id])
    if (ids.length)
      await write(c, 'UPDATE evidence SET related=1 WHERE claimId=? AND leadId IN (?)', [claim.id, ids])
    status = ids.length ? '待复核' : '未关联'
  } else {
    status = cmd.result === 'accept' ? '已认定' : '未认定'
  }
  await write(c, 'UPDATE claims SET status=?,updated=?,revision=revision+1 WHERE id=?', [status, now, claim.id])
  await log(c, claim.id, me.id, status, cmd.body, ids, now)
  return claim.id
}
