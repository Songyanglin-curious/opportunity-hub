import { effective, type Claim, type Lead, type Project, type RequestItem, type Snapshot } from './domain.ts'

// 从当前身份拿到的快照投影进度。流程本身不持久化，也不决定操作权限。
type RecordInfo = { created: string; body: string }
export type Step = { label: string; person: string; record?: RecordInfo }
export type Progress = {
  steps: Step[]
  current: number
  ended: boolean
  title: string
  hint: string
}

const step = (label: string, person: string, record?: RecordInfo): Step => ({ label, person, record })
const nameOf = (s: Snapshot, id: number) => s.members.find((m) => m.id === id)?.name ?? '成员'

export function leadProgress(s: Snapshot, l: Lead): Progress {
  const author = nameOf(s, l.author)
  const owner = nameOf(s, l.owner)
  const history = s.events.filter((e) => e.leadId === l.id)
  // 重新开启后从新一轮研判开始，前一轮及多次往返仍可在处理记录中查阅。
  const reopened = history.find((e) => e.kind === '重新开启')
  const round = reopened ? history.filter((e) => e.id > reopened.id) : history
  const completed = round.find((e) => e.kind === '办结')
  const branch = round.find((e) => e.kind === '请求核实' || e.kind === '安排复看')
  const status = effective(l, s.today)
  const pending: Step[] = [step('登记线索', author, { created: l.created, body: l.content })]
  let instruction = s.me.permissions.includes('review')
    ? `信息够了就办结并答复${author}，有疑问再请人核实。`
    : '经办人办结后，你可以在这里查看反馈。'
  const finish = step('收到反馈', author, completed)
  const inspect = step(branch ? '继续研判' : reopened ? '重新研判' : '研判线索', owner, completed)
  const waiting = s.requests.find((r) => !r.replied && r.ids.includes(l.id))

  if (branch?.kind === '请求核实') {
    const reply = round.find((e) => e.kind === '核实回复' && e.id > branch.id)
    const person = reply ? nameOf(s, reply.actor) : waiting ? nameOf(s, waiting.assignee) : '协作人'
    if (reply && s.me.permissions.includes('review')) instruction = `${person}的回复　${reply.body}`
    pending.push(step('请求核实', nameOf(s, branch.actor), branch), step('核实情况', person, reply))
    if (status === '核实中') {
      return {
        steps: [...pending, inspect, finish],
        current: 2,
        ended: false,
        title: waiting?.assignee === s.me.id ? '请你回复核实结果' : `等待${person}核实`,
        hint: `${waiting ? '答复期限为 ' + waiting.due + '。' : ''}回复后交回${owner}继续研判。`,
      }
    }
  } else if (branch?.kind === '安排复看') {
    pending.push(step('安排复看', nameOf(s, branch.actor), branch))
    if (status === '待复看') {
      return {
        steps: [...pending, step('等待复看', owner), inspect, finish],
        current: 2,
        ended: false,
        title: `${l.reviewOn} 由${owner}复看`,
        hint: '到期后自动回到经办人的待办，也可以提前处理。',
      }
    }
  }
  const steps = [...pending, inspect, finish]
  if (status === '已办结') {
    return {
      steps,
      current: steps.length - 1,
      ended: true,
      title: `已向${author}反馈`,
      hint: completed?.body || '本次办理已结束。',
    }
  }
  return {
    steps,
    current: steps.length - 2,
    ended: false,
    title: `${l.reviewOn ? '复看已到期，' : ''}${s.me.id === l.owner ? '轮到你' : owner + '负责'}研判`,
    hint: instruction,
  }
}

