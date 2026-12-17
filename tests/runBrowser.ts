import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { connect, migrate, testEnvironment } from '../数据库/store.ts'
import { dll, freePort, start } from './server.ts'

const run = promisify(execFile)
const cli = fileURLToPath(import.meta.resolve('@playwright/cli/playwright-cli.js'))
const session = 'hub-' + randomUUID().slice(0, 8)
const area = '验收-' + session
const env = testEnvironment(await freePort())
const pool = connect(true)
try {
  await migrate(pool)
} finally {
  await pool.end()
}
await run('dotnet', [dll, '--simulate', area], { env, windowsHide: true })
const service = await start('dotnet', [dll], env)
async function browser(...args: string[]) {
  const { stdout } = await run(process.execPath, [cli, '-s=' + session, ...args], {
    windowsHide: true,
    timeout: 120000,
    maxBuffer: 8 * 1024 * 1024,
  })
  if (stdout.includes('### Error')) throw Error(stdout)
  return stdout
}
try {
  const url = service.url + '/?testArea=' + encodeURIComponent(area)
  await browser('open', url, '--browser', 'chrome')
  try {
    await browser('snapshot')
    const result = await browser('run-code', '--filename=tests/browser.js')
    if (!result.includes('"width":1440') || !result.includes('"width":390')) throw Error(result)
    console.log(result.split('### Ran')[0])
    const errors = await browser('console', 'error')
    if (!errors.includes('Errors: 0')) throw Error(errors)
  } finally {
    await browser('close')
  }
} finally {
  await service.close()
}
