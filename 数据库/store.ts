import mysql from 'mysql2/promise'
import { readFileSync, existsSync } from 'node:fs'
import { parseEnv } from 'node:util'

const filename = existsSync('.env') ? '.env' : '.local/mysql/local.env'
const config = { ...(existsSync(filename) ? parseEnv(readFileSync(filename, 'utf8')) : {}), ...process.env }
export function testEnvironment(port: number): NodeJS.ProcessEnv {
  if (!config.MYSQL_DATABASE) throw Error('缺少测试库配置。')
  return { ...process.env, MYSQL_DATABASE: config.MYSQL_DATABASE + '_test', PORT: String(port) }
}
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
export async function transaction<T>(pool: mysql.Pool, fn: (c: Conn) => Promise<T>) {
  const c = await pool.getConnection()
  try {
    await c.beginTransaction()
    const result = await fn(c)
    await c.commit()
    return result
  } catch (e) {
    await c.rollback()
    throw e
  } finally {
    c.release()
  }
}
export async function migrate(pool: mysql.Pool) {
  const ddl = readFileSync(new URL('./初始结构.sql', import.meta.url), 'utf8')
  for (const sql of ddl.split(';')) if (sql.trim()) await pool.query(sql)
}
