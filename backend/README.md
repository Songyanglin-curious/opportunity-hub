---
description: 启动商机汇本地服务、配置 MySQL、生成虚构数据并核验业务操作。
kind: module
---
# 商机汇本地服务

## 摘要

ASP.NET Core Web API 在本机提供商机汇接口，按需提供构建好的网页。演示程序和浏览器共用命令处理逻辑。持久数据保存在 MySQL。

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

从浏览器操作线索和项目，切换身份验证不同权限，或用命令行重放一组虚构客户活动。只想了解业务时先看[产品设计](../docs/subsystems/商机汇.md)。

## 使用方式

### 前置条件

在仓库根目录运行。使用 .NET 10 SDK 和 MySQL。仓库工具需要 Node.js 22.18 以上、pnpm 11.24.0，首次执行 `pnpm install --frozen-lockfile`。本机已用 Windows、.NET SDK 10.0.404、Node.js 24 和 MySQL 9.5 验证。

### 最小可用示例

仅构建后端可运行 `dotnet build backend`。已有配置和数据表时执行 `dotnet run --project backend/Hub.Api`，从 [OpenAPI](http://127.0.0.1:4173/openapi/v1.json) 查看接口。无需启动 Vite 或构建前端。

Windows 已安装 MySQL Server 时执行 `pnpm demo`。它依次启动独立实例、建表、构建两个工程、生成演示记录并运行服务。看到本机地址后打开 [工作台](http://127.0.0.1:4173/)。首次默认进入东部协作区，再次启动保留同名范围及已有业务记录。

- `pnpm db:local` 默认在本机 33306 端口启动专用 MySQL。首次初始化可通过 `HUB_MYSQL_PORT` 指定其他空闲端口，后续以本目录配置为准。通过 `MYSQL_BIN` 可以指定包含 `mysqld.exe` 和 `mysqladmin.exe` 的目录。数据、随机生成的本地凭据和日志保存在已忽略的 `.local/mysql/` 下。服务不注册为系统启动项。
- `pnpm db:init` 只创建缺少的表。`pnpm simulate` 让演示角色提交、研判、回复和认定。`pnpm run build` 执行类型检查并构建两个工程。`pnpm start` 运行已构建的应用。
- `pnpm db:sample` 创建缺表后只在业务表全部为空时导入[固定样例](../数据库/演示数据.sql)。日常演示默认使用模拟程序。恢复旧记录前请按[换机指南](../docs/cookbook/换机开发.md)准备空库。
- 关闭应用终端或按 Ctrl+C 停止网页服务。`pnpm db:stop` 单独停止本项目的数据库进程，保留数据目录。
- 若选定的数据库端口已被其他实例占用，脚本会退出。检查项目实例的 `.local/mysql/mysql.log` 和进程归属，避免改动其他服务。
- 网页端口被占用时，启动命令会核对现有服务的项目目录和数据库目标。确认相同时打印已有地址并正常退出，原进程继续提供服务。若无法确认，保留现有进程并提示更换端口。可在 PowerShell 中执行 `$env:PORT = '4174'`，再执行 `pnpm start`，前提是 4174 空闲且页面已经构建。

### 配置

[API 配置](Hub.Api/Infrastructure/Settings.cs)和[数据库工具](../数据库/store.ts)依次使用进程变量、根目录 `.env` 或自动生成的 `.local/mysql/local.env`。存在 `.env` 时不会再合并自动生成的文件。使用已有本地空库时参考[环境变量样例](../.env.example)，跳过 `pnpm db:local`，从建表步骤起执行。自备库的账号需能建表、建外键及读写演示库，测试还需有独立同名加 `_test` 后缀的库和对应权限。自备库接入未在其他电脑上验证。

| 配置 | 默认值 | 含义 |
|---|---|---|
| `PORT` | 4173 | 仅绑定本机回环地址 |
| `MYSQL_HOST`、`MYSQL_PORT` | 本机脚本写入 127.0.0.1 和 33306 | 自备实例的端口缺省为 3306 |
| `MYSQL_DATABASE`、`MYSQL_USER`、`MYSQL_PASSWORD` | 本机脚本创建，手动接入时必需 | 使用开发专库，避免和其他应用共库 |
| `MYSQL_PUBLIC_KEY` | 自动实例读取本机公钥 | 自备库需要完整密码认证时可提供对应公钥路径 |

## 行为契约

[入口](Hub.Api/Api/Endpoints.cs)处理同源 JSON 请求和授权附件下载。业务操作只接收[命令契约](Hub.Api/Domain/Commands.cs)中的动作。服务端校验失败返回 400，身份或范围不符返回 401 或 403，记录已变化返回 409。写入遇到错误整笔回滚，客户端可以用原标识重试同一个动作。附件单次限一个，最大 2 MB。演示库和测试库分开，`pnpm test` 会在后者创建独立测试范围并写入样例。

HTTP 错误返回 `{ message }`，超出 3 MB 的请求体由应用返回 413，超过服务器传输上限可能直接断开。实例探测为 HEAD，不带正文。接口变更同步[前端契约](../frontend/README.md#行为契约)。独立运行 `dotnet test backend` 只验证 .NET 规则，HTTP 和启动测试见[根目录验证](../README.md#本地验证)。

要单独运行 HTTP 场景，先完成后端构建，在根目录执行 `node --test tests/http.test.ts`。默认启动测试库专用实例。设置 `HUB_TEST_URL` 可改连已经指向同一测试库的本机服务。测试在发送业务命令前核对新建范围的人员编号。

## 职责边界

本服务只提供登记、协作、反馈、公示及审核所需的最小数据。外部项目的立项、交付和激励兑现由企业自行处理。

## 内部设计

<details>
<summary>实现细节</summary>

### 依赖关系

网页通过本地 HTTP 访问查询和操作。模拟器直接调用相同的命令入口，不伪造状态或报表结果。查询使用一致读，写入在工作范围内串行处理，锁后读取已提交数据，避免重试请求复用旧快照。

### 源码导航

| 路径 | 职责 |
|---|---|
| [操作](Hub.Api/Application/Actions.cs)、[校验](Hub.Api/Domain/Rules.cs) | 身份、版本、幂等、权限和事务 |
| [线索](Hub.Api/Application/Leads.cs)、[公示](Hub.Api/Application/Projects.cs) | 批量动作与审核 |
| [查询](Hub.Api/Application/Queries.cs) | 可见字段、统计、附件读取 |
| [模拟](Hub.Api/Demo/Simulation.cs) | 虚构角色的操作序列 |

</details>

## 延伸阅读

- [工作台演示](../docs/cookbook/商机汇演示.md)串联一次跨角色操作。
- [项目架构](../docs/architecture.md)列出各模块修改入口。
- [数据库基线](../docs/persistence-changes/2026-12-15-商机汇初始结构.md)说明实际表结构的来源。

## 已知限制与暂缓工作

- 演示身份可直接切换，不提供生产账号、访问凭据或附件内容审查。请勿接入真实客户资料。
- 工作范围内的可见记录一次读取，客户端筛选和分页。大量并发、长期历史库和多节点部署未做容量验证。
- 提醒只在应用内呈现。关闭网页不会发送邮件或即时消息，其他人的变更可手动刷新查看。

### 开发备注

<details>
<summary>核对表结构</summary>

服务用 Dapper 和 MySqlConnector 执行参数化 SQL。连接和事务见[数据库访问](Hub.Api/Infrastructure/Database.cs)。用 `pnpm db:check` 比较实际数据库和已接受结构。切换数据库版本后先逐表检查 DDL 文本差异。

</details>
