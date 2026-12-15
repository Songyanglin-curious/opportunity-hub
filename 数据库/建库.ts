import { readFileSync } from 'node:fs'
import type { RowDataPacket } from 'mysql2/promise'
import { connect, migrate } from '../服务/存储.ts'
const pool = connect()
try {
  await migrate(pool)
  console.log('商机汇数据表已就绪。')
  if (process.argv.includes('--sample')) {
    const sql = readFileSync(new URL('./演示数据.sql', import.meta.url), 'utf8')
    // SQL 内含事务和会话变量。仅逐句执行内置样例，应用连接不开放多语句查询。
    const conn = await pool.getConnection()
    try {
      for (const statement of sql.split(/;\s*$/m)) {
        if (statement.trim()) await conn.query(statement)
      }
      const [rows] = await conn.query<RowDataPacket[]>('SELECT @hub_seed AS loaded')
      console.log(rows[0].loaded ? '固定示例已载入。' : '库中已有记录，已跳过示例数据。')
    } catch (error) {
      await conn.rollback()
      throw error
    } finally {
      conn.release()
    }
  }
} finally {
  await pool.end()
}
