# opportunity-hub

仓库已接入 AI 辅助研发工具，目前还没有可运行的业务应用。开始第一项功能前，先明确使用者、要解决的问题和可观察的验收结果。

## 本地验证

使用 Git、Node.js 22.18 或更高版本和 pnpm 11.24.0，在仓库根目录依次运行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm run test:docs
pnpm run test:notes
pnpm run verify-tasks
```

三项检查分别验证文档、决策记录和研发任务的结构。每项都应以退出码 0 结束。首次初始化时，任务和决策记录均为 0 条。若检查失败，按输出中的路径和规则定位问题，参阅 [脚本说明](scripts/README.md) 单独重跑对应检查。

## 开始研发

| 要做的事 | 从哪里开始 |
|---|---|
| 确认修改范围和检查要求 | 阅读 [协作规则](AGENTS.md) 和 [项目架构](docs/architecture.md) |
| 整理第一项需求 | 将外部原文放入 [研发输入](dev-inputs/README.md)。需要跨回合跟进时，按 [任务规则](dev-tasks/README.md) 记录目标、范围和验收方式 |
| 记录系统行为或设计决定 | 按 [文档标准](docs/AGENTS.md) 记录当前行为，把长期取舍和理由写入 [Agent Note](.agents/notes/README.md) |
| 评审或准备提交 | 参照 [代码评审](.agents/skills/code-review/SKILL.md) 和 [提交前检查](.agents/skills/pre-push-checks/SKILL.md) 核对变更与验证结果 |

仓库尚未配置 CI 工作流、Git Hooks 或部署流程，本地检查需手动运行。研发模板的许可见 [LICENSE.template](LICENSE.template)，仅适用于模板材料。
