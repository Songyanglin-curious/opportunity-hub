import { createServer, type IncomingMessage, type Server } from 'node:http'
import { once } from 'node:events'
import type { Pool } from 'mysql2/promise'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { z } from 'zod'
import { connect, instanceId, port } from './存储.ts'
import { check, Fault } from './校验.ts'
import { execute } from './操作.ts'
import { directory, material, snapshot } from './查询.ts'

const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
}
async function body(req: IncomingMessage) {
  const contents: Buffer[] = []
  let length = 0
  for await (const part of req) {
    length += part.length
    check(length <= 3 * 1024 * 1024, '请求过大。', 413)
    contents.push(part)
  }
  try {
    return JSON.parse(Buffer.concat(contents).toString('utf8'))
  } catch {
    throw new Fault('请求内容无法读取。')
  }
}
export function app(pool: Pool) {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    )
    function json(data: unknown, status = 200) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    try {
      const host = req.headers.host
      const port = req.socket.localPort
      check(host === '127.0.0.1:' + port || host === 'localhost:' + port, '仅限本机演示。', 403)
      const path = new URL(req.url || '/', 'http://' + host).pathname
      if (path.startsWith('/api/')) {
        check(!req.headers.origin || req.headers.origin === 'http://' + host, '仅允许本机同源操作。', 403)
        check(req.headers['x-hub'] === 'demo', '请通过本机演示页面访问。', 403)
        if (path === '/api/instance' && req.method === 'HEAD') {
          res.writeHead(204, { 'X-Opportunity-Hub': instanceId })
          return res.end()
        }
        if (path === '/api/people' && req.method === 'GET') return json(await directory(pool))
        const actor = Number(req.headers['x-actor'])
        check(Number.isSafeInteger(actor) && actor > 0, '请选择演示身份。', 401)
        if (path === '/api/snapshot' && req.method === 'GET') return json(await snapshot(pool, actor))
        if (path === '/api/actions' && req.method === 'POST') {
          const token = z.uuid().safeParse(req.headers['idempotency-key'])
          check(token.success, '缺少操作标识。')
          return json({ id: await execute(pool, actor, await body(req), token.data) })
        }
        if (/^\/api\/materials\/\d+$/.test(path) && req.method === 'GET') {
          const file = await material(pool, actor, Number(path.split('/').at(-1)))
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
          })
          return res.end(file.payload)
        }
        throw new Fault('操作不存在。', 404)
      }
      const file = path === '/' ? '/index.html' : path
      check(
        req.method === 'GET' && /^\/(index\.html|mark\.svg|assets\/[\w.-]+\.(css|js|svg))$/.test(file),
        '页面不存在。',
        404
      )
      const buffer = await readFile('dist' + file).catch(() => {
        throw new Fault('请先运行 pnpm build。', 404)
      })
      res.writeHead(200, { 'Content-Type': mime[extname(file)] })
      res.end(buffer)
    } catch (error) {
      if (error instanceof Fault) return json({ message: error.message }, error.status)
      console.error('请求处理失败', (error as { code: string }).code || '内部错误')
      json({ message: '服务暂时不可用，请确认 MySQL 已启动并初始化。' }, 500)
    }
  })
}

async function sameInstance(url: string) {
  try {
    const response = await fetch(url + '/api/instance', {
      method: 'HEAD',
      headers: { 'X-Hub': 'demo' },
      redirect: 'error',
      signal: AbortSignal.timeout(1500),
    })
    return response.status === 204 && response.headers.get('X-Opportunity-Hub') === instanceId
  } catch {
    return false
  }
}

export async function listen(server: Server, target: number) {
  if (!Number.isInteger(target) || target < 1 || target > 65535) throw Error('PORT 必须是 1 到 65535 之间的整数。')
  const url = 'http://127.0.0.1:' + target
  try {
    // 直接尝试绑定，避免提前查端口后被另一进程抢占。
    await once(server.listen(target, '127.0.0.1'), 'listening')
    return { url, reused: false }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error
    if (await sameInstance(url)) return { url, reused: true }
    throw Error(`端口 ${target} 已占用，无法确认是当前商机汇实例。请换用空闲的 PORT 后运行 pnpm start。`)
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const pool = connect()
  const server = app(pool)
  try {
    const { url, reused } = await listen(server, port)
    if (reused) {
      await pool.end()
      console.log('商机汇已在运行，直接打开', url)
    } else {
      console.log('商机汇本机演示', url)
      for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => server.close(() => void pool.end()))
    }
  } catch (error) {
    await pool.end()
    console.error('启动失败。', error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
