# MIR Plugin Market (`mir-market`)

[MIR IDE](https://github.com/lihaiyang/mir) 的官方与社区插件市场索引仓库。

## 1. 市场定位与一键安装原理

`mir-market` 是一个轻量级的插件索引仓库，核心文件为根目录的 [`market.json`](./market.json)（由 [`market.schema.json`](./market.schema.json) 约束结构）。

MIR 客户端的一键安装与更新流程如下：

1. **拉取索引**：MIR 内置默认市场源，启动或刷新插件市场时拉取远程 `market.json`（也支持添加自定义 HTTP JSON、Git 仓库或本地路径市场源）。
2. **版本比对**：将 `market.json` 中每个插件的 `version` 与本地已安装插件 `plugin.json` 的版本号进行 Semver 比较，自动标记「可更新」状态。
3. **Git 浅克隆安装**：用户点击「安装」或「升级」时，MIR 调用 `git clone --depth 1` 拉取条目指定的 `gitUrl`（及可选的 `branch` / `subPath`），归档旧版本后复制到 `~/.mir`（`userData/plugins/<pluginId>`）目录。
4. **自动依赖与热启用**：若缺少构建产物且存在 `package.json`，MIR 会自动执行 `npm install` 与 `npm run build`，随后同步声明式 `mcpServers`、`skills`、`rules` 并热激活主进程入口。

---

## 2. `market.json` 字段规范与示例

### 顶层字段

| 字段 | 必填 | 类型 | 说明 |
| --- | --- | --- | --- |
| `$schema` | 否 | `string` | 指向 `./market.schema.json` 以便编辑器校验与提示 |
| `schemaVersion` | 推荐 | `string` | 索引协议版本，当前为 `"1.0.0"` |
| `version` | **是** | `string` | 索引文件修订版本号（Semver，如 `"1.0.0"`） |
| `name` | **是** | `string` | 市场名称（如 `"MIR Official Market"`） |
| `description` | 否 | `string` | 市场简介 |
| `homepage` | 否 | `string` | 市场主页或仓库 URL |
| `updatedAt` | 否 | `string` | ISO 8601 更新时间（如 `"2026-04-20T00:00:00.000Z"`） |
| `plugins` | **是** | `PluginEntry[]` | 插件条目数组 |

### 插件条目字段（`plugins[]`）

| 字段 | 必填 | 类型 | 说明 |
| --- | --- | --- | --- |
| `id` | **是** | `string` | 插件唯一标识，仅允许 `kebab-case`（如 `mir-mail`）或反向域名（如 `com.mir.agent-manager`），需与 `plugin.json` 的 `id` 一致 |
| `name` | **是** | `string` | 插件展示名称 |
| `version` | **是** | `string` | 插件版本号（Semver，如 `"0.1.0"`），需与 `plugin.json` 的 `version` 一致 |
| `gitUrl` | 与 `dirPath` 二选一 | `string` | Git 仓库地址（支持 `https://`、`git+https://`、`ssh://`、`git@...`） |
| `dirPath` | 与 `gitUrl` 二选一 | `string` | 本地目录路径（支持 `~/` 展开），适用于本地调试或私有分发 |
| `description` | 否 | `string` | 插件功能简述 |
| `author` | 否 | `string` | 作者或组织名称 |
| `homepage` | 否 | `string` | 插件文档或仓库地址（`http(s)://`） |
| `tags` | 否 | `string[]` | 搜索标签（不可重复） |
| `capabilities` | 否 | `string[]` | 能力声明，仅允许以下枚举值：`mcpServers` \| `skills` \| `rules` \| `globalPanel` \| `rightPanel` \| `tab` \| `mainProcess` |
| `engines.mir` | 否 | `string` | 兼容的 MIR 最低版本约束（如 `">=0.3.33"`） |
| `subPath` | 否 | `string` | Monorepo 中插件子目录的相对路径（不能以 `/` 开头或包含 `..`） |
| `branch` | 否 | `string` | 指定拉取的 Git 分支或 Tag |
| `intranetOnly` | 否 | `boolean` | 是否为内网专用插件（详见第 4 节） |
| `icon` | 否 | `string` | 插件图标 URL、Emoji 或内置图标标识 |
| `license` | 否 | `string` | SPDX 开源协议标识（如 `MIT`、`Apache-2.0`） |

### 示例条目

```json
{
  "id": "mir-mail",
  "name": "Mail",
  "version": "0.1.0",
  "description": "多邮箱收发与 AI 邮件助手插件：支持 IMAP/SMTP、三栏邮件工作台与内置 MCP Server。",
  "author": "MIR Community",
  "homepage": "https://github.com/lihaiyang/mir-mail",
  "gitUrl": "https://github.com/lihaiyang/mir-mail.git",
  "tags": ["email", "productivity", "mcp", "ai"],
  "capabilities": ["mcpServers", "skills", "rules", "globalPanel", "mainProcess"],
  "engines": {
    "mir": ">=0.3.33"
  },
  "license": "MIT"
}
```

---

## 3. 插件仓库规范

为了让用户在 MIR 中实现「点击即装、装完即用」，插件仓库需遵守以下约定：

1. **必须包含 `plugin.json`**：
   - 仓库根目录（或 `subPath` 指定的子目录）必须存在合法的 `plugin.json`。
   - `plugin.json` 中的 `id` 与 `version` 必须与 `market.json` 保持完全一致。
2. **强烈建议提交预构建产物（零构建一键启用）**：
   - 推荐将编译产物（如 `main.js`、`main-main.js`、`mcp-server.js` 等，以及必要时的无原生依赖 bundle）直接提交到仓库中，避免用户安装时在本机额外执行耗时的 `npm install` / `npm run build` 或因缺少构建工具链而失败。
   - 若插件包含运行期 `dependencies` 且未打包进单文件，请确保 `package.json` 声明完整，MIR 会在安装时自动检测缺失的 `node_modules` 与入口文件并尝试执行安装与构建。
3. **声明式 Agent 能力路径**：
   - `mcpServers` 中可使用 `${pluginDir}` 与 `${pluginDataDir}` 占位符引用插件目录或持久化数据目录。
   - `skills` 与 `rules` 应使用相对于插件根目录的路径。

---

## 4. 内网插件规范（`intranetOnly`）

针对仅在特定企业内网或私有网络环境可用的插件（建议仅通过企业内部自建私有市场源分发，请勿将具体公司内网插件直接提交至公共 `mir-market`）：

```json
{
  "id": "corp-internal-tool",
  "name": "Internal Tool",
  "version": "0.1.0",
  "description": "企业内网专用插件（需连接公司内网或 VPN 后使用）。",
  "gitUrl": "https://git.example.com/mir-plugins/corp-internal-tool.git",
  "intranetOnly": true,
  "tags": ["intranet"]
}
```

1. 在私有市场源的 `market.json` 中显式设置 `"intranetOnly": true`，并建议在 `tags` 中加入 `"intranet"`、在 `description` 中注明网络与环境前提条件。
2. **自定义 Git 地址覆盖**：当插件标记为 `intranetOnly: true` 时，MIR 客户端会在安装前提示用户确认网络环境，并允许用户填写或覆盖内网私有 Git 仓库地址（例如公司内网 GitLab / Code 仓库镜像），而无需修改公共索引。
3. 请勿在公共 `market.json` 中暴露内网敏感域名、内网 IP、Token 或内部凭据；若插件源码仅托管在内网，可将 `gitUrl` 指向占位或公开说明仓库，由用户在安装弹窗中填入实际内网 Git 地址，或通过公司内部自建私有市场源分发。

---

## 5. 如何提交新插件到 `mir-market`

欢迎社区开发者提交优质 MIR 插件：

1. **Fork 本仓库** 并克隆到本地：
   ```bash
   git clone https://github.com/<your-username>/mir-market.git
   cd mir-market
   ```
2. **编辑 `market.json`**：
   - 在 `plugins` 数组末尾添加你的插件条目。
   - 确认 `id` 全局唯一、`version` 为合法 Semver、且 `gitUrl`（及可选 `subPath`）指向包含 `plugin.json` 的可访问仓库。
3. **运行本地校验**（需 Node.js >= 20，无第三方依赖）：
   ```bash
   npm test
   ```
   校验通过后会输出：
   ```text
   OK: market.schema.json & market.json are valid (N plugins verified).
   ```
4. **提交 Pull Request**：
   - 推送分支并向 `main` 提交 PR，说明插件用途、能力列表与测试情况。
   - GitHub Actions 会自动运行 `.github/workflows/validate.yml` 执行 `npm test`，校验通过后即可进入人工 Review 与合并。
