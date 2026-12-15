# opportunity-hub 项目架构

[本机服务](../服务/README.md)提供网页和 HTTP 接口。[流程进度](../共享/流程.ts)依据[业务契约](../共享/契约.ts)和[可见范围](subsystems/商机汇.md)计算。

| 修改方向 | 入口 |
|---|---|
| 交互和统计 | [React 入口](../界面/入口.tsx)组织[工作台](../界面/工作台.tsx)、[线索中心](../界面/线索中心.tsx)和[项目公示](../界面/项目公示.tsx) |
| 业务读写 | [HTTP 入口](../服务/入口.ts)调用[查询](../服务/查询.ts)和[操作](../服务/操作.ts)，后者委派给线索或公示处理器 |
| 存储 | [存储层](../服务/存储.ts)管理 MySQL 连接和事务，[建表语句](../数据库/初始结构.sql)与[基线](persistence-changes/README.md)共同约束结构 |
| 验证 | [模拟程序](../服务/模拟.ts)从空工作范围发起命令，[业务测试](../测试/业务.test.ts)在独立测试库验证权限、并发和结果 |

## 本地检查如何运行

[本地验证](../README.md#本地验证)通过 [package.json](../package.json) 调用[检查脚本](../scripts/README.md)。治理脚本读取工作树或 Git 基线，失败时报告位置和原因并以非零状态退出。

| 修改内容 | 规则与验证入口 |
|---|---|
| 文档检查规则与清单 | 查阅[文档门禁](subsystems/documentation-gates.md)，在[门禁测试](../scripts/tests/gates.test.ts)中验证失败路径 |
| 任务与决策记录的目录或状态 | 分别核对[任务路径与状态](../scripts/governance-paths.ts)和[决策记录目录树](../scripts/agent-note-tree.ts)，运行[对应检查](../AGENTS.md#检查入口) |
| Git 变更范围的计算 | 对照[范围脚本](../scripts/change-scope.ts)与[范围测试](../scripts/tests/change-scope.test.ts) |

## 研发资料归属

- 先读[根 AGENTS](../AGENTS.md)决定修改范围与同步义务。外部约束保留在[dev-inputs](../dev-inputs/README.md)，本次目标和交付在[dev-tasks](../dev-tasks/README.md)，长期取舍和被否决的方案在 [Agent Note](../.agents/notes/README.md)。
- 写文档时按[文档标准](AGENTS.md)找归属；改动持久化结构时，查[持久化记录](persistence-changes/README.md)区分结构证据与兼容决策。
- 改代码前查[核心准则](core-guidelines/README.md)，评审特定工件时查[防御性模式](defensive-patterns/README.md)。[Cookbook](cookbook/README.md)保存可复验的操作步骤，[复盘](postmortem/README.md)保存单次事故与防止复发的措施。
