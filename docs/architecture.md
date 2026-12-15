# opportunity-hub 项目架构

当前仓库提供研发协作规则和本地检查工具。业务需求、技术栈和模块边界尚未确定，仓库中没有业务启动入口、持久化结构或外部服务配置。

## 本地检查如何运行

[本地验证](../README.md#本地验证)通过 [package.json](../package.json) 调用 [scripts](../scripts/README.md) 下的 TypeScript 脚本。脚本读取工作树中的文件，部分检查还会读取 Git 基线。检查失败时，脚本输出违规位置和原因，并以非零状态退出。

| 修改内容 | 规则与验证入口 |
|---|---|
| 文档检查规则与清单 | 查阅[文档门禁](subsystems/documentation-gates.md)，在[门禁测试](../scripts/tests/gates.test.ts)中验证失败路径 |
| 任务与决策记录的目录或状态 | 分别核对[任务路径与状态](../scripts/governance-paths.ts)和[决策记录目录树](../scripts/agent-note-tree.ts)，运行[对应检查](../AGENTS.md#检查入口) |
| Git 变更范围的计算 | 对照[范围脚本](../scripts/change-scope.ts)与[范围测试](../scripts/tests/change-scope.test.ts) |

## 研发资料归属

- 先读[根 AGENTS](../AGENTS.md)决定修改范围与同步义务。外部约束保留在[dev-inputs](../dev-inputs/README.md)，本次目标和交付在[dev-tasks](../dev-tasks/README.md)，长期取舍和被否决的方案在 [Agent Note](../.agents/notes/README.md)。
- 写文档时按[文档标准](AGENTS.md)找归属；改动持久化结构时，查[持久化记录](persistence-changes/README.md)区分结构证据与兼容决策。
- 改代码前查[核心准则](core-guidelines/README.md)，评审特定工件时查[防御性模式](defensive-patterns/README.md)。[Cookbook](cookbook/README.md)保存可复验的操作步骤，[复盘](postmortem/README.md)保存单次事故与防止复发的措施。
