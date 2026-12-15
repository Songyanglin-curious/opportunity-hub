import { app, listen } from '../服务/入口.ts'
import { createServer } from 'node:http'
import { simulate } from '../服务/模拟.ts'
import { directory } from '../服务/查询.ts'
import { once } from 'node:events'
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Command } from '../共享/契约.ts'
import { effective } from '../共享/契约.ts'
import { claimProgress, leadProgress, requestProgress, type Progress } from '../共享/流程.ts'
import { connect, migrate } from '../服务/存储.ts'
import { createArea } from '../服务/成员.ts'
import { execute } from '../服务/操作.ts'
import { snapshot, material } from '../服务/查询.ts'

const pool = connect(true)
const stamp = crypto.randomUUID()
let reviewer: number,
  alice: number,
  bob: number,
  helper: number,
  manager: number,
  auditor: number,
  judge: number,
  admin: number,
  outsider: number
const run = (id: number, cmd: Command, token?: string) => execute(pool, id, cmd, token, '2026-01-01 10:00:00')
const see = (id: number) => snapshot(pool, id, '2026-01-01')
const submit = (id: number, content = '客户咨询站点改造') => run(id, { type: 'submit', content })
const publish = (code: string) =>
  run(auditor, {
    type: 'publish',
    code,
    name: '示例建设项目',
    customer: '示例客户',
    launched: '2025-12-31',
    summary: '项目公示测试',
  })
const ref = (id: number, revision = 1) => ({ id, revision })
before(async () => {
  await migrate(pool)
  ;[reviewer, alice, bob, helper, manager, auditor, judge, admin] = (await createArea(pool, stamp))!
  ;[outsider] = (await createArea(pool, '外部' + stamp))!
})
after(async () => {
  await pool.end()
})

test('多条线索共用一次核实，拆开办结和复看，过期请求全部回滚', async () => {
  const a = await submit(alice),
    b = await submit(bob),
    c = await submit(alice),
    d = await submit(bob)
  const id = await run(reviewer, {
    type: 'process',
    op: 'ask',
    leads: [ref(a), ref(b), ref(c)],
    target: helper,
    body: '内部核实事项',
    date: '2026-01-03',
  })
  const reqs = (await see(helper)).requests
  assert.equal(reqs.length, 1)
  assert.deepEqual(reqs[0].ids, [])
  assert.equal((await see(reviewer)).requests[0].ids.length, 3)
  await assert.rejects(
    run(manager, { type: 'process', op: 'close', leads: [ref(a), ref(d)], body: '过期操作' }),
    /已更新/
  )
  await run(reviewer, { type: 'process', op: 'close', leads: [ref(d)], body: '单独处理' })
  assert.doesNotMatch(JSON.stringify(await see(alice)), /内部核实事项/)
  await assert.rejects(run(alice, { type: 'reply', id, body: '代答' }), /指派/)
  await run(helper, { type: 'reply', id, body: '独立访谈内容' })
  await assert.rejects(run(helper, { type: 'reply', id, body: '重复' }), /已经回复/)
  await run(reviewer, {
    type: 'process',
    op: 'defer',
    leads: [ref(a, 3), ref(c, 3)],
    date: '2026-01-30',
    body: '等预算',
  })
  await run(reviewer, { type: 'process', op: 'close', leads: [ref(b, 3)], body: '原合同覆盖' })
  const info = await see(alice)
  assert.equal(info.leads.length, 2)
  assert.ok(info.events.every((e) => e.leadId !== b))
  assert.doesNotMatch(JSON.stringify(info), /独立访谈内容/)
  for (const l of info.leads) {
    assert.equal(effective(l, '2026-01-29'), '待复看')
    assert.equal(effective(l, '2026-01-30'), '待研判')
  }
  const stats = (await snapshot(pool, reviewer, '2026-01-30')).stats!
  assert.equal(stats.requests, 1)
  assert.equal(stats.stages.find((s) => s.status === '待研判')?.total, 2)
})

