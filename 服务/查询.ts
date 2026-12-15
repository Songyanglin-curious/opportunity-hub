import type { Pool } from 'mysql2/promise'
import { shanghai, type Actor, type Lead, type Snapshot, type RequestItem, type Claim } from '../共享/契约.ts'
import { rows, transaction, type Conn } from './存储.ts'
import { check, member } from './校验.ts'

export const directory = (pool: Pool) =>
  transaction(pool, (c) =>
    rows<Actor>(
      c,
      `SELECT m.*, a.name areaName
  FROM members m JOIN areas a ON m.area=a.id ORDER BY a.id,m.id`
    )
  )

async function stats(c: Conn, area: number, today: string): Promise<Snapshot['stats']> {
  const days = await rows<{ date: string; total: number }>(
    c,
    `SELECT DATE(created) AS date,COUNT(*) total FROM leads
    WHERE area=? GROUP BY DATE(created) ORDER BY date`,
    [area]
  )
  const stages = await rows<{ stage: Lead['status']; total: number }>(
    c,
    `SELECT
    IF(status='待复看' AND reviewOn<=?,'待研判',status) stage,COUNT(*) total FROM leads
    WHERE area=? GROUP BY stage`,
    [today, area]
  )
  const [counts] = await rows<{ requests: number; applications: number; related: number; recognized: number }>(
    c,
    `SELECT
    (SELECT COUNT(*) FROM requests WHERE area=?) requests,
    COUNT(*) applications,
    (SELECT COUNT(*) FROM evidence e JOIN claims c ON c.id=e.claimId JOIN projects p ON p.id=c.projectId
      WHERE p.area=? AND e.related=1 AND c.status IN ('待复核','已认定','未认定')) related,
    COUNT(DISTINCT IF(c.status='已认定', c.applicant, NULL)) recognized
    FROM claims c JOIN projects p ON c.projectId=p.id WHERE p.area=?`,
    [area, area, area]
  )
  return { days, stages: stages.map((s) => ({ status: s.stage, total: s.total })), ...counts }
}

export async function snapshot(pool: Pool, actor: number, day = shanghai().slice(0, 10)): Promise<Snapshot> {
  return transaction(pool, async (c) => {
    const me = await member(c, actor)
    const review = me.roles.includes('review')
    const area = me.area
    const members = await rows<Actor>(
      c,
      `SELECT m.*,a.name areaName FROM members m JOIN areas a ON m.area=a.id
      WHERE m.area=? ORDER BY m.id`,
      [area]
    )
    const leads = await rows<Lead>(
      c,
      `SELECT * FROM leads WHERE area=? AND (? OR author=?) ORDER BY created DESC,id DESC`,
      [area, review, actor]
    )
    const ids = leads.map((l) => l.id)
    const events: Snapshot['events'] = ids.length
      ? await rows(
          c,
          `SELECT a.id,a.actor,a.kind,a.created,al.leadId,
      CASE WHEN ? THEN a.body WHEN a.kind='请求核实' THEN '已请协作人核实' WHEN a.kind='核实回复' THEN '已收到回复，等待研判'
        WHEN a.kind='转交' THEN '已变更经办人' ELSE a.body END AS body
      FROM activities a JOIN activity_leads al ON al.activityId=a.id WHERE al.leadId IN (?)
      ORDER BY a.created DESC,a.id DESC`,
          [review, ids]
        )
      : []
    const files: Snapshot['files'] = ids.length
      ? await rows(c, 'SELECT id,leadId,name FROM materials WHERE leadId IN (?)', [ids])
      : []
    const requests = await rows<RequestItem>(
      c,
      `SELECT * FROM requests WHERE area=? AND (? OR assignee=?) ORDER BY created DESC,id DESC`,
      [area, review, actor]
    )
    const linked = review
      ? await rows<{ requestId: number; leadId: number }>(
          c,
          `SELECT rl.* FROM request_leads rl JOIN requests r ON rl.requestId=r.id WHERE r.area=?`,
          [area]
        )
      : []
    for (const r of requests) r.ids = linked.filter((l) => l.requestId === r.id).map((l) => l.leadId)
    const projects: Snapshot['projects'] = await rows(
      c,
      'SELECT * FROM projects WHERE area=? ORDER BY created DESC,id DESC',
      [area]
    )
    const canAudit = me.roles.includes('audit')
    const canConfirm = me.roles.includes('confirm')
    const claims = await rows<Claim>(
      c,
      `SELECT c.* FROM claims c JOIN projects p ON c.projectId=p.id WHERE p.area=?
      AND (c.applicant=? OR ? OR (? AND c.status IN ('待复核','已认定','未认定'))) ORDER BY c.updated DESC,c.id DESC`,
      [area, actor, canAudit, canConfirm]
    )
    const claimIds = claims.map((a) => a.id)
    const evidence: Snapshot['evidence'] = claimIds.length
      ? await rows(
          c,
          `SELECT e.*,l.customer,l.content,l.created
      FROM evidence e JOIN leads l ON e.leadId=l.id WHERE e.claimId IN (?) ORDER BY l.id`,
          [claimIds]
        )
      : []
    const decisions: Snapshot['decisions'] = claimIds.length
      ? await rows(c, `SELECT * FROM decisions WHERE claimId IN (?) ORDER BY created DESC,id DESC`, [claimIds])
      : []
    return {
      today: day,
      me,
      members,
      leads,
      events,
      files,
      requests,
      projects,
      claims,
      evidence,
      decisions,
      stats: me.roles.includes('stats') ? await stats(c, area, day) : null,
    }
  })
}
export function material(pool: Pool, actor: number, id: number) {
  return transaction(pool, async (c) => {
    const me = await member(c, actor)
    const [file] = await rows<{ name: string; payload: Buffer }>(
      c,
      `SELECT f.name,f.payload FROM materials f JOIN leads l ON l.id=f.leadId
      WHERE f.id=? AND l.area=? AND (l.author=? OR ?)`,
      [id, me.area, actor, me.roles.includes('review')]
    )
    check(file, '当前身份无权查看材料。', 403)
    return file
  })
}
