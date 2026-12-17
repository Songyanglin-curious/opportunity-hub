import { once } from 'node:events'
import { createServer } from 'node:net'
import { spawn, type ChildProcess } from 'node:child_process'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export const dll = resolve('backend/Hub.Api/bin/Debug/net10.0/Hub.Api.dll')

export async function freePort() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const address = socket.address()
  if (!address || typeof address === 'string') throw Error('无法分配测试端口')
  await new Promise<void>((resolve, reject) => socket.close((e) => (e ? reject(e) : resolve())))
  return address.port
}

export async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return
  const closed = once(child, 'close')
  child.kill()
  await closed
}

export async function start(command: string, args: string[], env: NodeJS.ProcessEnv, cwd = process.cwd()) {
  const child = spawn(command, args, { env, cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout.on('data', (line) => {
    output += line
  })
  child.stderr.on('data', (line) => {
    output += line
  })
  const url = 'http://127.0.0.1:' + env.PORT
  try {
    await once(child, 'spawn')
    for (let i = 0; i < 150; i++) {
      if (child.exitCode !== null) break
      if (output.includes(url)) {
        const response = await fetch(url + '/api/instance', {
          method: 'HEAD',
          headers: { 'X-Hub': 'demo' },
          signal: AbortSignal.timeout(1500),
          redirect: 'error',
        })
        if (response.status === 204) return { url, child, close: () => stop(child) }
      }
      await delay(100)
    }
    throw Error('测试服务启动失败 ' + output)
  } catch (e) {
    if (child.pid) await stop(child)
    throw e
  }
}