test('办结后申请。逐条关联，按人认定，退回重提保留说明，自审和跳级失败', async () => {
  const a = await submit(alice),
    b = await submit(alice),
    c = await submit(bob)
  await run(reviewer, { type: 'process', op: 'close', leads: [ref(a), ref(b), ref(c)], body: '已记录' })
  const projectId = await publish('PJ-1')
  await assert.rejects(publish('PJ-1'), /已经公示/)
  await assert.rejects(run(alice, { type: 'apply', ids: [a, c], projectId, reason: '代交' }), /本人/)
  const apply: Command = { type: 'apply', ids: [a, b], projectId, reason: '参与调研' }
  const app = await run(alice, apply)
  await assert.rejects(run(alice, apply), /已提交/)
  const audit: Command = {
    type: 'judge',
    step: 'audit',
    claim: ref(app),
    result: 'accept',
    ids: [a, b],
    body: '核对无误',
  }
  await assert.rejects(run(alice, audit), /本人/)
  await assert.rejects(run(judge, { ...audit, step: 'confirm' }), /环节/)
  await run(auditor, { ...audit, result: 'return', body: '请补时间' })
  await run(alice, { ...apply, revision: 2, reason: '去年五月参与调研' })
  await run(auditor, { ...audit, claim: ref(app, 3) })
  await run(judge, {
    type: 'judge',
    step: 'confirm',
    claim: ref(app, 4),
    result: 'accept',
    body: '提供了原始需求',
  })
  const other = await run(bob, { type: 'apply', ids: [c], projectId, reason: '参与沟通' })
  await run(auditor, { ...audit, claim: ref(other), ids: [c] })
  await run(judge, {
    type: 'judge',
    step: 'confirm',
    claim: ref(other, 2),
    result: 'reject',
    body: '信息相关，未提供新增材料',
  })
  const own = await see(alice)
  assert.equal(own.decisions.length, 5)
  assert.equal(own.claims.length, 1)
  assert.equal(own.claims[0].status, '已认定')
  assert.equal(own.leads.find((l) => l.id === b)?.status, '已办结')
  const counts = (await see(manager)).stats!
  assert.deepEqual([counts.applications, counts.related, counts.recognized], [2, 3, 1])
  const second = await publish('PJ-2')
  await run(alice, { ...apply, projectId: second })
  assert.deepEqual((await see(outsider)).projects, [])
  await assert.rejects(run(outsider, { ...apply, projectId: second }), /公示范围/)
})

test('身份与范围隔离，补充不覆盖原文，附件受限，移交和重开可追溯', async () => {
  const id = await run(alice, {
    type: 'submit',
    content: '原始内容',
    material: { name: '函.txt', base64: 'dGVzdA==' },
  })
  const fid = (await see(alice)).files[0].id
  assert.equal((await material(pool, reviewer, fid)).payload.toString(), 'test')
  for (const user of [outsider, bob, admin]) {
    await assert.rejects(material(pool, user, fid), /无权/)
    assert.ok(!(await see(user)).leads.some((l) => l.id === id))
    await assert.rejects(run(user, { type: 'process', op: 'close', leads: [ref(id)], body: '不可见' }))
  }
  await run(alice, { type: 'append', lead: ref(id), body: '补充一条' })
  await run(reviewer, { type: 'process', op: 'assign', target: manager, leads: [ref(id, 2)], body: '转交复看' })
  assert.equal((await see(manager)).leads.find((l) => l.id === id)?.owner, manager)
  await run(manager, { type: 'process', op: 'close', leads: [ref(id, 3)], body: '结束' })
  await run(manager, { type: 'process', op: 'reopen', leads: [ref(id, 4)], body: '有新信息' })
  assert.equal((await see(alice)).leads.find((l) => l.id === id)?.content, '原始内容')
})
test('幂等重试只登记一次，并发研判只有一人成功', async () => {
  const token = crypto.randomUUID()
  const action: Command = { type: 'submit', content: '只登记一次' }
  const ids = await Promise.all([run(alice, action, token), run(alice, action, token)])
  assert.equal(ids[0], ids[1])
  const close: Command = { type: 'process', op: 'close', leads: [ref(ids[0])], body: '提交' }
  const result = await Promise.allSettled([run(manager, close), run(reviewer, close)])
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal((await see(alice)).leads.filter((l) => l.content === '只登记一次').length, 1)
})
test('校验内容与日期，拒绝越权授权，成员管理不自动获得阅读权', async () => {
  await assert.rejects(submit(alice, '   '), /必填/)
  await assert.rejects(run(alice, { type: 'submit', content: '测试', occurred: '2026-02-30' }), /日期/)
  await assert.rejects(run(alice, { type: 'roles', member: alice, roles: ['review'] }), /无此/)
  await assert.rejects(run(admin, { type: 'roles', member: reviewer, roles: ['submit'] }), /默认收件/)
  assert.equal((await see(admin)).leads.length, 0)
  await run(admin, { type: 'roles', member: bob, roles: ['submit', 'stats'] })
  assert.ok((await see(bob)).stats)
})

test('重复启动复用同一实例，不接管其他程序或另一工作区的端口', async () => {
  const running = app(pool).listen(0, '127.0.0.1')
  try {
    await once(running, 'listening')
    const address = running.address()
    assert.ok(address && typeof address !== 'string')
    const duplicate = app(pool)
    const result = await listen(duplicate, address.port)
    assert.deepEqual(result, { url: 'http://127.0.0.1:' + address.port, reused: true })
    assert.ok(running.listening)
    assert.equal(duplicate.listening, false)
  } finally {
    running.close()
  }

  const foreign = createServer((_req, res) => {
    res.writeHead(204, { 'X-Opportunity-Hub': 'another-workspace' }).end()
  }).listen(0, '127.0.0.1')
  try {
    await once(foreign, 'listening')
    const address = foreign.address()
    assert.ok(address && typeof address !== 'string')
    await assert.rejects(listen(app(pool), address.port), /端口.*已占用.*PORT/)
    assert.ok(foreign.listening)
    await assert.rejects(listen(app(pool), 65536), /PORT 必须/)
  } finally {
    foreign.close()
  }
})

