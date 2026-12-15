import { useEffect, useState, type FormEvent } from 'react'
import {
  ClipboardCheck,
  CalendarClock,
  ChevronRight,
  Download,
  MessageSquarePlus,
  Tag,
  UserRoundPlus,
  X,
  RotateCcw,
  MessagesSquare,
} from 'lucide-react'
import { actions, dayAfter, effective, type Lead, type Operation, type Material } from '../共享/契约.ts'
import { leadProgress, requestProgress } from '../共享/流程.ts'
import { Flow } from './办理进度.tsx'
import {
  useHub,
  Badge,
  code,
  Empty,
  Pager,
  SearchBox,
  short,
  Tabs,
  titleOf,
  Footer,
  History,
  actorHeaders,
} from './公共.tsx'

const options = {
  ask: MessagesSquare,
  defer: CalendarClock,
  close: ClipboardCheck,
  assign: UserRoundPlus,
  tag: Tag,
  reopen: RotateCcw,
}
function Tools({ items, group = 'all' }: { items: Lead[]; group?: 'all' | 'primary' | 'more' }) {
  const { s, open } = useHub()
  if (!s.me.roles.includes('review') || !items.length) return null
  const valid = (op: Operation) =>
    items.every(
      (l) =>
        op === 'tag' ||
        (op === 'reopen'
          ? l.status === '已办结'
          : l.status !== '已办结' && (op === 'assign' || l.status !== '核实中'))
    )
  const ops: Operation[] =
    group === 'primary'
      ? ['close', 'ask', 'defer']
      : group === 'more'
        ? ['assign', 'tag', 'reopen']
        : (Object.keys(options) as Operation[])
  return (
    <div className="tools">
      {ops.filter(valid).map((op) => {
        const Icon = options[op]
        return (
          <button
            type="button"
            key={op}
            className={group === 'primary' && op === 'close' ? 'btn primary small' : 'btn small'}
            onClick={() => open({ kind: '联合研判', leads: items, op })}
          >
            <Icon />
            {actions[op]}
          </button>
        )
      })}
    </div>
  )
}
export function Leads() {
  const { s, name, filter, open } = useHub()
  const [tab, setTab] = useState(filter || '全部线索')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [period, setPeriod] = useState('')
  const [page, setPage] = useState(1)
  const [selected, select] = useState<number[]>([])
  useEffect(() => {
    select([])
  }, [s.leads])
  const [focus, setFocus] = useState<number>()
  const allow = s.me.roles.includes('review')
  const weekStart = dayAfter(s.today, -((new Date(s.today).getUTCDay() + 6) % 7))
  const leads = s.leads.filter(
    (l) =>
      (tab === '我提交的' ? l.author === s.me.id : tab === '我经办的' ? l.owner === s.me.id : true) &&
      (period !== 'week' || l.created.slice(0, 10) >= weekStart) &&
      (period !== 'review' || (l.reviewOn && l.reviewOn <= s.today)) &&
      (!status || effective(l, s.today) === status) &&
      [l.customer, l.tags, l.content, l.background, code(l.id), name(l.author)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  )
  const size = 9
  const current = Math.min(page, Math.ceil(leads.length / size) || 1)
  const displayed = leads.slice((current - 1) * size, current * size)
  const pick = displayed.find((l) => l.id === focus) || displayed[0]
  const chosen = leads.filter((l) => selected.includes(l.id))
  const reset = () => {
    select([])
    setPage(1)
    setFocus(undefined)
  }
  const all = displayed.length > 0 && displayed.every((l) => selected.includes(l.id))
  return (
    <>
      <div className="card lead-card">
        <div className="queue-head">
          <Tabs
            items={['全部线索', '我提交的', ...(allow ? ['我经办的'] : []), '协作记录']}
            value={tab}
            set={(t) => {
              reset()
              setTab(t)
            }}
          />
          {tab !== '协作记录' && <small>{leads.length} 条线索</small>}
        </div>
        {tab === '协作记录' ? (
          <Requests />
        ) : (
          <>
            <div className="filters">
              <SearchBox
                placeholder="搜索客户、内容、标签或提交人"
                value={query}
                set={(v) => {
                  reset()
                  setQuery(v)
                }}
              />
              <select
                aria-label="办理状态"
                value={status}
                onChange={(e) => {
                  reset()
                  setStatus(e.target.value)
                }}
              >
                <option value="">全部状态</option>
                {['待研判', '核实中', '待复看', '已办结'].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <select
                aria-label="时间范围"
                value={period}
                onChange={(e) => {
                  reset()
                  setPeriod(e.target.value)
                }}
              >
                <option value="">全部时间</option>
                <option value="week">本周新增</option>
                <option value="review">复看到期</option>
              </select>
            </div>
            {chosen.length > 0 && (
              <div className="bulk">
                <div>
                  已选 {chosen.length} 条{' '}
                  <button className="icon" aria-label="取消选择" onClick={() => select([])}>
                    <X />
                  </button>
                </div>
                <Tools items={chosen} />
              </div>
            )}
            <div className="lead-layout">
              <section className="lead-list">
                <div className="lead-title">
                  {allow && (
                    <input
                      type="checkbox"
                      aria-label="选择本页"
                      checked={all}
                      onChange={() =>
                        select(
                          all
                            ? selected.filter((id) => !displayed.some((l) => l.id === id))
                            : [...new Set([...selected, ...displayed.map((l) => l.id)])]
                        )
                      }
                    />
                  )}
                  <span>线索与客户</span>
                  <span>状态</span>
                </div>
                {displayed.map((l) => (
                  <div key={l.id} className={'lead-row ' + (pick?.id === l.id ? 'chosen' : '')}>
                    {allow && (
                      <input
                        aria-label={'选择 ' + code(l.id)}
                        type="checkbox"
                        checked={selected.includes(l.id)}
                        onChange={() =>
                          select(
                            selected.includes(l.id) ? selected.filter((n) => n !== l.id) : [...selected, l.id]
                          )
                        }
                      />
                    )}
                    <button
                      onClick={() => {
                        setFocus(l.id)
                        if (window.matchMedia('(max-width: 1080px)').matches) open({ kind: '线索详情', id: l.id })
                      }}
                    >
                      <span className="task-text">
                        <strong>{titleOf(l)}</strong>
                        <small>
                          {l.customer || '未填客户'} · {short(l.created)}
                        </small>
                      </span>
                      <Badge>{effective(l, s.today)}</Badge>
                    </button>
                  </div>
                ))}
                {!leads.length && <Empty>没有符合条件的线索</Empty>}
                <Pager
                  total={leads.length}
                  size={size}
                  page={current}
                  set={(p) => {
                    setPage(p)
                    setFocus(undefined)
                  }}
                />
              </section>
              <section className="inspector">
                {pick ? <LeadDetail key={pick.id} lead={pick} /> : <Empty>选择线索查看内容</Empty>}
              </section>
            </div>
          </>
        )}
      </div>
    </>
  )
}
function Requests() {
  const { s, name, open } = useHub()
  return (
    <>
      {!s.requests.length && <Empty>暂无协作记录</Empty>}
      {s.requests.map((r) => (
        <button key={r.id} className="task" onClick={() => open({ kind: '协作详情', id: r.id })}>
          <span className="task-text">
            <strong>{r.question}</strong>
            <small>
              {name(r.issuer)} → {name(r.assignee)} · {r.due} 前
            </small>
          </span>
          <Badge>{r.answer ? '已回复' : '核实中'}</Badge>
          <ChevronRight />
        </button>
      ))}
    </>
  )
}

export function LeadDetail({ lead: l }: { lead: Lead }) {
  const { s, name, open, notify } = useHub()
  const activeRequest = s.requests.find((r) => !r.replied && r.ids.includes(l.id))
  const review = s.me.roles.includes('review')
  const addNote = (
    <button className="btn small" onClick={() => open({ kind: '补充说明', id: l.id })}>
      <MessageSquarePlus />
      补充说明
    </button>
  )
  async function download(id: number, file: string) {
    try {
      const response = await fetch('/api/materials/' + id, { headers: actorHeaders(s.me.id) })
      if (!response.ok) throw Error('材料不可用或没有访问权限。')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(await response.blob())
      a.download = file
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1500)
    } catch {
      notify('材料下载失败，请检查权限。')
    }
  }
  return (
    <div className="detail">
      <div className="between">
        <small>
          {code(l.id)} · {l.created.slice(0, 16)}
        </small>
        <Badge>{effective(l, s.today)}</Badge>
      </div>
      <h2>{titleOf(l)}</h2>
      {l.content.includes('\n') && <p>{l.content.split('\n').slice(1).join('\n')}</p>}
      <Flow key={l.revision} flow={leadProgress(s, l)}>
        <Tools items={[l]} group="primary" />
        {activeRequest && (
          <button className="btn small" onClick={() => open({ kind: '协作详情', id: activeRequest.id })}>
            {activeRequest.assignee === s.me.id ? '去回复' : '查看协作进度'}
          </button>
        )}
      </Flow>
      {review ? (
        <details className="aux-actions">
          <summary>更多操作</summary>
          <div className="tools">
            <Tools items={[l]} group="more" />
            {addNote}
          </div>
        </details>
      ) : (
        addNote
      )}
      <dl>
        <dt>客户</dt>
        <dd>{l.customer || '未填写'}</dd>
        <dt>提交人</dt>
        <dd>{name(l.author)}</dd>
        <dt>经办人</dt>
        <dd>{name(l.owner)}</dd>
        <dt>获知日期</dt>
        <dd>{l.occurred}</dd>
        {l.reviewOn && (
          <>
            <dt>复看日期</dt>
            <dd>{l.reviewOn}</dd>
          </>
        )}
        {l.background && (
          <>
            <dt>信息来源</dt>
            <dd>{l.background}</dd>
          </>
        )}
        {l.tags && (
          <>
            <dt>标签</dt>
            <dd>{l.tags}</dd>
          </>
        )}
      </dl>
      {s.files
        .filter((f) => f.leadId === l.id)
        .map((f) => (
          <button key={f.id} className="link" onClick={() => download(f.id, f.name)}>
            <Download />
            {f.name}
          </button>
        ))}
      {s.requests
        .filter((r) => r.replied && r.ids.includes(l.id))
        .map((r) => (
          <button className="link" key={r.id} onClick={() => open({ kind: '协作详情', id: r.id })}>
            <MessagesSquare />
            查看核实回复 · 共 {r.ids.length} 条线索
          </button>
        ))}
      {s.evidence
        .filter((e) => e.leadId === l.id)
        .map((e) => {
          const claim = s.claims.find((c) => c.id === e.claimId)!
          const project = s.projects.find((p) => p.id === claim.projectId)!
          return (
            <button key={e.claimId} className="link" onClick={() => open({ kind: '审核详情', id: claim.id })}>
              <ClipboardCheck />
              {project.name} · {e.related === 0 ? '此线索未关联' : claim.status}
            </button>
          )
        })}
      <details className="flow-fold">
        <summary>全部处理记录</summary>
        <History
          items={s.events
            .filter((e) => e.leadId === l.id)
            .map((e) => ({ ...e, title: name(e.actor) + ' · ' + e.kind }))}
        />
      </details>
    </div>
  )
}

export function LeadForm({ lead }: { lead?: Lead }) {
  const { s, send, open, notify } = useHub()
  const receiver = s.members.find((m) => m.primaryOwner)
  const key = 'hub:lead-draft:' + s.me.id
  const [draft] = useState<Record<string, string>>(() => {
    try {
      return (!lead && JSON.parse(sessionStorage.getItem(key) || '{}')) || {}
    } catch {
      return {}
    }
  })
  function save(form: HTMLFormElement) {
    const data = new FormData(form)
    data.delete('file')
    try {
      sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(data)))
      open(null)
      notify('文字草稿已保存在当前标签页')
    } catch {
      setErr('当前浏览器不允许暂存草稿。')
    }
  }
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const value = (k: string) => String(data.get(k) || '').trim()
    const file = data.get('file') as File
    const text = value('content')
    if (!text) return setErr('请填写具体内容。')
    if (file.name && (!file.size || file.size > 2097152)) return setErr('请选择非空且不超过 2 MB 的文件。')
    setLoading(true)
    setErr('')
    try {
      let material: Material | undefined
      if (file.name) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result).split(',')[1])
          reader.onerror = reject
          reader.readAsDataURL(file)
        })
        material = { name: file.name, base64 }
      }
      if (lead) await send({ type: 'append', lead, body: text, material }, '已追加说明')
      else if (
        await send(
          {
            type: 'submit',
            content: text,
            customer: value('customer'),
            background: value('background'),
            occurred: value('occurred') || s.today,
            tags: value('tags'),
            material,
          },
          receiver ? `线索已交给${receiver.name}处理` : '线索已提交'
        )
      )
        sessionStorage.removeItem(key)
    } catch {
      setErr('读取附件失败，请重新选择。')
    } finally {
      setLoading(false)
    }
  }
  return (
    <form onSubmit={submit}>
      {lead ? (
        <div className="note">{titleOf(lead)}</div>
      ) : (
        <label>
          客户或相关单位
          <input
            name="customer"
            defaultValue={draft.customer}
            maxLength={120}
            placeholder="输入客户名称（选填）"
          />
        </label>
      )}
      <label>
        {lead ? '补充内容' : '线索内容'} *
        <textarea
          required
          name="content"
          defaultValue={draft.content}
          maxLength={3000}
          rows={6}
          placeholder={lead ? '记录新增信息或更正说明' : '记录听到的需求或看到的问题，暂时不清楚的可以留待核实。'}
        />
        {!lead && receiver && (
          <small>
            {receiver.id === s.me.id
              ? '你是默认经办人，提交后这条线索会出现在你的待办里。'
              : `提交后由${receiver.name}处理，在「线索中心 → 我提交的」看答复。`}
          </small>
        )}
      </label>
      {!lead && (
        <details open={!!(draft.background || draft.tags)}>
          <summary>
            更多信息 <small>选填</small>
          </summary>
          <label>
            获知日期
            <input type="date" name="occurred" defaultValue={draft.occurred || s.today} max={s.today} />
          </label>
          <label>
            来源与背景
            <input
              name="background"
              defaultValue={draft.background}
              maxLength={3000}
              placeholder="如客户回访、方案交流会"
            />
          </label>
          <label>
            标签
            <input name="tags" defaultValue={draft.tags} maxLength={200} placeholder="如设备运维、数据接入" />
          </label>
        </details>
      )}
      <label>
        补充材料
        <input type="file" name="file" />
        <small>单个文件不超过 2 MB。演示环境仅使用虚构或脱敏材料。</small>
      </label>
      {err && (
        <div role="alert" className="error">
          {err}
        </div>
      )}
      <Footer
        extra={
          !lead && (
            <button
              type="button"
              className="btn draft"
              disabled={loading}
              onClick={(e) => save(e.currentTarget.form!)}
            >
              暂存文字
            </button>
          )
        }
        label={lead ? '追加说明' : '提交线索'}
        disabled={loading}
      />
    </form>
  )
}

