// Windows 本机开发实例。复用已安装程序，跳过系统配置和服务注册。
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
import { parseEnv } from 'node:util'
import mysql from 'mysql2/promise'

const home = resolve('.local/mysql')
const data = join(home, 'data')
const env = join(home, 'local.env')
const boot = join(home, 'first.sql')
const admin = join(home, 'admin.cnf')
const log = join(home, 'mysql.log')
const base = join(process.env.ProgramFiles || 'C:/Program Files', 'MySQL')
const bin =
  process.env.MYSQL_BIN ||
  (existsSync(base) &&
    readdirSync(base)
      .filter((d) => d.startsWith('MySQL Server ') && existsSync(join(base, d, 'bin/mysqld.exe')))
      .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
      .map((d) => join(base, d, 'bin'))[0])
if (!bin) throw Error('请将 MYSQL_BIN 指向已安装的 MySQL bin 目录，或通过 .env 接入现有库。')
// 同一台电脑可以保留多个检出目录。首次选定端口后，后续启停沿用本目录的配置。
const port = Number(
  existsSync(env) ? parseEnv(readFileSync(env, 'utf8')).MYSQL_PORT : process.env.HUB_MYSQL_PORT || 33306
)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('本机 MySQL 端口必须在 1 到 65535 之间。')
const host = '127.0.0.1'
const exe = join(bin, 'mysqld.exe')
const password = () => randomBytes(24).toString('hex')
async function instancePidFile() {
  if (!existsSync(env)) return false
  const conf = parseEnv(readFileSync(env, 'utf8'))
  try {
    const conn = await mysql.createConnection({
      host,
      port,
      serverPublicKey: readFileSync(join(data, 'public_key.pem')),
      user: 'hub',
      password: conf.MYSQL_PASSWORD,
      database: 'opportunity_hub',
      connectTimeout: 1200,
    })
    try {
      // @@datadir 在部分 Windows 主机上会丢失非 ASCII 字符。用磁盘上的实例标识核对启动和关闭目标。
      const localId = readFileSync(join(data, 'auto.cnf'), 'utf8').match(/^server-uuid=([\da-f-]+)\s*$/im)?.[1]
      const [rows] = await conn.query<mysql.RowDataPacket[]>('SELECT @@server_uuid AS uuid, @@pid_file AS pidFile')
      if (!localId || localId !== rows[0].uuid) return false
      return join(data, basename(rows[0].pidFile))
    } finally {
      await conn.end()
    }
  } catch {
    return false
  }
}
const running = await instancePidFile()
if (process.argv.includes('--stop')) {
  if (!running) throw Error('专用实例未运行或无法确认其数据目录。')
  const stop = spawnSync(join(bin, 'mysqladmin.exe'), ['--defaults-file=admin.cnf', 'shutdown'], {
    cwd: home,
    windowsHide: true,
    stdio: 'inherit',
  })
  if (stop.status !== 0) process.exit(stop.status ?? 1)
  // mysqladmin 可能先于 InnoDB 释放文件锁返回，立即重启会争用 ibdata1。
  for (let i = 0; i < 120 && existsSync(running); i++) await wait(250)
  if (existsSync(running)) throw Error('实例仍在关闭，请检查 ' + log)
  console.log('本机 MySQL 已停止，端口', port)
  process.exit(0)
}
if (running) {
  if (existsSync(boot)) unlinkSync(boot)
  console.log('本机 MySQL 已就绪，端口', port)
  process.exit(0)
}
await new Promise<void>((done, fail) => {
  const socket = createServer()
  socket.once('error', () => fail(Error(`${port} 已占用，未修改已有服务。`)))
  socket.listen(port, host, () => socket.close(() => done()))
})
mkdirSync(home, { recursive: true })
// Windows 上 mysqld 会再次启动子进程。只传 ASCII 相对路径，避免重建命令行时截断中文目录。
const args = [
  '--no-defaults',
  '--datadir=.',
  '--pid-file=hub.pid',
  '--log-error=../mysql.log',
  '--bind-address=' + host,
  '--port=' + port,
  '--mysqlx=0',
  '--secure-file-priv=NULL',
  '--skip-log-bin',
  '--innodb-buffer-pool-size=64M',
]
if (!existsSync(data)) {
  const userKey = password()
  const rootKey = password()
  writeFileSync(
    env,
    [
      'MYSQL_HOST=' + host,
      'MYSQL_PORT=' + port,
      'MYSQL_USER=hub',
      'MYSQL_PASSWORD=' + userKey,
      'MYSQL_DATABASE=opportunity_hub',
      '',
    ].join('\n'),
    { flag: 'wx' }
  )
  writeFileSync(admin, '[client]\nhost=' + host + '\nport=' + port + '\nuser=root\npassword=' + rootKey + '\n', {
    flag: 'wx',
  })
  writeFileSync(
    boot,
    [
      "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + rootKey + "';",
      'CREATE DATABASE IF NOT EXISTS opportunity_hub CHARACTER SET utf8mb4;',
      'CREATE DATABASE IF NOT EXISTS opportunity_hub_test CHARACTER SET utf8mb4;',
      "CREATE USER IF NOT EXISTS 'hub'@'localhost' IDENTIFIED BY '" + userKey + "';",
      "GRANT SELECT, INSERT, DELETE, UPDATE, CREATE, REFERENCES ON opportunity_hub.* TO 'hub'@'localhost';",
      "GRANT SELECT, INSERT, DELETE, UPDATE, CREATE, REFERENCES ON opportunity_hub_test.* TO 'hub'@'localhost';",
    ].join('\n') + '\n',
    { flag: 'wx' }
  )
  mkdirSync(data)
  const init = spawnSync(exe, [...args, '--initialize-insecure'], {
    cwd: data,
    stdio: 'inherit',
    windowsHide: true,
  })
  if (init.status !== 0) throw Error('初始化失败，请检查 ' + log)
}
if (!existsSync(admin) || !existsSync(env)) throw Error('本机配置不完整，拒绝接管其他实例。')
const child = spawn(exe, [...args, ...(existsSync(boot) ? ['--init-file=../first.sql'] : [])], {
  cwd: data,
  detached: true,
  windowsHide: true,
  stdio: 'ignore',
})
child.unref()
for (let i = 0; i < 80; i++) {
  await wait(350)
  if (await instancePidFile()) {
    if (existsSync(boot)) unlinkSync(boot)
    console.log('独立 MySQL 实例已就绪，端口', port)
    process.exit(0)
  }
  if (child.exitCode !== null) break
}
throw Error('MySQL 启动失败，请检查 ' + log)
