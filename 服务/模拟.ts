import { pathToFileURL } from 'node:url'
import type { Pool } from 'mysql2/promise'
import { shanghai, dayAfter, type Command } from '../共享/契约.ts'
import { connect } from './存储.ts'
import { execute } from './操作.ts'
import { createArea } from './成员.ts'
import { snapshot } from './查询.ts'

const observations = [
  ['澄江供电公司', '配网图纸自动校核', '目前每张图都要人工检查设备位置，希望导入后自动标出差异。', '配网数字化'],
  ['澄江供电公司', '自动成图方案调研', '技术人员想了解已有图纸在图模更新后能否保留手工调整过的位置。', '自动成图'],
  [
    '澄江供电公司',
    '咨询图形维护工具报价',
    '客户在准备明年的技改计划，想了解三个站点的授权及培训费用。',
    '配网数字化',
  ],
  ['新浦工业园', '园区能耗分项计量', '园区计划按厂房分摊用能成本，希望接入现有采集终端。', '综合能源'],
  [
    '临川电力设计院',
    '设计成果多版本比对',
    '现场经常收到不同版本的图纸，需要快速定位设备和连线的变化。',
    '自动成图',
  ],
  ['海棠新能源', '光伏场站远程巡检', '运维人员每周要往返多个站点，希望对异常逆变器提前预警。', '新能源'],
  ['北辰城市服务', '公共充电设施运行分析', '希望了解不同站点的闲置时段，为下一批充电桩选址提供依据。', '综合能源'],
  [
    '云溪供电公司',
    '移动端现场勘查记录',
    '现场网络不稳定，需要离线记录照片和定位，回到站内后统一同步。',
    '移动作业',
  ],
  [
    '松原配网服务中心',
    '配电设备健康评估',
    '设备台账和缺陷记录分在两个系统，班组希望按线路查看健康趋势。',
    '设备运维',
  ],
  [
    '青屿能源集团',
    '储能站运行数据接入',
    '现有监控平台暂时缺少储能设备的运行曲线，需要确认厂家数据接口。',
    '数据接入',
  ],
  ['滨河供电公司', '低压台区线损治理', '客户想从异常台区追溯到具体的用电设备和计量点。', '配网数字化'],
  [
    '安和产业园',
    '园区负荷预测与预警',
    '希望根据历史用电曲线预估次日负荷，超过约定容量时提前告知值班员。',
    '综合能源',
  ],
  ['宁海风电', '风机检修记录汇总', '每月需要合并各班组的维修记录，想按机组查看历次检修明细。', '设备运维'],
  ['桐溪电力', '站房电子标牌更新', '线路更名后仍需现场更新标牌，客户希望远程批量维护。', '设备运维'],
  ['星港物流园', '充电站分时调度', '园区想把车队的充电安排在非生产高峰，并按车次统计成本。', '综合能源'],
  ['新浦工业园', '能耗数据月报导出异常', '客户反映表格导出后小数位丢失，需确认原合同是否覆盖。', '售后反馈'],
  ['云溪供电公司', '无人机巡检缺陷标注', '希望把巡检照片中的缺陷位置和杆塔台账关联起来。', '移动作业'],
  ['海棠新能源', '分布式光伏并网监测', '客户正在梳理小型场站接入清单，计划下季度试点集中监测。', '新能源'],
  ['澄江供电公司', '图模一致性巡检', '调度人员希望每天自动比对图纸和现场设备台账，输出异常清单。', '配网数字化'],
  [
    '北辰城市服务',
    '充电站运营月报自动生成',
    '运营人员每月手工合并六座场站的数据，希望直接输出统一报表。',
    '综合能源',
  ],
  [
    '临川电力设计院',
    '多源台账数据标准化',
    '计划将历史表格迁移至新平台，需要评估不同设备编码的转换工作量。',
    '数据接入',
  ],
  ['青屿能源集团', '储能设备告警分级', '值班人员每天处理大量重复告警，希望合并同一设备的连续告警。', '设备运维'],
  [
    '桐溪电力',
    '配网拓扑变更追踪',
    '客户希望能回看一次开关调整前后的供电范围，已有历史数据可供调研。',
    '配网数字化',
  ],
  ['松原配网服务中心', '现场工单离线填报', '部分山地线路无网络，希望现场登记后自动补传巡检结果。', '移动作业'],
] as const

