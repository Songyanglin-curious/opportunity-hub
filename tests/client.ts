import assert from 'node:assert/strict'
import type { ActionResult, Actor, Command, Snapshot } from '../frontend/src/domain.ts'

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function client(url: string) {
  const base = new URL(url)
  assert.ok(
    base.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(base.hostname),
    '仅允许本机测试地址'
  )
  const headers = (actor?: number) => ({ 'X-Hub': 'demo', ...(actor ? { 'X-Actor': String(actor) } : {}) })
  const request = (path: string, init: RequestInit = {}) =>
    fetch(base.origin + '/api/' + path, { redirect: 'error', signal: AbortSignal.timeout(15000), ...init })

  async function checked(response: Response) {
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    if (response.ok) return response
    const data = await response.json()
    assert.deepEqual(Object.keys(data), ['message'])
    assert.equal(typeof data.message, 'string')
    throw new HttpError(response.status, data.message)
  }
  async function json<T>(path: string, init: RequestInit): Promise<T> {
    const res = await checked(await request(path, init))
    assert.equal(res.status, 200)
    assert.match(res.headers.get('content-type')!, /^application\/json/)
    return res.json()
  }
  return {
    request,
    headers,
    people: () => json<Actor[]>('people', { headers: headers() }),
    see: (actor: number) => json<Snapshot>('snapshot', { headers: headers(actor) }),
    file: async (actor: number, id: number) =>
      checked(await request('materials/' + id, { headers: headers(actor) })),
    async run(actor: number, cmd: Command, token: string = crypto.randomUUID()) {
      const data = await json<ActionResult>('actions', {
        method: 'POST',
        headers: {
          ...headers(actor),
          'Content-Type': 'application/json',
          'Idempotency-Key': token,
          Origin: base.origin,
        },
        body: JSON.stringify(cmd),
      })
      assert.deepEqual(Object.keys(data), ['id'])
      assert.ok(Number.isSafeInteger(data.id) && data.id > 0)
      return data.id
    },
  }
}
