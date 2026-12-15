import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell,
  ChartNoAxesCombined,
  Check,
  CheckCircle2,
  ChevronsUpDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Building2,
  LayoutDashboard,
  Menu,
  PanelsTopLeft,
  Plus,
  RefreshCw,
  Users,
  X,
} from 'lucide-react'
import { shanghai, type Actor, type Command, type Snapshot } from '../共享/契约.ts'
import { HubContext, Avatar, Sheet, Tabs, tasksFor, useHub, actorHeaders, type Page, type Panel } from './公共.tsx'
import leadFlow from '../docs/cookbook/线索办理.svg?no-inline'
import projectFlow from '../docs/cookbook/贡献认定.svg?no-inline'
import { Dashboard, Statistics, Updates } from './工作台.tsx'
import { LeadDetail, LeadForm, Leads, ProcessForm, RequestDetail } from './线索中心.tsx'
import { Apply, EditRoles, Judge, Members, ProjectDetail, Projects, Publish } from './项目公示.tsx'
import './表单.css'

const pageIcons = {
  工作台: LayoutDashboard,
  线索中心: ClipboardList,
  项目公示: PanelsTopLeft,
  统计分析: ChartNoAxesCombined,
  成员权限: Users,
}
const labels: Page[] = Object.keys(pageIcons) as Page[]
function canSee(s: Snapshot, page: Page) {
  return page === '成员权限' ? s.me.roles.includes('admin') : page === '统计分析' ? !!s.stats : true
}

// 这里说明演示时先做什么。完整的授权列表在「成员权限」中维护。
function duty(person: Actor) {
  const roles = person.roles
  if (person.primaryOwner && roles.includes('review')) return '默认接收新线索，给提交人答复'
  if (roles.includes('review')) return '接手转来的线索，核实后给答复'
  if (roles.includes('publish') && roles.includes('audit')) return '公示已立项的项目，核对申请里的线索'
  if (roles.includes('audit') && roles.includes('confirm')) return '核对项目关联，判断是否认定贡献'
  if (roles.includes('audit')) return '初审，逐条看线索和项目有没有关系'
  if (roles.includes('confirm')) return '复核，判断申请人是否有贡献'
  if (roles.includes('publish')) return '把已立项的项目发到「项目公示」'
  if (roles.includes('assist')) return '回复别人请你核实的问题' + (roles.includes('submit') ? '，也能报线索' : '')
  if (roles.includes('submit')) return '记下客户需求，提交后看答复'
  if (roles.includes('admin')) return '给同事分配角色，日常办理不用找你'
  return '查看本工作范围的统计'
}

function Guide() {
  const { s, open } = useHub()
  const [tab, setTab] = useState(
    new URLSearchParams(location.search).get('guide') === 'project' ? '项目公示后' : '日常报线索'
  )
  const project = tab === '项目公示后'
  return (
    <div className="guide">
      <div className="between">
        <strong>
          {s.me.name} · {s.me.areaName}
        </strong>
        <button className="link" onClick={() => open({ kind: '切换身份' })}>
          切换身份
          <ChevronRight />
        </button>
      </div>
      <p>{duty(s.me)}。</p>
      <Tabs items={['日常报线索', '项目公示后']} value={tab} set={setTab} />
      <img
        src={project ? projectFlow : leadFlow}
        alt={
          project
            ? '沈嘉禾公示项目。苏清禾申请关联，沈嘉禾初审相关性，贺云川复核贡献。退回补充后重新初审。'
            : '苏清禾登记，林知夏接收并办结。缺信息才请江一帆核实，回复后交回林知夏。苏清禾在我提交的线索中看反馈。'
        }
      />
      <p>
        {project
          ? '项目在公司立项后才用这张图。办结过的线索也能申请，确认有关不代表一定认定贡献。'
          : '第一次只试苏清禾和林知夏。提交、答复、查看反馈，走到这里就完成了。'}
      </p>
      <small>图中是东部协作区的示例分工，实际经办人见线索详情。</small>
    </div>
  )
}
function Content({ panel: p }: { panel: Panel }) {
  const { s, people, switchUser } = useHub()
  switch (p.kind) {
    case '登记线索':
      return <LeadForm />
    case '线索详情':
      return <LeadDetail lead={s.leads.find((l) => l.id === p.id)!} />
    case '补充说明':
      return <LeadForm lead={s.leads.find((l) => l.id === p.id)} />
    case '联合研判':
      return <ProcessForm leads={p.leads} op={p.op} />
    case '协作详情':
      return <RequestDetail id={p.id} />
    case '消息与反馈':
      return <Updates full />
    case '发布公示':
      return <Publish />
    case '公示详情':
      return <ProjectDetail id={p.id} />
    case '关联申请':
      return <Apply id={p.id} />
    case '审核详情':
      return <Judge claim={s.claims.find((c) => c.id === p.id)!} />
    case '分配角色':
      return <EditRoles actor={s.members.find((m) => m.id === p.id)!} />
    case '切换身份':
      return (
        <>
          <div className="note">先选一位同事体验他的工作。需要接手时再换人，演示请只用虚构资料。</div>
          {[...new Set(people.map((p) => p.areaName))].map((group) => (
            <section key={group}>
              <h3>{group}</h3>
              {people
                .filter((m) => m.areaName === group)
                .map((m) => (
                  <button key={m.id} className="selection" onClick={() => switchUser(m.id)}>
                    <Avatar name={m.name} />
                    <span className="person">
                      <strong>{m.name}</strong>
                      <small>{duty(m)}</small>
                    </span>
                    {m.id === s.me.id && <Check />}
                  </button>
                ))}
            </section>
          ))}
        </>
      )
    case '使用指南':
      return <Guide />
  }
}