// 只预设角色、场景和当时发生的动作。工单、历史、统计均由正式业务代码生成。
export async function simulate(pool: Pool, area: string, now = shanghai()) {
  const people = await createArea(pool, area)
  if (!people) return false
  const [lead, a, b, helper, second, publisher, judge] = people
  const today = now.slice(0, 10)
  const days = (n: number) => dayAfter(today, n)
  const act = (actor: number, cmd: Command, n: number, h = '10:00') =>
    execute(pool, actor, cmd, crypto.randomUUID(), days(n) + ' ' + h + ':00')
  const ids: number[] = []
  const offsets = [
    -34, -32, -28, -19, -17, -15, -14, -12, -11, -10, -9, -8, -7, -6, -5, -4, -4, -3, -3, -2, -2, -1, -1, 0,
  ]
  for (const [i, [customer, title, description, tags]] of observations.entries()) {
    const author = [a, b, a, lead, helper, b, a, helper, lead][i % 9]
    ids.push(
      await act(
        author,
        {
          type: 'submit',
          customer,
          content: title + '\n' + description,
          tags,
          background: ['现场交流', '客户回访', '方案交流会'][i % 3],
        },
        offsets[i],
        i === 23 ? '00:00' : (9 + (i % 9)).toString().padStart(2, '0') + ':15'
      )
    )
  }
  async function processLeads(
    index: number[],
    op: Extract<Command, { type: 'process' }>['op'],
    body: string,
    day: number,
    who = lead,
    target?: number,
    date?: string
  ) {
    const data = await snapshot(pool, who, days(day))
    const leads = index.map((i) => ({ id: ids[i], revision: data.leads.find((l) => l.id === ids[i])!.revision }))
    return act(who, { type: 'process', leads, op, body, target, date }, day, '17:10')
  }
  const check = await processLeads(
    [0, 1, 2],
    'ask',
    '请确认图纸校核、自动成图和维护报价是否属于同一次采购。',
    -27,
    lead,
    helper,
    days(-23)
  )
  await act(
    helper,
    { type: 'reply', id: check, body: '客户确认三项同属一期建设，分别涉及校核、图形生成和三站点维护。' },
    -25
  )
  await processLeads([0, 1, 2], 'close', '已由客户确认纳入同一建设计划，后续沟通由项目联系人负责。', -24)
  await processLeads([3], 'defer', '预算评审后核实计量点数量。', -16, lead, undefined, days(0))
  await processLeads([4], 'close', '已完成产品演示，客户采用现有版本的差异对比功能。', -14)
  await processLeads([5], 'assign', '请结合巡检计划进一步了解现场情况。', -11, lead, second)
  await processLeads([6], 'close', '已转现有服务团队跟进，保留下一轮选址的交流记录。', -10)
  await processLeads([7, 16], 'ask', '请确认现场采集终端能否离线保存定位与图片。', -3, lead, helper, days(2))
  await processLeads([8], 'defer', '等待设备台账接口的开放时间。', -9, lead, undefined, days(3))
  await processLeads([9], 'ask', '请核实储能厂家能提供的协议版本和接口费用。', -6, second, lead, days(-1))
  await processLeads([10], 'close', '客户已有专项治理计划，已提供资料。', -5)
  await processLeads([11], 'ask', '请确认园区能够提供的历史负荷数据跨度。', -4, second, lead, days(1))
  await processLeads([13], 'assign', '请协助了解覆盖站点数量。', -3, lead, second)
  await processLeads([14], 'defer', '下月参照车辆班次表复看。', -3, lead, undefined, days(14))
  await processLeads([15], 'close', '已转售后处理，原合同服务范围覆盖。', -3)
  await processLeads([17], 'defer', '首批场站清单确认后继续跟进。', -2, lead, undefined, days(6))
  await act(a, { type: 'append', lead: { id: ids[18], revision: 1 }, body: '现场补充，试点范围为三个站点。' }, -1)
  const project = await act(
    publisher,
    {
      type: 'publish',
      code: 'XM-001',
      name: '配网图形智能维护一期',
      customer: observations[0][0],
      summary: '三个站点的图纸校核、自动成图与存量图形维护。',
      launched: days(-12),
    },
    -11
  )
  const one = await act(
    a,
    { type: 'apply', projectId: project, ids: [ids[0], ids[2]], reason: '记录维护困难并补齐三站授权范围。' },
    -10
  )
  const two = await act(b, { type: 'apply', projectId: project, ids: [ids[1]], reason: '参与了成图调研。' }, -9)
  for (const [i, id] of [one, two].entries()) {
    await act(
      publisher,
      {
        type: 'judge',
        step: 'audit',
        claim: { id, revision: 1 },
        ids: i ? [ids[1]] : [ids[0], ids[2]],
        result: 'accept',
        body: '与一期项目的采购范围一致。',
      },
      -8
    )
    await act(
      judge,
      {
        type: 'judge',
        step: 'confirm',
        claim: { id, revision: 2 },
        result: i ? 'reject' : 'accept',
        body: i ? '线索相关，经核对未形成额外贡献。' : '提供了关键需求及采购范围，认定贡献。',
      },
      -6
    )
  }
  const p2 = await act(
    publisher,
    {
      type: 'publish',
      code: 'XM-002',
      name: '园区能源精细化管理',
      customer: observations[3][0],
      summary: '将厂区现有计量设备接入能耗分析平台。',
      launched: days(-5),
    },
    -4
  )
  await act(lead, { type: 'apply', projectId: p2, ids: [ids[3]], reason: '首次记录分厂房计量诉求。' }, -3)
  const p3 = await act(
    publisher,
    {
      type: 'publish',
      code: 'XM-003',
      name: '设计成果在线比对平台',
      customer: observations[4][0],
      summary: '支持设计院跨版本的设备校核和图形差异定位。',
      launched: days(-3),
    },
    -2
  )
  await act(helper, { type: 'apply', projectId: p3, ids: [ids[4]], reason: '收集了图纸比对的使用场景。' }, -1)
  return true
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const pool = connect()
  try {
    const name = process.argv[2]?.trim() || '东部协作区'
    console.log((await simulate(pool, name)) ? '演示角色已完成业务操作。' : '已有同名工作范围，保留现有记录。')
    await createArea(pool, '西部协作区', {
      夏岚: ['submit', 'review', 'assist', 'publish', 'audit', 'confirm', 'stats', 'admin'],
      许星河: ['submit', 'assist', 'audit', 'confirm'],
    })
  } finally {
    await pool.end()
  }
}
