# 商机汇 · Opportunity Hub

把多人的现场信息放在一起研判，一次核实可供多条线索引用。外部项目立项后，提交人可用历史线索申请关联，审核人分别判断关联和贡献。

[换机开发指南](docs/cookbook/换机开发.md) · [两张流程图看懂商机汇](docs/cookbook/商机汇演示.md) · [产品设计](docs/subsystems/商机汇.md) · [讨论摘录](dev-inputs/商机汇/2026-12-15-讨论摘录.md) · [设计取舍](.agents/notes/implemented/feature/2026-12-15-商机汇-联合研判与独立认定.md) · [项目架构](docs/architecture.md)

## 本机体验

要从旧电脑恢复自己的记录，请先读[换机开发指南](docs/cookbook/换机开发.md)。建表与固定样例分别在[初始结构.sql](数据库/初始结构.sql)和[演示数据.sql](数据库/演示数据.sql)。

在已安装 MySQL Server 的 Windows 电脑上，使用 .NET 10 SDK、Node.js 22.18 以上和 pnpm 11.24.0，在仓库根目录运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm demo
```

打开 [商机汇工作台](http://127.0.0.1:4173/)。点左下角「使用指南」看流程，点右上角头像切换身份。第一次用苏清禾登记一条线索，再用默认收件人林知夏给答复。内置场景由[角色操作](backend/Hub.Api/Demo/Simulation.cs)生成，同名范围不会重复写入。

打开线索或申请，深绿色节点标出当前进度，下方列出现在需要做的事。点带勾节点可回看当时的内容。需要查看完整历史时展开「全部处理记录」或「全部审核记录」。

再次执行 `pnpm demo` 或 `pnpm start`，若终端提示“商机汇已在运行”，直接打开输出的地址即可。命令正常结束，原服务继续运行。修改服务端代码后，需先在原终端停止旧进程再启动。

应用只在本机运行。专用 MySQL 实例使用 33306 端口，数据和凭据位于 Git 忽略的 `.local/mysql/`。演示允许直接切换身份，请只用虚构资料。自备数据库、停止与排查见[运行说明](backend/README.md#使用方式)。

## 独立开发

[Vue 前端](frontend/README.md)和 [ASP.NET Core API](backend/README.md)可以分别开发和构建。根目录安装会按两份锁文件安装仓库工具和前端依赖。已初始化演示库后，在两个终端分别启动。

```sh
dotnet run --project backend/Hub.Api
pnpm --dir frontend dev
```

前端开发地址为 [127.0.0.1:5173](http://127.0.0.1:5173/)，默认代理到本机 4173。API 输出 [OpenAPI](frontend/openapi.json)。修改接口后运行 `pnpm contract:generate` 并核对差异。日常开发无需重新生成。

## 本地验证

启动数据库后，在仓库根目录运行以下检查。

```sh
pnpm test
pnpm run build
pnpm db:check
pnpm db:check --test-db
pnpm contract:check
pnpm run test:docs
pnpm run test:notes
pnpm run verify-tasks
```

[业务测试](tests/http.test.ts)使用独立测试库。已安装 Chrome 时，另运行 `pnpm test:browser`。它会构建两个工程，用独立测试范围在桌面和 390 像素宽度验证两条流程，结束后关闭临时服务。构建包含类型检查，[数据库检查](数据库/结构.ts)核对真实表结构。最后三项验证文档、决策和研发任务，规则见[脚本说明](scripts/README.md)。

## 开始研发

商机汇按项目需要调整协作规则。Agent 在技术栈、源码目录或文档归属变化时核对相关检查，沿用已有命令，避免给开发者增加日常步骤。

| 要做的事 | 从哪里开始 |
|---|---|
| 确认修改范围和检查要求 | 阅读 [协作规则](AGENTS.md) 和 [项目架构](docs/architecture.md) |
| 整理第一项需求 | 将外部原文放入 [研发输入](dev-inputs/README.md)。需要跨回合跟进时，按 [任务规则](dev-tasks/README.md) 记录目标、范围和验收方式 |
| 记录系统行为或设计决定 | 按 [文档标准](docs/AGENTS.md) 记录当前行为，把长期取舍和理由写入 [Agent Note](.agents/notes/README.md) |
| 设计能力或分析体验反馈 | 先用[设计评审](.agents/skills/design-review/SKILL.md)，按[专业检查指南](docs/cookbook/按目标与变更选择专业检查.md)对照[本项目清单](scripts/quality-rules.json)。[撤权后补充申请](docs/cookbook/检查退回后的办理资格.md)展示怎样核对真实组件 |
| 评审或准备提交 | 参照 [代码评审](.agents/skills/code-review/SKILL.md) 和 [提交前检查](.agents/skills/pre-push-checks/SKILL.md) 核对变更与验证结果 |

仓库尚未配置 CI 工作流、Git Hooks 或部署流程，本地检查需手动运行。研发模板的许可见 [LICENSE.template](LICENSE.template)，仅适用于模板材料。
