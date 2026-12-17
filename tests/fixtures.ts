import type { Pool } from 'mysql2/promise'
import type { Permission } from '../frontend/src/domain.ts'
import { rows, write, transaction } from '../数据库/store.ts'

const defaults: Record<string, Permission[]> = {
  林知夏: ['submit', 'review', 'assist', 'publish', 'audit', 'confirm', 'stats', 'admin'],
  许明远: ['submit', 'assist'],
  苏清禾: ['submit'],
  江一帆: ['assist', 'submit'],
  周予安: ['review', 'stats'],
  沈嘉禾: ['publish', 'audit'],
  贺云川: ['confirm', 'stats'],
  吴晓棠: ['admin'],
}
export async function createArea(pool: Pool, name: string, people = defaults) {
  return transaction(pool, async (c) => {
    const [old] = await rows<{ id: number }>(c, 'SELECT id FROM areas WHERE name=?', [name])
    if (old) return null
    const area = await write(c, 'INSERT INTO areas (name) VALUES (?)', [name])
    const users: number[] = []
    for (const [n, permissions] of Object.entries(people)) {
      users.push(
        await write(c, 'INSERT INTO members (area,name,roles,primaryOwner) VALUES (?,?,?,?)', [
          area,
          n,
          JSON.stringify(permissions),
          users.length === 0 ? 1 : 0,
        ])
      )
    }
    return users
  })
}
