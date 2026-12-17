import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type { Command } from '../frontend/src/domain.ts'
import { effective, dayAfter, shanghai } from '../frontend/src/domain.ts'
import { claimProgress, leadProgress, requestProgress, type Progress } from '../frontend/src/progress.ts'
import { connect, migrate, testEnvironment } from '../数据库/store.ts'
import { freePort, start, dll } from './server.ts'
import { createArea } from './fixtures.ts'
import { client } from './client.ts'

const url = process.env.HUB_TEST_URL
const server = url ? undefined : await start('dotnet', [dll], testEnvironment(await freePort()))
const { see, run, file, request, headers, people } = client(url || server!.url)
const today = shanghai().slice(0, 10)
const date = (n: number) => dayAfter(today, n)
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
const submit = (id: number, content = '客户咨询站点改造') => run(id, { type: 'submit', content })
const publish = (code: string) =>
  run(auditor, {
    type: 'publish',
    code,
    name: '示例建设项目',
    customer: '示例客户',
    launched: date(-1),
    summary: '项目公示测试',
  })
const ref = (id: number, revision = 1) => ({ id, revision })
before(async () => {
  await migrate(pool)
  ;[reviewer, alice, bob, helper, manager, auditor, judge, admin] = (await createArea(pool, stamp))!
  ;[outsider] = (await createArea(pool, '外部' + stamp))!
  // A new area binds the HTTP endpoint to this exact test database before the first write.
  const members = (await people()).filter((item) => item.areaName === stamp)
  assert.deepEqual(
    members.map((item) => item.id),
    [reviewer, alice, bob, helper, manager, auditor, judge, admin]
  )
  assert.equal(members[0].primaryOwner, 1)
  assert.ok(Array.isArray(members[0].roles))
  assert.equal((await see(reviewer)).today, today)
})
after(async () => {
  await server?.close()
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
    date: date(2),
  })
  const reqs = (await see(helper)).requests
  assert.equal(reqs.length, 1)
  assert.deepEqual(reqs[0], {
    id,
    area: (await see(helper)).me.area,
    issuer: reviewer,
    assignee: helper,
    question: '内部核实事项',
    due: date(2),
    created: reqs[0].created,
    answer: null,
    replied: null,
    ids: [],
  })
  assert.match(reqs[0].created, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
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
    date: date(29),
    body: '等预算',
  })
  await run(reviewer, { type: 'process', op: 'close', leads: [ref(b, 3)], body: '原合同覆盖' })
  const info = await see(alice)
  assert.equal(info.leads.length, 2)
  assert.ok(info.events.every((e) => e.leadId !== b))
  assert.doesNotMatch(JSON.stringify(info), /独立访谈内容/)
  for (const l of info.leads) {
    assert.equal(effective(l, date(28)), '待复看')
    assert.equal(effective(l, date(29)), '待研判')
  }
  // Move just these two fixtures to today's Beijing boundary, without a client-controlled service clock.
  await pool.execute('UPDATE leads SET reviewOn=? WHERE id IN (?,?)', [today, a, c])
  const stats = (await see(reviewer)).stats!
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
  const pending = await see(alice)
  assert.equal(pending.stats, null)
  assert.deepEqual(
    pending.evidence.map((e) => e.related),
    [null, null]
  )
  assert.deepEqual(pending.decisions[0].evidenceIds, [a, b])
  assert.equal(pending.projects[0].launched, date(-1))
  assert.equal(pending.projects[0].area, pending.me.area)
  assert.deepEqual((await see(judge)).claims, [])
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
  const download = await file(reviewer, fid)
  assert.equal(download.headers.get('content-type'), 'application/octet-stream')
  assert.equal(
    download.headers.get('content-disposition'),
    "attachment; filename*=UTF-8''" + encodeURIComponent('函.txt')
  )
  assert.equal(await download.text(), 'test')
  for (const user of [outsider, bob, admin]) {
    await assert.rejects(file(user, fid), /无权/)
    assert.ok(!(await see(user)).leads.some((l) => l.id === id))
    await assert.rejects(run(user, { type: 'process', op: 'close', leads: [ref(id)], body: '不可见' }))
  }
  await run(alice, { type: 'append', lead: ref(id), body: '补充一条' })
  await run(reviewer, {
    type: 'process',
    op: 'assign',
    target: manager,
    leads: [ref(id, 2)],
    body: '转交复看',
  })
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
  const [receipts] = await pool.query('SELECT resultId FROM receipts WHERE actor=? AND token=?', [
    alice,
    token,
  ])
  assert.deepEqual(receipts, [{ resultId: ids[0] }])
  const close: Command = { type: 'process', op: 'close', leads: [ref(ids[0])], body: '提交' }
  const result = await Promise.allSettled([run(manager, close), run(reviewer, close)])
  assert.equal(result.find((r) => r.status === 'rejected')?.reason.status, 409)
  assert.equal(result.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal((await see(alice)).leads.filter((l) => l.content === '只登记一次').length, 1)
})
test('校验内容与日期，拒绝越权授权，成员管理不自动获得阅读权', async () => {
  await assert.rejects(submit(alice, '   '), /必填/)
  await assert.rejects(run(alice, { type: 'submit', content: '测试', occurred: '2026-02-30' }), /日期/)
  await assert.rejects(run(alice, { type: 'roles', member: alice, roles: ['analyst'] }), /无此/)
  await assert.rejects(run(admin, { type: 'roles', member: reviewer, roles: ['employee'], excludedPermissions: ['assist'] }), /默认收件/)
  assert.equal((await see(admin)).leads.length, 0)
  await run(admin, { type: 'roles', member: bob, roles: ['employee'], excludedPermissions: ['assist'], extraPermissions: ['stats'] })
  assert.ok((await see(bob)).stats)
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
  const flow = async (actor: number, day = today) => {
    const s = { ...(await see(actor)), today: day }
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
    date: date(1),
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
  await run(manager, { type: 'process', op: 'defer', leads: [ref(id, 6)], date: date(32), body: '月初联系' })
  assert.equal(at(await flow(alice)), '等待复看')
  assert.equal(at(await flow(alice, date(32))), '继续研判')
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
  await run(judge, {
    type: 'judge',
    claim: ref(other, 2),
    step: 'confirm',
    result: 'return',
    body: '请写明时间',
  })
  assert.equal(at(await progress(alice, other)), '补充申请')
  await run(alice, { ...apply, revision: 3, reason: '去年冬季' })
  const resubmitted = await progress(alice, other)
  assert.equal(at(resubmitted), '关联初审')
  assert.equal(resubmitted.steps[resubmitted.current].record, undefined)
  await run(auditor, { ...audit, claim: ref(other, 4) })
  await run(judge, {
    type: 'judge',
    claim: ref(other, 5),
    step: 'confirm',
    result: 'reject',
    body: '无独立贡献',
  })
  const final = await progress(alice, other)
  assert.equal(final.title, '线索相关，贡献未认定')
  assert.equal(final.steps[2].person, '沈嘉禾')
  assert.equal(final.steps[3].person, '贺云川')
  assert.equal(final.steps[3].record?.body, '无独立贡献')
})

test('实例、来源、身份、操作键和错误体保持兼容', async () => {
  const probe = await request('instance', { method: 'HEAD', headers: headers() })
  assert.equal(probe.status, 204)
  assert.match(probe.headers.get('x-opportunity-hub')!, /^[a-f0-9]{64}$/)
  const post = { method: 'POST', headers: headers(alice), body: '{}' }
  const invalid = async (path: string, init: RequestInit, status: number, message: string) => {
    const response = await request(path, init)
    assert.equal(response.status, status)
    assert.deepEqual(await response.json(), { message })
  }
  await invalid('people', {}, 403, '请通过本机演示页面访问。')
  await invalid('snapshot', { headers: headers() }, 401, '请选择演示身份。')
  await invalid(
    'actions',
    { ...post, headers: { ...headers(alice), Origin: 'https://example.invalid' } },
    403,
    '仅允许本机同源操作。'
  )
  await invalid('missing', { headers: headers(alice) }, 404, '操作不存在。')
  for (const path of ['snapshot/', 'Snapshot', 'materials/-1', 'actions'])
    await invalid(path, { headers: headers(alice) }, 404, '操作不存在。')
  await invalid('snapshot', { headers: headers(2147483648) }, 403, '成员不在当前工作范围内。')
  await invalid('actions', post, 400, '缺少操作标识。')
  const options = { ...post, headers: { ...headers(alice), 'Idempotency-Key': crypto.randomUUID() } }
  await invalid('actions', { ...options, body: '{' }, 400, '请求内容无法读取。')
  await invalid('actions', options, 400, '请检查必填项、日期和内容长度。')
  const oversized = 'x'.repeat(3 * 1024 * 1024 + 1)
  for (let i = 0; i < 5; i++) {
    await invalid('actions', { ...options, body: oversized }, 413, '请求过大。')
  }
  const chunked = (value: string) => ({
    ...options,
    duplex: 'half' as const,
    body: new ReadableStream<Uint8Array<ArrayBuffer>>({
      start(controller) {
        const bytes = new TextEncoder().encode(value)
        for (let i = 0; i < bytes.length; i += 65536) controller.enqueue(bytes.slice(i, i + 65536))
        controller.close()
      },
    }),
  })
  await invalid('actions', chunked(oversized), 413, '请求过大。')
  await invalid('actions', chunked('{}'), 400, '请检查必填项、日期和内容长度。')
  await assert.rejects(see(2147483647), { status: 403 })
  await assert.rejects(run(admin, { type: 'roles', member: outsider, roles: ['analyst'] }), { status: 403 })
  await assert.rejects(run(alice, { type: 'submit', content: '时间', occurred: date(1) }), { status: 400 })
})

test('2 MB 附件按字节校验，超限整笔回滚，失败的键可重试', async () => {
  const bytes = Buffer.alloc(2 * 1024 * 1024, 255)
  const token = crypto.randomUUID()
  const upload = (data: Buffer, name = '合同.bin') =>
    run(
      bob,
      {
        type: 'submit',
        content: '大小边界',
        material: { name, base64: data.toString('base64') },
      },
      token
    )
  const count = (await see(bob)).leads.length
  await assert.rejects(upload(Buffer.from('a'), '../非法'), { status: 400 })
  await assert.rejects(upload(Buffer.concat([bytes, Buffer.from([0])])), { status: 400 })
  assert.equal((await see(bob)).leads.length, count)
  const id = await upload(bytes)
  const s = await see(bob)
  assert.equal(s.leads.length, count + 1)
  assert.equal(s.leads[0].reviewOn, null)
  assert.equal(s.leads[0].occurred, today)
  assert.equal(s.leads[0].revision, 1)
  const item = s.files.find((f) => f.leadId === id)!
  assert.equal(Buffer.compare(Buffer.from(await (await file(bob, item.id)).arrayBuffer()), bytes), 0)
  await assert.rejects(file(auditor, item.id), { status: 403 })
})

test('批量含过期版本时新记录不变，角色撤销受未结任务约束', async () => {
  const a = await submit(alice),
    b = await submit(alice)
  const op: Command = { type: 'process', op: 'tag', body: '客户走访', leads: [ref(a)] }
  await run(manager, op)
  await assert.rejects(run(manager, { ...op, leads: [ref(b), ref(a)] }), { status: 409 })
  await assert.rejects(run(manager, { ...op, leads: [ref(b), ref(b)] }), { status: 400 })
  const s = await see(alice)
  assert.equal(s.leads.find((l) => l.id === b)?.revision, 1)
  assert.equal(s.leads.find((l) => l.id === a)?.tags, '客户走访')
  assert.equal(s.events.filter((e) => e.leadId === b).length, 1)
  const id = await run(manager, { ...op, op: 'ask', leads: [ref(b)], target: helper, date: today })
  await assert.rejects(run(admin, { type: 'roles', member: helper, roles: ['employee'], excludedPermissions: ['assist'] }), /协作待办/)
  await assert.rejects(run(admin, { type: 'roles', member: manager, roles: [], extraPermissions: ['stats'] }), /转交/)
  await run(helper, { type: 'reply', id, body: '答复' })
})

test('角色组合、单项限制与统计授权分层，保存后按新权限鉴权', async () => {
  const [owner, member, , , , , , administrator] = (await createArea(pool, '角色'+stamp))!
  const own = await submit(member)
  const other = await submit(owner)
  const initial = await see(member)
  assert.deepEqual(initial.me.roles, ['employee'])
  assert.deepEqual(initial.me.permissions, ['submit', 'assist'])
  assert.deepEqual(initial.access.extraPermissions, ['stats'])
  assert.deepEqual(initial.access.roles.map(x=>x.role), ['employee','analyst','projectOwner','contributionReviewer','administrator'])
  const assign = (roles:Extract<Command,{type:'roles'}>['roles'], excludedPermissions:typeof initial.me.permissions=[], extraPermissions:typeof initial.me.permissions=[]) =>
    run(administrator,{type:'roles', member, roles, excludedPermissions, extraPermissions})
  await assign(['employee','projectOwner'],['assist','publish'],['stats'])
  const limited = await see(member)
  assert.deepEqual(limited.me.roles,['employee','projectOwner'])
  assert.deepEqual(limited.me.permissions,['submit','audit','stats'])
  assert.ok(limited.stats)
  assert.ok(limited.leads.some(l=>l.id===own))
  assert.ok(!limited.leads.some(l=>l.id===other))
  assert.deepEqual((await people()).find(p=>p.id===member), limited.me)
  assert.deepEqual((await see(owner)).members.find(p=>p.id===member),limited.me)
  await assert.rejects(run(member,{type:'publish',code:'PR-ERR',name:'项目',customer:'示例',summary:'摘要',launched:today}),{status:403})
  await assert.rejects(run(member,{type:'reply',id:1,body:'不允许'}),/无此/)
  await assert.rejects(run(member,{type:'roles',member,roles:['administrator']}),{status:403})
  await assert.rejects(assign(['employee'],[],['admin']),{status:400})
  await assert.rejects(assign(['employee'],['assist','submit']),{status:400})
  await assert.rejects(assign(['analyst'],['admin']),{status:400})
  await assert.rejects(assign([]),{status:400})
  await assert.rejects(run(administrator,{type:'roles',member:administrator,roles:['analyst']}),/保留自己的管理权限/)
  assert.deepEqual((await see(member)).me,limited.me)
  await assign(['analyst'])
  const analyst = await see(member)
  assert.equal(analyst.stats,null)
  assert.ok(analyst.leads.some(l=>l.id===other))
  await assert.rejects(submit(member),{status:403})
  await assign(['administrator'])
  assert.deepEqual((await see(member)).me.permissions,['admin'])
  assert.ok(!(await see(member)).leads.some(l=>l.id===other))
  await assign([],[],['stats'])
  const stats = await see(member)
  assert.deepEqual(stats.me.roles,[])
  assert.ok(stats.stats)
  assert.ok(!stats.leads.some(l=>l.id===other))
  const [rows]=await pool.query('SELECT roles FROM members WHERE id=?',[member])
  assert.deepEqual(rows,[{roles:['stats']}])
})

for (const order of ['先退回再换岗', '先换岗再退回']) {
  test(order + '，按当前资格重提，拒绝时不改申请，恢复后可继续', async () => {
    const [, applicant, , , , owner, , administrator] = (await createArea(pool, order + stamp))!
    const lead = await submit(applicant)
    const projectId = await run(owner, {
      type: 'publish', code: 'HX-1', name: '移交测试', customer: '示例', launched: today, summary: '核对在途申请',
    })
    const apply: Command = { type: 'apply', ids: [lead], projectId, reason: '参与调研' }
    const id = await run(applicant, apply)
    const transfer = () => run(administrator, { type: 'roles', member: applicant, roles: ['analyst'] })
    const sendBack = () =>
      run(owner, { type: 'judge', claim: ref(id), step: 'audit', result: 'return', body: '补充材料' })
    const steps = order === '先退回再换岗' ? [sendBack, transfer] : [transfer, sendBack]
    for (const step of steps) await step()

    const snapshot = await see(applicant)
    assert.ok(!snapshot.me.permissions.includes('submit'))
    const claim = snapshot.claims.find((c) => c.id === id)!
    assert.equal(claim.status, '待补充')
    const retry: Command = { ...apply, revision: claim.revision, reason: '已补充' }
    await assert.rejects(run(applicant, retry), { status: 403 })
    assert.deepEqual((await see(applicant)).claims.find((c) => c.id === id), claim)
    await run(administrator, { type: 'roles', member: applicant, roles: ['employee'] })
    await run(applicant, retry)
    assert.equal((await see(applicant)).claims.find((c) => c.id === id)?.status, '待初审')
  })
}
