# 商机汇项目架构

[Vue 前端](../frontend/README.md)与 [.NET 10 API](../backend/README.md)独立构建。开发时 Vite 转发同源请求，演示时 API 也提供前端构建产物。后端从路由和 C# 模型输出 [OpenAPI](../frontend/openapi.json)，[生成器](../frontend/scripts/generate.mjs)据此生成前端类型。修改接口后运行 `pnpm contract:generate` 和 `pnpm contract:check`。

| 修改方向 | 入口 |
|---|---|
| 交互和统计 | [路由](../frontend/src/main.ts)组织页面。[Pinia](../frontend/src/store.ts)协调身份、快照和办理结果，[进度](../frontend/src/progress.ts)按[可见范围](subsystems/商机汇.md)计算 |
| 业务读写 | [HTTP](../backend/Hub.Api/Api/Endpoints.cs)调用[查询](../backend/Hub.Api/Application/Queries.cs)和[操作](../backend/Hub.Api/Application/Actions.cs)，[领域规则](../backend/Hub.Api/Domain/Rules.cs)校验输入 |
| 存储 | [数据访问](../backend/Hub.Api/Infrastructure/Database.cs)管理 MySQL 连接和事务，[建表语句](../数据库/初始结构.sql)与[基线](persistence-changes/README.md)约束结构 |
| 验证 | [模拟程序](../backend/Hub.Api/Demo/Simulation.cs)从空范围发起命令，[业务测试](../tests/http.test.ts)在独立库验证权限、并发和结果 |

## 本地检查如何运行

[本地验证](../README.md#本地验证)通过 [package.json](../package.json) 调用[检查脚本](../scripts/README.md)。治理脚本读取工作树或 Git 基线，失败时报告位置和原因并以非零状态退出。

| 修改内容 | 规则与验证入口 |
|---|---|
| 文档检查规则与清单 | 查阅[文档门禁](subsystems/documentation-gates.md)，在[门禁测试](../scripts/tests/gates.test.ts)中验证失败路径 |
| 任务与决策记录的目录或状态 | 分别核对[任务路径与状态](../scripts/governance-paths.ts)和[决策记录目录树](../scripts/agent-note-tree.ts)，运行[对应检查](../AGENTS.md#检查入口) |
| Git 变更范围的计算 | 对照[范围脚本](../scripts/change-scope.ts)与[范围测试](../scripts/tests/change-scope.test.ts) |
| 专业设计与验证 | [设计评审](../.agents/skills/design-review/SKILL.md)核对目标，[专业检查选择](cookbook/按目标与变更选择专业检查.md)提示跨模块影响 |

## 研发资料归属

- 先读[根 AGENTS](../AGENTS.md)决定修改范围与同步义务。外部约束保留在[dev-inputs](../dev-inputs/README.md)，本次目标和交付在[dev-tasks](../dev-tasks/README.md)，长期取舍和被否决的方案在 [Agent Note](../.agents/notes/README.md)。
- 写文档时按[文档标准](AGENTS.md)找归属；改动持久化结构时，查[持久化记录](persistence-changes/README.md)区分结构证据与兼容决策。
- 改代码前查[核心准则](core-guidelines/README.md)，评审特定工件时查[防御性模式](defensive-patterns/README.md)。[Cookbook](cookbook/README.md)保存可复验的操作步骤，[复盘](postmortem/README.md)保存单次事故与防止复发的措施。
