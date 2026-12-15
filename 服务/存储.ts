import mysql from 'mysql2/promise'
import { createHash } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { parseEnv } from 'node:util'

const filename = existsSync('.env') ? '.env' : '.local/mysql/local.env'
const config = { ...(existsSync(filename) ? parseEnv(readFileSync(filename, 'utf8')) : {}), ...process.env }
export const port = Number(config.PORT || 4173)
// 标识当前检出的项目和数据库目标，不向探测请求返回本机路径或凭据。
export const instanceId = createHash('sha256')
  .update(JSON.stringify([import.meta.url, config.MYSQL_HOST, config.MYSQL_PORT || '3306', config.MYSQL_DATABASE, config.MYSQL_USER]))
  .digest('hex')
export type Conn = mysql.PoolConnection
export function connect(test = false) {
  const { MYSQL_HOST: host, MYSQL_DATABASE: db, MYSQL_USER: user, MYSQL_PASSWORD: password } = config
  if (!host || !db || !user || !password) throw Error('缺少 MySQL 配置。请运行 pnpm db:local 或配置 .env。')
  const database = test ? db + '_test' : db
  const key = config.MYSQL_PUBLIC_KEY || (filename !== '.env' && '.local/mysql/data/public_key.pem')
  return mysql.createPool({
    host,
    user,
    password,
    database,
    port: Number(config.MYSQL_PORT || 3306),
    dateStrings: true,
    charset: 'utf8mb4',
    connectionLimit: 8,
    serverPublicKey: key ? readFileSync(key) : undefined,
  })
}
export async function rows<T>(c: Conn, sql: string, params: unknown[] = []): Promise<T[]> {
  const [data] = await c.query<mysql.RowDataPacket[]>(sql, params)
  return data as T[]
}
export async function write(c: Conn, sql: string, params: unknown[] = []) {
  const [result] = await c.query<mysql.ResultSetHeader>(sql, params)
  return result.insertId
}
export async function transaction<T>(
  pool: mysql.Pool,
  fn: (c: Conn) => Promise<T>,
  mode: 'read' | 'write' = 'read'
) {
  const c = await pool.getConnection()
  try {
    // 范围锁的子查询可能已建立读视图。写请求排队后必须看到上一笔提交，快照查询则保持一致读。
    await c.query(
      mode === 'write'
        ? 'SET TRANSACTION ISOLATION LEVEL READ COMMITTED'
        : 'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
    )
    await c.beginTransaction()
    const value = await fn(c)
    await c.commit()
    return value
  } catch (err) {
    await c.rollback()
    throw err
  } finally {
    c.release()
  }
}
export async function migrate(pool: mysql.Pool) {
  const ddl = readFileSync(new URL('../数据库/初始结构.sql', import.meta.url), 'utf8')
  for (const sql of ddl.split(';')) if (sql.trim()) await pool.query(sql)
}
