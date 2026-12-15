import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Inbox, Search, X } from 'lucide-react'
import {
  effective,
  type Actor,
  type Claim,
  type Command,
  type Lead,
  type Operation,
  type RequestItem,
  type Snapshot,
} from '../共享/契约.ts'

export type Page = '工作台' | '线索中心' | '项目公示' | '统计分析' | '成员权限'
export type Panel =
  | { kind: '登记线索' | '切换身份' | '发布公示' | '消息与反馈' | '使用指南' }
  | { kind: '线索详情' | '补充说明' | '协作详情' | '公示详情' | '关联申请' | '审核详情' | '分配角色'; id: number }
  | { kind: '联合研判'; leads: Lead[]; op: Operation }
export type Tab = '全部' | '研判' | '协作' | '审核' | '补充'
export type Task = {
  category: Tab
  key: string
  title: string
  detail: string
  action: string
  due?: string
  time: string
  panel: Panel
}
type Hub = {
  s: Snapshot
  people: Actor[]
  name: (id: number) => string
  open: (panel: Panel | null) => void
  panel: Panel | null
  switchUser: (id: number) => void
  busy: boolean
  send: (action: Command, success: string) => Promise<boolean>
  notify: (text: string) => void
  go: (page: Page, filter?: string) => void
  filter: string
  tasks: Task[]
}
export const HubContext = createContext<Hub | null>(null)
export const useHub = () => useContext(HubContext)!
export const short = (s: string) => s.slice(5, 16)
export const code = (id: number) => 'XS-' + String(id).padStart(4, '0')
export const titleOf = (l: Lead) => l.content.split('\n')[0]
export const actorHeaders = (id: number) => ({ 'X-Hub': 'demo', 'X-Actor': String(id) })
export function mine(c: Claim, s: Snapshot) {
  if (c.applicant === s.me.id) return c.status === '待补充'
  return (
    (c.status === '待初审' && s.me.roles.includes('audit')) ||
    (c.status === '待复核' && s.me.roles.includes('confirm'))
  )
}
export const overdue = (r: RequestItem, today: string) => !r.replied && r.due < today
export function tasksFor(s: Snapshot, name: (id: number) => string) {
  const tasks: Task[] = []
  const me = s.me.id
  for (const l of s.leads)
    if (l.owner === me && s.me.roles.includes('review') && effective(l, s.today) === '待研判') {
      tasks.push({
        category: '研判',
        key: 'l' + l.id,
        title: titleOf(l),
        detail: `${l.customer || '未填客户'} · ${name(l.author)} 提交`,
        action: '去研判',
        due: l.reviewOn || undefined,
        time: l.created,
        panel: { kind: '线索详情', id: l.id },
      })
    }
  for (const r of s.requests)
    if (!r.replied && me === r.assignee) {
      tasks.push({
        category: '协作',
        key: 'r' + r.id,
        title: r.question,
        detail: `${name(r.issuer)} 发起 · 协作核实`,
        action: '去核实',
        due: r.due,
        time: r.created,
        panel: { kind: '协作详情', id: r.id },
      })
    }
  for (const c of s.claims)
    if (mine(c, s)) {
      const own = c.applicant === me
      tasks.push({
        category: own ? '补充' : '审核',
        key: 'c' + c.id,
        title: s.projects.find((p) => p.id === c.projectId)!.name,
        detail: `${name(c.applicant)} 申请关联 · ${c.status}`,
        action: own ? '去补充' : c.status === '待初审' ? '去初审' : '去复核',
        time: c.updated,
        panel: { kind: '审核详情', id: c.id },
      })
    }
  return tasks.sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || b.time.localeCompare(a.time))
}
export function Avatar({ name }: { name: string }) {
  const hue = [160, 218, 32, 265, 200, 142][name.charCodeAt(0) % 6]
  return (
    <span className="avatar" style={{ background: `hsl(${hue} 42% 91%)`, color: `hsl(${hue} 43% 29%)` }}>
      {name[0]}
    </span>
  )
}
export function Badge({ children, tone }: { children: string; tone?: string }) {
  const auto: Record<string, string> = {
    待研判: 'gold',
    核实中: 'blue',
    待复看: 'purple',
    已办结: 'gray',
    已认定: 'green',
    待补充: 'gold',
    待初审: 'gold',
    待复核: 'blue',
    未认定: 'gray',
    未关联: 'gray',
    已回复: 'green',
  }
  return <span className={'badge ' + (tone || auto[children] || 'green')}>{children}</span>
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox size={28} strokeWidth={1.5} />
      {children}
    </div>
  )
}
export function Pager({
  total,
  size,
  page,
  set,
}: {
  total: number
  size: number
  page: number
  set: (p: number) => void
}) {
  const n = Math.max(1, Math.ceil(total / size))
  return (
    <div className="pager">
      <span>共 {total} 条</span>
      <div>
        <button aria-label="上一页" disabled={page <= 1} onClick={() => set(page - 1)}>
          <ChevronLeft />
        </button>
        <span>
          {page} / {n}
        </span>
        <button aria-label="下一页" disabled={page >= n} onClick={() => set(page + 1)}>
          <ChevronRight />
        </button>
      </div>
    </div>
  )
}
export function SearchBox({
  placeholder,
  value,
  set,
}: {
  placeholder: string
  value: string
  set: (s: string) => void
}) {
  return (
    <div className="search">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        {...{ placeholder, value }}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  )
}
export function Tabs({
  items,
  value,
  set,
}: {
  items: readonly string[]
  value: string
  set: (val: string) => void
}) {
  return (
    <div className="tabs">
      {items.map((t) => (
        <button key={t} aria-pressed={t === value} className={t === value ? 'current' : ''} onClick={() => set(t)}>
          {t}
        </button>
      ))}
    </div>
  )
}
export function Sheet({ children, err }: { children: ReactNode; err: string }) {
  const { open, panel, busy } = useHub()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) open(null)
      }}
      onClick={(e) => {
        if (!busy && e.target === ref.current && e.clientX < ref.current.getBoundingClientRect().left) open(null)
      }}
    >
      <div className="sheet">
        <header>
          <h2 id="sheet-title">{panel?.kind}</h2>
          <button type="button" className="icon" aria-label="关闭" disabled={busy} onClick={() => open(null)}>
            <X />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {err && (
          <div className="error" role="alert">
            {err}
          </div>
        )}
      </div>
    </dialog>
  )
}
export function Footer({
  label,
  disabled = false,
  extra,
}: {
  label: string
  disabled?: boolean
  extra?: ReactNode
}) {
  const { busy, open } = useHub()
  return (
    <footer>
      {extra}
      <button type="button" className="btn" disabled={busy} onClick={() => open(null)}>
        取消
      </button>
      <button type="submit" className="btn primary" disabled={busy || disabled}>
        {busy ? '提交中…' : label}
      </button>
    </footer>
  )
}
export function History({ items }: { items: { id: number; title: string; body: string; created: string }[] }) {
  return (
    <div className="history">
      {items.map((x) => (
        <div key={x.id}>
          <div className="between">
            <strong>{x.title}</strong>
            <small>{x.created.slice(0, 16)}</small>
          </div>
          <p>{x.body}</p>
        </div>
      ))}
    </div>
  )
}