export function ProcessForm({ leads, op }: { leads: Lead[]; op: Operation }) {
  const { s, send } = useHub()
  const ask = op === 'ask'
  const label = {
    close: '办结反馈',
    reopen: '重新开启原因',
    tag: '标签（替换原标签）',
    assign: '转交说明',
    defer: '复看原因',
    ask: '需要核实的问题',
  }[op]
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        void send(
          {
            type: 'process',
            op,
            leads: leads.map(({ id, revision }) => ({ id, revision })),
            body: String(f.get('body')),
            target: Number(f.get('target')) || undefined,
            date: String(f.get('date') || '') || undefined,
          },
          ask ? '已创建一份协作请求' : `已处理 ${leads.length} 条线索`
        )
      }}
    >
      <div className="note">
        <b>
          {actions[op]} · {leads.length} 条线索
        </b>
        {leads.map((l) => (
          <p key={l.id}>
            {code(l.id)}　{titleOf(l)}
          </p>
        ))}
      </div>
      {(ask || op === 'assign') && (
        <label>
          {ask ? '协作人' : '新经办人'} *
          <select name="target" required defaultValue="">
            <option value="">请选择人员</option>
            {s.members
              .filter((m) => m.roles.includes(ask ? 'assist' : 'review'))
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
      )}
      {(ask || op === 'defer') && (
        <label>
          {ask ? '答复期限' : '复看日期'} *
          <input
            type="date"
            name="date"
            required
            min={ask ? s.today : dayAfter(s.today, 1)}
            defaultValue={dayAfter(s.today, ask ? 3 : 7)}
          />
        </label>
      )}
      <label>
        {label} *
        <textarea
          name="body"
          required
          maxLength={op === 'tag' ? 200 : 3000}
          rows={4}
          defaultValue={op === 'tag' && leads.length === 1 ? leads[0].tags : ''}
        />
        <small>
          {ask
            ? '协作人将收到一份问题，请提供必要背景。'
            : op === 'assign'
              ? '经办人可见转交说明。'
              : '对应提交人可以看到这段内容。'}
        </small>
      </label>
      <Footer label={actions[op]} />
    </form>
  )
}
export function RequestDetail({ id }: { id: number }) {
  const { s, send, open } = useHub()
  const r = s.requests.find((r) => r.id === id)!
  return (
    <div className="detail">
      <Badge>{r.replied ? '已回复' : '核实中'}</Badge>
      <h2>{r.question}</h2>
      <Flow flow={requestProgress(s, r)} />
      {r.ids.map((n) => (
        <button key={n} className="link" onClick={() => open({ kind: '线索详情', id: n })}>
          {code(n)} · {titleOf(s.leads.find((l) => l.id === n)!)}
        </button>
      ))}
      {r.answer ? (
        <div className="note">
          <b>核实回复 · {r.replied?.slice(0, 16)}</b>
          <p>{r.answer}</p>
        </div>
      ) : s.me.id === r.assignee ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void send(
              { type: 'reply', id, body: String(new FormData(e.currentTarget).get('body')) },
              '已回复，关联线索已回到待研判列表'
            )
          }}
        >
          <label>
            核实结果 *<textarea name="body" required rows={5} maxLength={3000} />
          </label>
          <Footer label="提交回复" />
        </form>
      ) : null}
    </div>
  )
}
