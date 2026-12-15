import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { connect } from '../服务/存储.ts'
import type { RowDataPacket } from 'mysql2/promise'

const id = '2026-12-15-商机汇初始结构'
const file = 'docs/persistence-changes/' + id
const pool = connect(process.argv.includes('--test-db'))
try {
  const [tables] = await pool.query<RowDataPacket[]>("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")
  const names = tables.map((t) => String(Object.values(t)[0])).sort()
  if (!names.length) throw Error('库中没有业务表，请先初始化。')
  const schema: Record<string, string> = {}
  for (const name of names) {
    const [rows] = await pool.query<RowDataPacket[]>('SHOW CREATE TABLE ??', [name])
    schema[name] = rows[0]['Create Table'].replace(/ AUTO_INCREMENT=\d+/, '')
  }
  const json = JSON.stringify(schema, null, 2) + '\n'
  const digest = createHash('sha256').update(json).digest('hex')
  const block = [
    '```yaml persistence-change',
    'schemaVersion: 1',
    'id: ' + id,
    'baseline: true',
    'changes:',
    '  - root: opportunity_hub',
    '    previous: null',
    '    after: ' + digest,
    '    decision: same-version',
    '```',
  ].join('\n')
  if (process.argv.includes('--baseline')) {
    if (existsSync(file + '.schema.json') || existsSync(file + '.md')) throw Error('已有记录，拒绝覆盖。')
    const template = readFileSync('数据库/基线模板.txt', 'utf8').replace(/\r\n/g, '\n')
    writeFileSync(file + '.schema.json', json, { flag: 'wx' })
    writeFileSync(file + '.md', template.replace('{{机器声明}}', block), { flag: 'wx' })
  }
  const snapshot = readFileSync(file + '.schema.json', 'utf8').replace(/\r\n/g, '\n')
  const declaration = readFileSync(file + '.md', 'utf8').replace(/\r\n/g, '\n')
  if (snapshot !== json || !declaration.includes(block))
    throw Error('MySQL 结构与基线不符，请核对差异并记录变更。')
  console.log(`已核对 ${names.length} 张表，SHA-256 ${digest}`)
} finally {
  await pool.end()
}