export function requestProgress(s: Snapshot, r: RequestItem): Progress {
  const issuer = nameOf(s, r.issuer)
  const helper = nameOf(s, r.assignee)
  const answer = r.replied ? { created: r.replied, body: r.answer || '' } : undefined
  const owners = new Set(s.leads.filter((l) => r.ids.includes(l.id)).map((l) => l.owner))
  const next = owners.size === 1 ? nameOf(s, [...owners][0]) : '经办人'
  return {
    steps: [
      step('发起核实', issuer, { created: r.created, body: r.question }),
      step('核实情况', helper, answer),
      step('交回研判', next),
      ...(!answer ? [step('收到反馈', '提交人')] : []),
    ],
    current: answer ? 2 : 1,
    ended: !!answer,
    title: answer ? '核实已完成' : r.assignee === s.me.id ? '轮到你核实' : `等待${helper}核实`,
    hint: answer ? '回复已交回，关联线索由各自的经办人处理。' : `${r.due} 前回复，之后由${next}继续处理。`,
  }
}

// 审核是按角色领取的，未发生的审核不能指定一个虚构的处理人。
export function claimProgress(s: Snapshot, p: Project, c?: Claim): Progress {
  const who = c?.applicant ?? s.me.id
  const person = nameOf(s, who)
  const log = s.decisions.filter((d) => d.claimId === c?.id)
  const latest = log[0]
  const submitted = log.find((d) => d.outcome === '发起申请' || d.outcome === '补充申请')
  const returned = c?.status === '待补充'
  const first = returned
    ? undefined
    : log.find((d) => d.id > (submitted?.id ?? 0) && (d.outcome === '待复核' || d.outcome === '未关联'))
  const final = c?.status === '已认定' || c?.status === '未认定'
  const candidates = (key: 'audit' | 'confirm') =>
    s.members.filter((m) => m.id !== who && m.permissions.includes(key))
  const role = (key: 'audit' | 'confirm') => {
    const members = candidates(key)
    if (members.length === 1) return members[0].name
    return key === 'audit' ? '初审人员' : '复核人员'
  }
  const audit = first ? nameOf(s, first.actor) : role('audit')
  const confirm = final && latest ? nameOf(s, latest.actor) : role('confirm')
  const steps: Step[] = [
    step('发布公示', nameOf(s, p.publisher), { created: p.created, body: p.summary }),
    step(returned || submitted?.outcome === '补充申请' ? '补充申请' : '申请关联', person, submitted),
    step('关联初审', audit, first),
  ]
  if (c?.status !== '未关联') steps.push(step('贡献复核', confirm, final ? latest : undefined))
  steps.push(step('查看结果', person))
  if (!c || returned) {
    return {
      steps,
      current: 1,
      ended: false,
      title: returned ? (who === s.me.id ? '请你补充申请' : `等待${person}补充申请`) : '选择自己提交过的线索',
      hint: returned
        ? `退回原因　${latest?.body || '请查看审核记录'}\n补充提交后重新初审。`
        : '已办结的线索也可以引用，提交后先核对关联。',
    }
  }
  if (c.status === '待初审' || c.status === '待复核') {
    const isAudit = c.status === '待初审'
    const eligible = candidates(isAudit ? 'audit' : 'confirm')
    const self = eligible.some((m) => m.id === s.me.id)
    const tip = isAudit
      ? '逐条确认相关线索，至少一条有关才能进入复核。'
      : '按整份申请判断贡献。即使未认定，已经确认的关联也会保留。'
    const stage = isAudit ? '初审' : '复核'
    const list = eligible.map((m) => m.name).join('、')
    return {
      steps,
      current: isAudit ? 2 : 3,
      ended: false,
      title: self ? (isAudit ? '请你核对线索与项目的关系' : '请你认定申请人的贡献') : `等待${stage}`,
      hint: !list
        ? `暂无可${stage}的其他成员，请联系管理员分配权限。`
        : self
          ? tip
          : `${list} 可办理${stage}。\n${tip}`,
    }
  }
  return {
    steps,
    current: steps.length - 1,
    ended: true,
    title:
      c.status === '未关联'
        ? '没有相关线索，初审结束'
        : c.status === '已认定'
          ? '贡献已认定'
          : '线索相关，贡献未认定',
    hint: latest?.body || '审核已结束。',
  }
}
