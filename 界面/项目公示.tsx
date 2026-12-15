import { useState } from 'react'
import { ArrowRight, BriefcaseBusiness, ChevronRight, Settings2 } from 'lucide-react'
import { roleNames, type Actor, type Claim, type Role } from '../共享/契约.ts'
import { claimProgress } from '../共享/流程.ts'
import { Flow } from './办理进度.tsx'
import { Avatar, Badge, code, Empty, Footer, History, mine, SearchBox, Tabs, titleOf, useHub } from './公共.tsx'

export function Projects() {
  const { s, open, filter, name } = useHub()
  const [tab, set] = useState(filter || '项目公示')
  const [query, search] = useState('')
  const approval = s.me.roles.includes('audit') || s.me.roles.includes('confirm')
  const projects = s.projects.filter((p) =>
    [p.name, p.code, p.customer, p.summary].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  )
  const list = s.claims.filter((c) =>
    tab === '我的申请' ? c.applicant === s.me.id : mine(c, s) && c.applicant !== s.me.id
  )
  return (
    <section className="card">
      <div className="queue-head">
        <Tabs items={['项目公示', '我的申请', ...(approval ? ['待我审核'] : [])]} value={tab} set={set} />
        {tab === '项目公示' && <SearchBox value={query} set={search} placeholder="搜索项目或客户" />}
      </div>
      {tab === '项目公示' ? (
        <>
          {projects.map((p) => (
            <button key={p.id} className="project" onClick={() => open({ kind: '公示详情', id: p.id })}>
              <span className="tile green">
                <BriefcaseBusiness />
              </span>
              <span className="task-text">
                <small>
                  {p.code} · {p.customer}
                </small>
                <strong>{p.name}</strong>
                <small>{p.summary}</small>
              </span>
              <span className="right">
                <small>{p.created.slice(0, 10)} 公示</small>
                <span className="link">
                  查看详情
                  <ArrowRight />
                </span>
              </span>
            </button>
          ))}
          {!projects.length && <Empty>暂无匹配项目</Empty>}
        </>
      ) : (
        <>
          {list.map((c) => (
            <button className="task" key={c.id} onClick={() => open({ kind: '审核详情', id: c.id })}>
              <span className="task-text">
                <strong>{s.projects.find((p) => p.id === c.projectId)?.name}</strong>
                <small>
                  {name(c.applicant)} · {s.evidence.filter((e) => e.claimId === c.id).length} 条线索 ·{' '}
                  {c.updated.slice(0, 10)}
                </small>
              </span>
              <Badge>{c.status}</Badge>
              <ChevronRight />
            </button>
          ))}
          {!list.length && (
            <Empty>{tab === '我的申请' ? '从项目详情引用本人提交的历史线索' : '目前没有待审核的申请'}</Empty>
          )}
        </>
      )}
    </section>
  )
}
export function Publish() {
  const { s, send } = useHub()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const v = (key: string) => String(data.get(key))
        void send(
          {
            type: 'publish',
            code: v('code'),
            name: v('name'),
            customer: v('customer'),
            summary: v('summary'),
            launched: v('launched'),
          },
          '项目已公示'
        )
      }}
    >
      <div className="note">公示范围为{s.me.areaName}。仅填写已在外部立项的项目及可公开信息。</div>
      <label>
        项目编号 *<input name="code" maxLength={50} required />
      </label>
      <label>
        项目名称 *<input name="name" maxLength={120} required />
      </label>
      <label>
        相关客户 *<input name="customer" maxLength={120} required />
      </label>
      <label>
        立项日期 *<input type="date" name="launched" max={s.today} defaultValue={s.today} required />
      </label>
      <label>
        项目摘要 *<textarea name="summary" maxLength={3000} rows={4} required />
      </label>
      <Footer label="发布公示" />
    </form>
  )
}
export function ProjectDetail({ id }: { id: number }) {
  const { s, open, name } = useHub()
  const p = s.projects.find((p) => p.id === id)!
  const claims = s.claims.filter((c) => c.projectId === id)
  const own = claims.find((c) => c.applicant === s.me.id)
  return (
    <div className="detail">
      <small>
        {p.code} · {p.created.slice(0, 10)} 公示
      </small>
      <h2>{p.name}</h2>
      <p>{p.summary}</p>
      <dl>
        <dt>客户</dt>
        <dd>{p.customer}</dd>
        <dt>立项日期</dt>
        <dd>{p.launched}</dd>
        <dt>发布人</dt>
        <dd>{name(p.publisher)}</dd>
        <dt>公示范围</dt>
        <dd>{s.me.areaName}</dd>
      </dl>
      {own || s.me.roles.includes('submit') ? (
        <Flow flow={claimProgress(s, p, own)}>
          {own ? (
            <button className="btn small" onClick={() => open({ kind: '审核详情', id: own.id })}>
              查看我的申请
            </button>
          ) : (
            <button className="btn primary" onClick={() => open({ kind: '关联申请', id })}>
              申请关联线索
            </button>
          )}
        </Flow>
      ) : null}
      {!!claims.length && (
        <>
          <h3>关联申请</h3>
          {claims.map((c) => (
            <button key={c.id} className="selection" onClick={() => open({ kind: '审核详情', id: c.id })}>
              <div className="task-text">
                <strong>{name(c.applicant)}</strong>
                <small>{c.reason}</small>
              </div>
              <Badge>{c.status}</Badge>
              <ChevronRight />
            </button>
          ))}
        </>
      )}
    </div>
  )
}
export function Apply({ id }: { id: number }) {
  const { s, send } = useHub()
  const [query, set] = useState('')
  const old = s.claims.find((c) => c.projectId === id && c.applicant === s.me.id)
  const [ids, choose] = useState(s.evidence.filter((e) => e.claimId === old?.id).map((e) => e.leadId))
  const personal = s.leads.filter(
    (l) => l.author === s.me.id && [l.customer, l.content, code(l.id)].join(' ').includes(query.trim())
  )
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void send(
          {
            type: 'apply',
            projectId: id,
            ids,
            reason: String(new FormData(e.currentTarget).get('reason')),
            revision: old?.revision,
          },
          '申请已进入初审'
        )
      }}
    >
      <div className="note">{s.projects.find((p) => p.id === id)?.name}</div>
      <h3>选择本人线索 · 已选 {ids.length} 条</h3>
      <SearchBox placeholder="搜索本人线索，包括已办结的记录" value={query} set={set} />
      <div className="choices">
        {personal.map((l) => (
          <label className="selection" key={l.id}>
            <input
              type="checkbox"
              checked={ids.includes(l.id)}
              onChange={() => choose(ids.includes(l.id) ? ids.filter((n) => n !== l.id) : [...ids, l.id])}
            />
            <span className="task-text">
              <strong>{titleOf(l)}</strong>
              <small>
                {l.customer} · {l.created.slice(0, 10)}
              </small>
            </span>
          </label>
        ))}
        {!personal.length && <Empty>没有匹配的本人线索</Empty>}
      </div>
      <label>
        贡献说明 *<textarea name="reason" defaultValue={old?.reason} maxLength={3000} required rows={4} />
      </label>
      <Footer label={old ? '补充并重新提交' : '提交申请'} disabled={!ids.length} />
    </form>
  )
}
export function Judge({ claim: c }: { claim: Claim }) {
  const { s, send, open, name } = useHub()
  const evidence = s.evidence.filter((e) => e.claimId === c.id)
  const actionable = mine(c, s) && s.me.id !== c.applicant
  const audit = c.status === '待初审'
  const [ids, set] = useState<number[]>([])
  const [result, choose] = useState<'accept' | 'reject' | 'return'>('accept')
  const project = s.projects.find((p) => p.id === c.projectId)!
  return (
    <div className="detail">
      <Badge>{c.status}</Badge>
      <h2>{project.name}</h2>
      <Flow key={c.revision} flow={claimProgress(s, project, c)}>
        {c.applicant === s.me.id && c.status === '待补充' && s.me.roles.includes('submit') && (
          <button className="btn primary" onClick={() => open({ kind: '关联申请', id: c.projectId })}>
            补充申请
          </button>
        )}
      </Flow>
      <p>
        {name(c.applicant)}　{c.reason}
      </p>
      <h3>{actionable && audit ? '逐条勾选确认相关的线索' : '引用的线索'}</h3>
      {evidence.map((e) => (
        <label className="selection" key={e.leadId}>
          {actionable && audit && (
            <input
              type="checkbox"
              aria-label={'关联 ' + code(e.leadId)}
              checked={ids.includes(e.leadId)}
              onChange={() => set(ids.includes(e.leadId) ? ids.filter((n) => n !== e.leadId) : [...ids, e.leadId])}
            />
          )}
          <span>
            <small>
              {code(e.leadId)} · {e.customer} · {e.created.slice(0, 10)}
            </small>
            <p>{e.content}</p>
          </span>
          {e.related !== null && (
            <Badge tone={e.related ? 'green' : 'gray'}>{e.related ? '已关联' : '未关联'}</Badge>
          )}
        </label>
      ))}
      {actionable && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void send(
              {
                type: 'judge',
                step: audit ? 'audit' : 'confirm',
                claim: { id: c.id, revision: c.revision },
                body: String(new FormData(e.currentTarget).get('comment')),
                result,
                ids,
              },
              '审核结果已记录'
            )
          }}
        >
          <label>
            审核决定
            <select value={result} onChange={(e) => choose(e.target.value as typeof result)}>
              <option value="accept">{audit ? '确认选中线索并送复核' : '认定贡献'}</option>
              <option value="reject">{audit ? '全部不相关' : '不认定贡献'}</option>
              <option value="return">退回补充</option>
            </select>
          </label>
          <label>
            审核依据 *<textarea name="comment" required maxLength={3000} rows={3} />
          </label>
          <Footer label={audit ? '提交初审' : '提交复核'} disabled={audit && result === 'accept' && !ids.length} />
        </form>
      )}
      <details className="flow-fold">
        <summary>全部审核记录</summary>
        <History
          items={s.decisions
            .filter((d) => d.claimId === c.id)
            .map((d) => ({
              ...d,
              title: name(d.actor) + ' · ' + d.outcome,
              body: d.body + (d.evidenceIds.length ? ' · ' + d.evidenceIds.map(code).join('、') : ''),
            }))}
        />
      </details>
    </div>
  )
}
export function Members() {
  const { s, open } = useHub()
  return (
    <section className="card">
      <div className="queue-head">
        <h2>{s.me.areaName}</h2>
        <small>{s.members.length} 位成员</small>
      </div>
      {s.members.map((m) => (
        <button key={m.id} className="task" onClick={() => open({ kind: '分配角色', id: m.id })}>
          <Avatar name={m.name} />
          <span className="task-text">
            <strong>
              {m.name}
              {m.primaryOwner ? ' · 默认收件人' : ''}
            </strong>
            <small>{m.roles.map((r) => roleNames[r]).join('、')}</small>
          </span>
          <Settings2 />
        </button>
      ))}
    </section>
  )
}
export function EditRoles({ actor }: { actor: Actor }) {
  const { send } = useHub()
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void send(
          { type: 'roles', member: actor.id, roles: new FormData(e.currentTarget).getAll('roles') as Role[] },
          '成员角色已更新'
        )
      }}
    >
      <div className="note">
        {actor.name} · {actor.areaName}
      </div>
      {Object.entries(roleNames).map(([key, label]) => (
        <label className="selection" key={key}>
          <input type="checkbox" name="roles" value={key} defaultChecked={actor.roles.includes(key as Role)} />
          {label}
        </label>
      ))}
      <Footer label="保存权限" />
    </form>
  )
}
