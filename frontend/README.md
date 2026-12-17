---
description: 启动商机汇 Vue 前端，配置本机代理，生成和检查 OpenAPI 类型，验证操作失败后的恢复行为。
kind: module
---
# 商机汇前端

## 摘要

Vue 3 单页应用展示当前身份可见的工作台、线索、公示、统计和成员权限。可单独构建和运行开发服务器。实际办理需要本机 API。

## 目录

- [能力说明](#能力说明)
- [使用方式](#使用方式)
- [行为契约](#行为契约)
- [职责边界](#职责边界)
- [内部设计](#内部设计)
- [延伸阅读](#延伸阅读)
- [已知限制与暂缓工作](#已知限制与暂缓工作)
- [开发备注](#开发备注)

## 能力说明

### 适用场景

开发页面、验证身份切换、查看办理节点或核对贡献审核时使用本工程。只想体验产品可直接按[根目录说明](../README.md#本机体验)启动。

## 使用方式

### 前置条件

Node.js 22.18 以上和 pnpm 11.24.0。根目录安装会同时安装前端。单独使用本目录时，执行 `pnpm install --frozen-lockfile`。

### 最小可用示例

在本目录执行 `pnpm run build` 进行类型检查并生成 `dist/`。执行 `pnpm dev` 后打开[开发站点](http://127.0.0.1:5173/)。页面提示连接失败时，核对[后端启动方式](../backend/README.md#使用方式)和目标端口，再重新加载。

### 配置

[Vite 配置](vite.config.ts)将 `/api` 代理至本机 4173。API 使用其他端口时，启动前端前把 `HUB_API_PORT` 设为后端的 `PORT` 值。开发服务器只接受本机访问，代理核对原始请求来源。Vue Router 使用哈希路由，刷新页面保留当前栏目。

## 行为契约

[固定契约](openapi.json)来自后端。单独运行 `pnpm api:generate` 生成[传输类型](src/generated/api.ts)，`pnpm api:check` 检查两者是否一致。两条命令都无需数据库。修改服务端契约时，在仓库根运行 `pnpm contract:generate` 重新导出并生成，再用 `pnpm contract:check` 比较两步产物。

[状态管理](src/store.ts)以最新身份请求为准。相同操作结果未知时可原样重试。已保存但刷新失败时点「重试刷新」，避免重复提交。文字草稿只在同一标签页、同一身份恢复，附件需重新选择。

## 职责边界

前端按[可见记录](../docs/subsystems/商机汇.md)显示待办和办理进度。写入权限、对象版本、统计范围和回执由 API 校验。

## 内部设计

<details>
<summary>实现细节</summary>

[路由入口](src/main.ts)加载五个页面。[应用外壳](src/App.vue)组织导航和身份选择，[详情面板](src/components/PanelHost.vue)分发办理操作，Naive UI 提供提交控件和角色选择。[Axios](src/api.ts)请求快照、命令结果和附件。[进度计算](src/progress.ts)可在浏览器外测试。

</details>

## 延伸阅读

- [业务规则](../docs/subsystems/商机汇.md)说明可见性和状态变化。
- [演示指南](../docs/cookbook/商机汇演示.md)列出两条跨角色流程。
- [架构](../docs/architecture.md)列出接口两侧的维护入口。

## 已知限制与暂缓工作

- 身份选择仅用于虚构数据。其他人的更新需手动刷新。
- 当前范围内的记录一次读取，筛选和分页在浏览器内进行。

### 开发备注

<details>
<summary>验证入口</summary>

本目录运行 `pnpm test` 验证异常恢复和流程计算。仓库根执行 `pnpm test:browser` 由[启动器](../tests/runBrowser.ts)在独立测试库生成临时范围，使用已安装的 Chrome 执行[两条业务流程](../tests/browser.js)。

修改办理资格或审核提示时，按[退回申请检查指南](../docs/cookbook/检查退回后的办理资格.md)核对角色变化后的实际操作。

</details>