test('入口按演示身份限制访问，拦截错误来源和重复写入，重连保留记录', async () => {
  const server = app(pool).listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const addr = server.address()
    assert.ok(addr && typeof addr !== 'string')
    const base = 'http://127.0.0.1:' + addr.port
    const headers = { 'X-Hub': 'demo', 'X-Actor': String(alice), 'Idempotency-Key': crypto.randomUUID() }
    const body = JSON.stringify({ type: 'submit', content: '接口测试，仅本人视图可见' })
    assert.equal((await fetch(base + '/api/people')).status, 403)
    assert.equal(
      (
        await fetch(base + '/api/actions', {
          method: 'POST',
          headers: { ...headers, origin: 'https://example.invalid' },
          body,
        })
      ).status,
      403
    )
    assert.equal((await fetch(base + '/api/actions', { method: 'POST', headers, body: '{}' })).status, 400)
    const send = () => fetch(base + '/api/actions', { method: 'POST', headers, body }).then((r) => r.json())
    const first = await send()
    assert.ok(first.id)
    assert.deepEqual(await send(), first)
    const resp = await fetch(base + '/api/snapshot', { headers: { ...headers, 'X-Actor': String(bob) } })
    assert.equal(resp.status, 200)
    assert.doesNotMatch(await resp.text(), /接口测试/)
    const fresh = connect(true)
    try {
      const data = await snapshot(fresh, alice)
      assert.equal(data.leads.filter((l) => l.id === first.id).length, 1)
    } finally {
      await fresh.end()
    }
  } finally {
    server.close()
  }
})

test('按角色操作的演示可重复启动，同名范围不重复造数', async () => {
  const area = '演示' + stamp
  const now = '2026-03-01 16:00:00'
  assert.equal(await simulate(pool, area, now), true)
  assert.equal(await simulate(pool, area, now), false)
  const user = (await directory(pool)).find((p) => p.areaName === area && p.primaryOwner)!
  const s = await snapshot(pool, user.id, '2026-03-01')
  assert.equal(s.leads.length, 24)
  assert.equal(s.projects.length, 3)
  assert.equal(
    s.requests.find((r) => r.ids.length === 3)?.assignee,
    s.members.find((m) => m.name === '江一帆')?.id
  )
  assert.equal(s.stats?.recognized, 1)
  assert.equal(s.events.filter((e) => e.kind === '登记').length, 24)
  assert.ok(s.events.every((e) => e.created <= now))
})

test('退回补材料后重新初审，复核按人办理，原始上报可以被另一项目引用', async () => {
  const ids = [await submit(alice), await submit(alice)]
  const projectId = await publish('PJ-3')
  const id = await run(alice, { type: 'apply', ids, projectId, reason: '共同调研' })
  const init: Command = {
    type: 'judge',
    claim: ref(id),
    step: 'audit',
    ids: [ids[1]],
    result: 'accept',
    body: '仅后一次有关',
  }
  await run(auditor, init)
  const before = (await see(alice)).evidence.filter((e) => e.claimId === id)
  assert.deepEqual(
    before.map((e) => e.related),
    [0, 1]
  )
  await run(judge, { type: 'judge', claim: ref(id, 2), step: 'confirm', result: 'return', body: '补充说明' })
  await run(alice, { type: 'apply', revision: 3, ids: [ids[1]], projectId, reason: '明确了交付对象' })
  await assert.rejects(
    run(judge, { type: 'judge', claim: ref(id, 4), step: 'confirm', result: 'accept', body: '直接复核' }),
    /环节/
  )
  await run(auditor, { ...init, claim: ref(id, 4) })
  await run(judge, { type: 'judge', claim: ref(id, 5), step: 'confirm', result: 'accept', body: '确认贡献' })
  const another = await publish('PJ-4')
  await run(alice, { type: 'apply', ids: [ids[1]], projectId: another, reason: '另一个项目也有使用' })
  const final = await see(alice)
  assert.equal(final.evidence.filter((e) => e.leadId === ids[1]).length, 2)
  assert.ok(final.decisions.some((d) => d.claimId === id && d.evidenceIds.includes(ids[0])))
})

