import { useState } from 'react'
import {
  ArrowUpRight,
  CheckCheck,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  FolderKanban,
  Handshake,
  Inbox,
  MessagesSquare,
  ScanSearch,
} from 'lucide-react'
import { dayAfter } from '../共享/契约.ts'
import { Badge, Empty, Pager, Tabs, short, useHub, type Tab } from './公共.tsx'

const iconMap = { 研判: ScanSearch, 协作: MessagesSquare, 审核: ClipboardCheck, 补充: FileText, 全部: Inbox }
const tones = { 研判: 'green', 协作: 'blue', 审核: 'gold', 补充: 'purple', 全部: 'gray' }
function Trend({ long = false }: { long?: boolean }) {
  const { s } = useHub()
  const [span, setSpan] = useState(long ? 14 : 7)
  const [hover, setHover] = useState(-1)
  const data = Array.from({ length: span }, (_, i) => {
    const day = dayAfter(s.today, i - span + 1)
    const count =
      s.stats?.days.find((d) => d.date === day)?.total ?? s.leads.filter((l) => l.created.startsWith(day)).length
    return { day, count }
  })
  const max = Math.max(3, ...data.map((d) => d.count))
  const total = data.reduce((sum, p) => sum + p.count, 0)
  const width = long ? 670 : 300
  const step = (width - 30) / (span - 1)
  const x = (i: number) => 15 + i * step
  const y = (count: number) => 110 - (95 * count) / max
  const line = data
    .map((p, i) =>
      i
        ? `C ${x(i) - step / 2} ${y(data[i - 1].count)}, ${x(i) - step / 2} ${y(p.count)}, ${x(i)} ${y(p.count)}`
        : `M ${x(i)} ${y(p.count)}`
    )
    .join(' ')
  return (
    <section className="card trend">
      <div className="between">
        <h2>{s.stats ? '新增线索' : '我的登记趋势'}</h2>
        <select
          aria-label="趋势周期"
          value={span}
          onChange={(e) => {
            setSpan(Number(e.target.value))
            setHover(-1)
          }}
        >
          <option value={7}>近 7 天</option>
          <option value={14}>近 14 天</option>
          <option value={30}>近 30 天</option>
        </select>
      </div>
      <div className="chart-total">
        <strong>{total}</strong> 条{' '}
        <small>
          {data[hover]
            ? data[hover].day.slice(5) + ' 新增 ' + data[hover].count + ' 条'
            : s.stats
              ? s.me.areaName
              : '本人提交'}
        </small>
      </div>
      <svg
        className="graph"
        viewBox={`0 0 ${width} 138`}
        role="img"
        aria-label={data.map((p) => p.day + ' 新增 ' + p.count + ' 条').join('，')}
        onMouseLeave={() => setHover(-1)}
      >
        <defs>
          <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#39b78a" stopOpacity=".27" />
            <stop offset="1" stopColor="#39b78a" stopOpacity=".02" />
          </linearGradient>
        </defs>
        {[15, 47, 79, 110].map((n) => (
          <path key={n} stroke="#e3ebe8" strokeDasharray="3 3" d={`M 15 ${n} H ${width - 15}`} />
        ))}
        <path d={line + ` L ${width - 15} 110 H 15 Z`} fill="url(#fade)" />
        <path d={line} stroke="#118261" strokeWidth="2.3" fill="none" />
        {data.map((p, i) => (
          <g key={p.day} onMouseEnter={() => setHover(i)}>
            {(span === 7 || (long && span === 14) || hover === i) && (
              <text x={x(i)} y={y(p.count) - 8} textAnchor="middle" fontSize="10" fill="#14735d">
                {p.count}
              </text>
            )}
            <circle
              cx={x(i)}
              cy={y(p.count)}
              r={i === hover ? 4.5 : 2.8}
              stroke="#118261"
              strokeWidth="1.7"
              fill={i === hover ? '#118261' : 'white'}
            />
            {i % Math.ceil(span / (long ? 14 : 7)) === 0 && (
              <text x={x(i)} y="132" fontSize="10" textAnchor="middle" fill="#788783">
                {p.day.slice(5).replace('-', '/')}
              </text>
            )}
            <rect x={x(i) - step / 2} y="0" width={step} height="119" fill="transparent">
              <title>
                {p.day} · {p.count} 条
              </title>
            </rect>
          </g>
        ))}
      </svg>
    </section>
  )
}
function WorkQueue({ tab, setTab }: { tab: string; setTab: (t: string) => void }) {
  const { tasks, open, s } = useHub()
  const [page, set] = useState(1)
  const show = tasks.filter((t) => tab === '全部' || t.category === tab)
  const size = 7
  const current = Math.min(page, Math.ceil(show.length / size) || 1)
  const tabs: Tab[] = ['全部', '研判', '协作', '审核', '补充']
  return (
    <section className="card queue">
      <div className="queue-head">
        <h2>
          我的待办 <span className="count">{tasks.length}</span>
        </h2>
        <Tabs
          items={tabs.filter((t) => t === '全部' || t === tab || tasks.some((w) => w.category === t))}
          value={tab}
          set={(t) => {
            setTab(t)
            set(1)
          }}
        />
      </div>
      {show.slice((current - 1) * size, current * size).map((t) => {
        const Icon = iconMap[t.category]
        const late = t.due && t.due < s.today
        const label = t.category === '研判' ? '复看' : '截止'
        const time = t.due
          ? t.due === s.today
            ? '今日' + label
            : late
              ? t.category === '研判'
                ? '复看已到期'
                : '已逾期'
              : '至 ' + t.due.slice(5)
          : short(t.time).slice(0, 5)
        return (
          <button key={t.key} className="task" onClick={() => open(t.panel)}>
            <span className={'tile ' + tones[t.category]}>
              <Icon />
            </span>
            <span className="task-text">
              <strong>{t.title}</strong>
              <small>{t.detail}</small>
            </span>
            <span className={'when ' + (late ? 'late' : t.due === s.today ? 'now' : '')}>
              {late && <Clock3 size={13} />}
              {time}
            </span>
            <span className="task-action">
              {t.action}
              <ChevronRight />
            </span>
          </button>
        )
      })}
      {!show.length && <Empty>这一栏的待办都处理完了</Empty>}
      {show.length > size && <Pager total={show.length} size={size} page={current} set={set} />}
    </section>
  )
}
export function Updates({ full = false }: { full?: boolean }) {
  const { s, open, name } = useHub()
  const unique = [...new Map(s.events.map((a) => [a.id, a])).values()]
  const customers = new Map(s.leads.map((l) => [l.id, l.customer]))
  const activity = [
    ...unique.map((a) => ({
      key: 'l' + a.id,
      created: a.created,
      action: name(a.actor) + ' · ' + a.kind,
      text: customers.get(a.leadId) || a.body,
      click: () => open({ kind: '线索详情', id: a.leadId }),
    })),
    ...s.decisions.map((d) => ({
      key: 'd' + d.id,
      created: d.created,
      action: name(d.actor) + ' · ' + d.outcome,
      text: d.body,
      click: () => open({ kind: '审核详情', id: d.claimId }),
    })),
    ...s.projects.map((p) => ({
      key: 'p' + p.id,
      created: p.created,
      action: name(p.publisher) + ' · 发布公示',
      text: p.name,
      click: () => open({ kind: '公示详情', id: p.id }),
    })),
    ...s.requests
      .filter((r) => r.assignee === s.me.id && !s.me.roles.includes('review'))
      .map((r) => ({
        key: 'r' + r.id,
        created: r.created,
        action: name(r.issuer) + ' · 请求核实',
        text: r.question,
        click: () => open({ kind: '协作详情', id: r.id }),
      })),
  ].sort((a, b) => b.created.localeCompare(a.created))
  return (
    <section className={full ? 'activity' : 'card activity'}>
      {!full && (
        <div className="between">
          <h2>近期动态</h2>
          <button className="link" onClick={() => open({ kind: '消息与反馈' })}>
            全部
            <ChevronRight />
          </button>
        </div>
      )}
      {activity.slice(0, full ? undefined : 4).map((a) => (
        <button className="update" key={a.key} onClick={a.click}>
          <span>
            <b>{a.action}</b>
            <small>{short(a.created)}</small>
          </span>
          <span>{a.text}</span>
        </button>
      ))}
      {!activity.length && <Empty>暂无动态</Empty>}
    </section>
  )
}
export function Dashboard() {
  const { s, tasks, go } = useHub()
  const [tab, setTab] = useState('全部')
  const personal = s.leads.filter((l) => l.author === s.me.id)
  const cards = [
    {
      visible: s.me.roles.includes('review'),
      label: '待我研判',
      tab: '研判',
      icon: ScanSearch,
      tone: 'green',
      caption: tasks.filter((t) => t.category === '研判' && t.due && t.due <= s.today).length + ' 条复看到期',
    },
    {
      visible: s.me.roles.includes('assist'),
      label: '协作待办',
      tab: '协作',
      icon: Handshake,
      tone: 'blue',
      caption: tasks.filter((t) => t.category === '协作' && t.due && t.due < s.today).length + ' 条已逾期',
    },
    {
      visible: s.me.roles.includes('audit') || s.me.roles.includes('confirm'),
      label: '待我审核',
      tab: '审核',
      icon: ClipboardCheck,
      tone: 'gold',
      caption: '关联与贡献',
    },
    {
      visible: true,
      label: '我的线索',
      tab: '个人',
      icon: FolderKanban,
      tone: 'purple',
      caption: personal.filter((l) => l.status === '已办结').length + ' 条已办结',
    },
  ]
  return (
    <>
      <div className="metrics">
        {cards
          .filter((x) => x.visible)
          .map((x) => (
            <button
              className="card metric"
              key={x.label}
              onClick={() => (x.tab === '个人' ? go('线索中心', '我提交的') : setTab(x.tab))}
            >
              <span className="metric-top">
                <span className={'tile ' + x.tone}>
                  <x.icon />
                </span>
                {x.label}
                <ArrowUpRight />
              </span>
              <span className="metric-base">
                <strong>
                  {x.tab === '个人' ? personal.length : tasks.filter((t) => t.category === x.tab).length}
                </strong>
                <small className={x.caption.includes('逾期') && !x.caption.startsWith('0') ? 'late' : ''}>
                  {x.caption}
                </small>
              </span>
            </button>
          ))}
      </div>
      <div className="columns">
        <WorkQueue tab={tab} setTab={setTab} />
        <aside className="insights">
          <Trend />
          <Updates />
        </aside>
      </div>
    </>
  )
}
export function Statistics() {
  const { s } = useHub()
  const data = s.stats!
  const total = data.days.reduce((a, d) => a + d.total, 0)
  const tiles = [
    ['登记线索', total],
    ['协作请求', data.requests],
    ['关联申请', data.applications],
    ['确认关联', data.related],
    ['贡献人数', data.recognized],
  ]
  return (
    <>
      <div className="metrics">
        {tiles.map(([k, v]) => (
          <div key={k} className="card metric">
            <span className="metric-top">{k}</span>
            <div className="metric-base">
              <strong>{v}</strong>
            </div>
          </div>
        ))}
      </div>
      <div className="columns">
        <Trend long />
        <section className="card pad">
          <h2>办理进度</h2>
          {(['待研判', '核实中', '待复看', '已办结'] as const).map((key) => {
            const n = data.stages.find((d) => d.status === key)?.total || 0
            return (
              <div className="progress" key={key}>
                <div className="between">
                  <Badge>{key}</Badge>
                  <strong>{n}</strong>
                </div>
                <progress max={total || 1} value={n} />
              </div>
            )
          })}
        </section>
      </div>
      <section className="card pad">
        <h2>
          <CheckCheck /> 统计口径
        </h2>
        <p>
          统计整个{s.me.areaName}
          的记录。多条线索共用一份协作时只计一次请求。确认关联按初审通过的线索与项目关系计数，退回补充的申请暂不计入。贡献人数按获认定的人员去重。
        </p>
      </section>
    </>
  )
}
