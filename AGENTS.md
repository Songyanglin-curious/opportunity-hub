# AGENTS.md

[README](README.md) · [架构](docs/architecture.md)。按需选规则。

## 范围与授权

- 调查、研究、讨论默认只读。授权内自主实施。用户要求的跨模块契约变更直接做并分析影响。
- 超出授权改变目标、契约或重要约束前，说明原因、影响和方案，暂停确认。交付不等于发布。部署、生产迁移、外部删除另需授权。
- [输入](dev-inputs/README.md)存原始依据，[任务](dev-tasks/README.md)记范围与交付，[Note](.agents/notes/README.md)记长期理由，[文档](docs/AGENTS.md)记现状。用链接关联，不复制正文。
- 辅助研发协作体系应该约束 Agent 如何开展研发工作，同时尊重被开发项目自身的工程规范。
- 技术栈、源码目录或文档归属变化时，Agent 按需调整并验证扫描范围与文档提醒。
- 协作资料的主题目录、描述性文件名及正文默认中文。[机器契约](scripts/governance-paths.ts)内的目录名与 `status` 用英文。
- 商机汇新增工程目录、源码文件、标识符和配置项遵循技术栈惯例，默认用英文。

## 同次变更要求

| 触发 | 应做什么 |
|---|---|
| 新能力、跨模块变更或体验反馈 | 先用[设计评审](.agents/skills/design-review/SKILL.md)核对专业要求与反例。 |
| 跨回合跟踪 | 按[任务管理](.agents/skills/task-management/SKILL.md)一事一份，改状态时移动原件并验证。问答、一次性小改除外。 |
| 初始化、接管或接入模板 | 按 [project-onboarding](.agents/skills/project-onboarding/SKILL.md) 调查、合并模板、处理旧入口。架构边界与有争议的权威归属由维护者确认。 |
| 长期取舍或 Note 规则变动 | 更新归属 Note，检查取代关系。规则变动同步 [Note 说明](.agents/notes/README.md)。运行 Note 门禁。 |
| 改文档层级、kind 或写作规则 | 同步[标准](docs/AGENTS.md)、模板和预算，组成或边界变化同步架构。跑文档门禁。 |
| 改门禁、工具或清单 | 同步[文档门禁](docs/subsystems/documentation-gates.md)及受影响的[工具说明](scripts/README.md)，逻辑变更补失败用例。 |
| 修复隐蔽、系统性或重复发现成本高的缺陷 | 写[复盘](docs/postmortem/README.md)，并更新对应[防御模式](docs/defensive-patterns/README.md)。 |
| 积累经验 | 验证过的重复操作写入 [cookbook](docs/cookbook/README.md)，反复写法提炼[准则](docs/core-guidelines/README.md)或防御模式。 |
| 增改持久化结构 | 按[记录规则](docs/persistence-changes/README.md)核对格式与兼容性，项目提供真实结构证据。 |

## 检查入口

| 用途 | 在项目根目录执行 |
|---|---|
| 安装依赖 | `pnpm install --frozen-lockfile` |
| 变更与专业核对 | `pnpm run change-scope --base <ref>`、`pnpm run quality-scope --base <ref>` |
| 文档、任务、Note | `pnpm run test:docs`、`pnpm run verify-tasks`、`pnpm run test:notes` |
| 门禁与工具测试 | `pnpm run test:gates`、`pnpm run test:tools` |
| 影响、预算 | `pnpm run verify-change-docs`、`pnpm run verify-doc-budgets --list` |

评审用 [code-review](.agents/skills/code-review/SKILL.md)，提交或推送前用 [pre-push-checks](.agents/skills/pre-push-checks/SKILL.md) 选最小检查，失败即停。CI、Hook 需配置，见 [README](README.md)。交付列明变更、命令、结果、风险与未验证项。