const at = (p: Progress) => p.steps[p.current].label
test('线索进度按真实分支和可见记录生成，转交保留核实人，重开另起一轮', async () => {
  const id = await submit(alice)
  const flow = async (actor: number, day = '2026-01-01') => {
    const s = await snapshot(pool, actor, day)
    return leadProgress(
      s,
      s.leads.find((l) => l.id === id)!
    )
  }
  assert.equal(at(await flow(alice)), '研判线索')
  await run(reviewer, { type: 'process', op: 'close', leads: [ref(id)], body: '已有答案' })
  const closed = await flow(alice)
  assert.equal(closed.ended, true)
  assert.deepEqual(
    closed.steps.map((s) => s.label),
    ['登记线索', '研判线索', '收到反馈']
  )
  assert.equal(closed.hint, '已有答案')
  await run(reviewer, { type: 'process', op: 'reopen', leads: [ref(id, 2)], body: '需求有变化' })
  assert.equal(at(await flow(alice)), '重新研判')
  const request = await run(reviewer, {
    type: 'process',
    op: 'ask',
    leads: [ref(id, 3)],
    target: helper,
    body: '仅协作人可见的问题',
    date: '2026-01-02',
  })
  await run(reviewer, {
    type: 'process',
    op: 'assign',
    target: manager,
    leads: [ref(id, 4)],
    body: '交给同事处理',
  })
  const asking = await flow(manager)
  assert.equal(at(asking), '核实情况')
  assert.equal(asking.steps[asking.current].person, '江一帆')
  assert.equal(asking.steps[asking.current + 1].person, '周予安')
  assert.doesNotMatch(JSON.stringify(await flow(alice)), /仅协作人可见的问题|交给同事处理/)
  const replies = await see(helper)
  assert.equal(
    at(
      requestProgress(
        replies,
        replies.requests.find((r) => r.id === request)!
      )
    ),
    '核实情况'
  )
  await run(helper, { type: 'reply', id: request, body: '内部核实结论' })
  const reviewed = await flow(manager)
  assert.equal(at(reviewed), '继续研判')
  assert.match(reviewed.hint, /内部核实结论/)
  assert.doesNotMatch(JSON.stringify(await flow(alice)), /内部核实结论/)
  await run(manager, { type: 'process', op: 'defer', leads: [ref(id, 6)], date: '2026-02-02', body: '月初联系' })
  assert.equal(at(await flow(alice)), '等待复看')
  assert.equal(at(await flow(alice, '2026-02-02')), '继续研判')
})

test('贡献进度区分无关、未认定、退回再初审，候选人排除申请人', async () => {
  const projectId = await publish('PJ-5')
  const one = await submit(reviewer)
  const two = await submit(alice)
  const progress = async (actor: number, id?: number) => {
    const s = await see(actor)
    return claimProgress(
      s,
      s.projects.find((p) => p.id === projectId)!,
      s.claims.find((c) => c.id === id)
    )
  }
  assert.equal(at(await progress(alice)), '申请关联')
  const id = await run(reviewer, { type: 'apply', ids: [one], projectId, reason: '参与沟通' })
  const initial = await progress(reviewer, id)
  assert.equal(initial.steps[initial.current].person, '沈嘉禾')
  await run(auditor, { type: 'judge', claim: ref(id), step: 'audit', result: 'reject', body: '另一个项目' })
  const stop = await progress(reviewer, id)
  assert.equal(stop.ended, true)
  assert.ok(!stop.steps.some((n) => n.label === '贡献复核'))
  const apply: Command = { type: 'apply', ids: [two], projectId, reason: '调研记录' }
  const other = await run(alice, apply)
  assert.match((await progress(alice, other)).hint, /林知夏、沈嘉禾/)
  const audit: Command = {
    type: 'judge',
    claim: ref(other),
    step: 'audit',
    result: 'accept',
    body: '相关',
    ids: [two],
  }
  await run(auditor, audit)
  assert.equal(at(await progress(judge, other)), '贡献复核')
  await run(judge, { type: 'judge', claim: ref(other, 2), step: 'confirm', result: 'return', body: '请写明时间' })
  assert.equal(at(await progress(alice, other)), '补充申请')
  await run(alice, { ...apply, revision: 3, reason: '去年冬季' })
  const resubmitted = await progress(alice, other)
  assert.equal(at(resubmitted), '关联初审')
  assert.equal(resubmitted.steps[resubmitted.current].record, undefined)
  await run(auditor, { ...audit, claim: ref(other, 4) })
  await run(judge, { type: 'judge', claim: ref(other, 5), step: 'confirm', result: 'reject', body: '无独立贡献' })
  const final = await progress(alice, other)
  assert.equal(final.title, '线索相关，贡献未认定')
  assert.equal(final.steps[2].person, '沈嘉禾')
  assert.equal(final.steps[3].person, '贺云川')
  assert.equal(final.steps[3].record?.body, '无独立贡献')
})
