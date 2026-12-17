import { test } from 'node:test'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import assert from 'node:assert/strict'
import { connect, migrate, testEnvironment } from '../数据库/store.ts'
import { dll, freePort, start } from './server.ts'
import { client } from './client.ts'

const run = (env: NodeJS.ProcessEnv, ...args: string[]) =>
  promisify(execFile)('dotnet', [dll, ...args], {
    env,
    windowsHide: true,
    timeout: 15000,
    encoding: 'utf8',
  })

test('重复启动仅复用本目录同一个库，不接管其他进程或不同数据库', async () => {
  const env = testEnvironment(await freePort())
  const service = await start('dotnet', [dll], env)
  try {
    assert.match((await run(env)).stdout, /已在运行/)
    await assert.rejects(run({ ...env, MYSQL_DATABASE: env.MYSQL_DATABASE + '_another' }), /已占用.*PORT/)
    assert.equal(
      (await fetch(service.url + '/api/instance', { method: 'HEAD', headers: { 'X-Hub': 'demo' } })).status,
      204
    )
  } finally {
    await service.close()
  }

  const foreign = createServer((_req, res) =>
    res.writeHead(204, { 'X-Opportunity-Hub': 'another-workspace' }).end()
  )
  foreign.listen(Number(env.PORT), '127.0.0.1')
  try {
    await once(foreign, 'listening')
    await assert.rejects(run(env), /已占用.*PORT/)
    assert.ok(foreign.listening)
    await assert.rejects(run({ ...env, PORT: '65536' }), /PORT 必须/)
  } finally {
    foreign.close()
  }
})

test('角色模拟同名不重复，重启后完整读取已保存的快照', async () => {
  const env = testEnvironment(await freePort())
  const pool = connect(true)
  try {
    await migrate(pool)
  } finally {
    await pool.end()
  }
  const area = '模拟' + crypto.randomUUID()
  assert.match((await run(env, '--simulate', area)).stdout, /完成业务操作/)
  const read = async () => {
    const service = await start('dotnet', [dll], env)
    try {
      const api = client(service.url)
      const people = (await api.people()).filter((p) => p.areaName === area)
      assert.equal(people.length, 8)
      return await api.see(people.find((p) => p.primaryOwner)!.id)
    } finally {
      await service.close()
    }
  }
  const snapshot = await read()
  assert.equal(snapshot.leads.length, 24)
  assert.equal(snapshot.requests.length, 4)
  assert.equal(snapshot.projects.length, 3)
  assert.equal(snapshot.stats?.recognized, 1)
  assert.equal(snapshot.stats?.related, 3)
  assert.equal(snapshot.events.filter((e) => e.kind === '登记').length, 24)
  assert.equal(
    snapshot.requests.find((r) => r.ids.length === 3)?.assignee,
    snapshot.members.find((m) => m.name === '江一帆')?.id
  )
  assert.ok(snapshot.events.every((e) => e.created.slice(0, 10) <= snapshot.today))
  assert.match((await run(env, '--simulate', area)).stdout, /保留现有记录/)
  assert.deepEqual(await read(), snapshot)
})