async function json<T>(url: string, actor: number, command?: Command, token?: string): Promise<T> {
  const response = await fetch('/api/' + url, {
    method: command ? 'POST' : 'GET',
    headers: {
      ...actorHeaders(actor),
      ...(command ? { 'Content-Type': 'application/json', 'Idempotency-Key': token! } : {}),
    },
    body: command ? JSON.stringify(command) : undefined,
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.message || '请求失败')
  return result
}
const message = (e: unknown) =>
  e instanceof Error && e.name !== 'TypeError' ? e.message : '连接失败，请检查服务并重试。'

// 操作后用最新快照展示实际进度。交接后可能不再具有读取权限。
function afterAction(s: Snapshot, cmd: Command, resultId: number): Panel | null {
  if (cmd.type === 'process' && cmd.leads.length > 1) return null
  if (cmd.type === 'submit' || cmd.type === 'append' || cmd.type === 'process') {
    const id = cmd.type === 'process' ? cmd.leads[0].id : resultId
    if (s.leads.some((l) => l.id === id)) return { kind: '线索详情', id }
  }
  if (cmd.type === 'reply' && s.requests.some((r) => r.id === resultId)) return { kind: '协作详情', id: resultId }
  if (cmd.type === 'publish' && s.projects.some((p) => p.id === resultId))
    return { kind: '公示详情', id: resultId }
  if ((cmd.type === 'apply' || cmd.type === 'judge') && s.claims.some((c) => c.id === resultId))
    return { kind: '审核详情', id: resultId }
  return null
}

function App() {
  const [s, set] = useState<Snapshot>()
  const [people, list] = useState<Actor[]>([])
  const [page, setPage] = useState<Page>('工作台')
  const [filter, setFilter] = useState('')
  const [panel, show] = useState<Panel | null>(null)
  const [error, fail] = useState('')
  const [tip, notify] = useState('')
  const [busy, wait] = useState(false)
  const [menu, toggle] = useState(false)
  const pending = useRef<{ action: string; token: string } | null>(null)
  const latest = useRef(0)
  const open = (p: Panel | null) => {
    fail('')
    show(p)
    toggle(false)
    pending.current = null
  }
  function go(p: Page, f = '') {
    setFilter(f)
    setPage(p)
    open(null)
    window.scrollTo(0, 0)
  }
  async function load(actor?: number) {
    const generation = ++latest.current
    const users = await json<Actor[]>('people', 0)
    const id = actor || users.find((m) => m.id === Number(localStorage.getItem('hub-user')))?.id || users[0]?.id
    if (!id) throw Error('演示尚未初始化，请先运行 pnpm simulate。')
    const data = await json<Snapshot>('snapshot', id)
    if (generation !== latest.current) return
    localStorage.setItem('hub-user', String(id))
    list(users)
    set(data)
    fail('')
    if (!canSee(data, page)) setPage('工作台')
    return data
  }
  useEffect(() => {
    void load().catch((e) => fail(message(e)))
    const guide = new URLSearchParams(location.search).get('guide')
    if (guide === 'lead' || guide === 'project') open({ kind: '使用指南' })
  }, [])
  useEffect(() => {
    document.title = page + ' · 商机汇'
  }, [page])
  useEffect(() => {
    if (!tip) return
    const t = setTimeout(() => notify(''), 3400)
    return () => clearTimeout(t)
  }, [tip])
  useEffect(() => {
    if (!s || busy || panel) return
    const refreshDay = () => {
      if (!document.hidden && shanghai().slice(0, 10) !== s.today)
        void load(s.me.id).catch((e) => fail(message(e)))
    }
    const clock = setInterval(refreshDay, 30000)
    document.addEventListener('visibilitychange', refreshDay)
    return () => {
      clearInterval(clock)
      document.removeEventListener('visibilitychange', refreshDay)
    }
  }, [s, busy, panel, page])
  if (!s)
    return (
      <div className="splash">
        <img src="/mark.svg" alt="" />
        {error || '正在加载商机汇…'}
        {error && (
          <button className="btn" onClick={() => location.reload()}>
            重新加载
          </button>
        )}
      </div>
    )
  const me = s.me
  const name = (id: number) => s.members.find((m) => m.id === id)?.name || '成员'
  const tasks = tasksFor(s, name)
  async function switchUser(id: number) {
    wait(true)
    try {
      await load(id)
      go('工作台')
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  async function send(cmd: Command, text: string) {
    if (busy) return false
    const action = JSON.stringify(cmd)
    if (pending.current?.action !== action) pending.current = { action, token: crypto.randomUUID() }
    wait(true)
    fail('')
    try {
      const result = await json<{ id: number }>('actions', me.id, cmd, pending.current.token)
      open(null)
      try {
        const data = await load(me.id)
        if (data) {
          const next = afterAction(data, cmd, result.id)
          if (next) open(next)
          else notify(text)
        }
      } catch {
        fail('操作已保存，刷新数据失败，请重试刷新。')
      }
      return true
    } catch (e) {
      fail(message(e))
      return false
    } finally {
      wait(false)
    }
  }
  const date = new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
    timeZone: 'Asia/Shanghai',
  }).format(new Date(s.today))
  let body: ReactNode
  switch (page) {
    case '工作台':
      body = <Dashboard />
      break
    case '线索中心':
      body = <Leads />
      break
    case '项目公示':
      body = <Projects />
      break
    case '统计分析':
      body = s.stats && <Statistics />
      break
    case '成员权限':
      body = <Members />
      break
  }
  return (
    <HubContext.Provider
      value={{ s, people, name, panel, open, switchUser, busy, send, notify, go, filter, tasks }}
    >
      {menu && <button aria-label="收起菜单" className="veil" onClick={() => toggle(false)} />}
      <aside className={'sidebar ' + (menu ? 'visible' : '')}>
        <div className="brand">
          <img src="/mark.svg" alt="" />
          商机汇
          <button aria-label="关闭菜单" className="mobile" onClick={() => toggle(false)}>
            <X />
          </button>
        </div>
        <nav>
          <span>工作空间</span>
          {labels
            .filter((p) => canSee(s, p))
            .map((p) => {
              const Glyph = pageIcons[p]
              return (
                <button key={p} className={page === p ? 'active' : ''} onClick={() => go(p)}>
                  <Glyph />
                  {p}
                  {p === '工作台' && tasks.length > 0 && <b>{tasks.length}</b>}
                </button>
              )
            })}
        </nav>
        <svg className="waves" viewBox="0 0 200 210" aria-hidden="true">
          {Array.from({ length: 19 }, (_, i) => (
            <path key={i} d={`M-15 ${55 + i * 6} Q 40 ${160 + i * 3} 100 ${84 + i * 5} T 220 ${69 + i * 7}`} />
          ))}
        </svg>
        <button className="help" onClick={() => open({ kind: '使用指南' })}>
          <CircleHelp />
          使用指南
          <ChevronRight />
        </button>
      </aside>
      <main>
        <header className="toolbar">
          <button className="icon mobile" aria-label="打开菜单" onClick={() => toggle(true)}>
            <Menu />
          </button>
          <span className="crumb">
            <Building2 />
            {me.areaName}
            <ChevronRight />
            {page}
          </span>
          <div className="utilities">
            <button className="demo" onClick={() => open({ kind: '切换身份' })}>
              <i />
              演示模式
            </button>
            <button
              className="icon"
              aria-label="刷新数据"
              title="刷新数据"
              disabled={busy}
              onClick={async () => {
                wait(true)
                try {
                  await load(me.id)
                  notify('已刷新')
                } catch (e) {
                  fail(message(e))
                } finally {
                  wait(false)
                }
              }}
            >
              <RefreshCw />
            </button>
            <button
              className="icon"
              aria-label="消息与反馈"
              title="消息与反馈"
              onClick={() => open({ kind: '消息与反馈' })}
            >
              <Bell />
            </button>
            <button className="profile" aria-label="切换身份" onClick={() => open({ kind: '切换身份' })}>
              <Avatar name={me.name} />
              <strong>{me.name}</strong>
              <ChevronsUpDown />
            </button>
          </div>
        </header>
        <div className="content">
          <div className="page-heading">
            <div>
              <h1>{page}</h1>
              <span>{page === '工作台' ? date : me.areaName}</span>
            </div>
            {me.roles.includes('submit') && (page === '工作台' || page === '线索中心') && (
              <button className="btn primary" onClick={() => open({ kind: '登记线索' })}>
                <Plus />
                登记线索
              </button>
            )}
            {page === '项目公示' && me.roles.includes('publish') && (
              <button className="btn primary" onClick={() => open({ kind: '发布公示' })}>
                <Plus />
                发布公示
              </button>
            )}
          </div>
          {error && !panel && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <div className="stack" key={page + me.id + filter}>
            {body}
          </div>
        </div>
      </main>
      {panel && (
        <Sheet key={panel.kind} err={error}>
          <Content panel={panel} />
        </Sheet>
      )}
      {tip && (
        <div className="toast" role="status">
          <CheckCircle2 />
          {tip}
        </div>
      )}
    </HubContext.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
