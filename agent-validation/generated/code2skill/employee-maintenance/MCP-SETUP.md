# 员工维护 MCP 安装与运行

在本包根目录运行 `npm ci` 安装锁文件固定的运行依赖。若分发时缺少锁文件，可用 `npm install` 安装。需要 Node.js 20 或更新版本。

如果 Consumer Host 支持通过 Skills CLI 安装，可从包根目录运行以下命令，并在提示中选择目标 Agent。也可以由 Host 直接导入 `skills/` 下的三个 Skill 目录。

```bash
npx skills add "$PWD" --skill '*'
```

`npx skills add` 仅安装 Skill，供 Agent 发现流程说明。MCP 使用标准 stdio，另由 Consumer Host 启动和注册。以下命令生成当前包的绝对路径和可离线使用的启动参数，用于映射到 Host 自有的 MCP 设置。

```bash
node --input-type=module -e '
  import { resolve } from "node:path";
  console.log(JSON.stringify({
    command: process.execPath,
    args: [resolve("mcp-tool/index.mjs")],
    cwd: process.cwd(),
    env: {
      CODE2SKILL_EMPLOYEE_MAINTENANCE_API_BASE_URL: "https://employee-api.invalid",
      CODE2SKILL_DRY_RUN: "1"
    }
  }, null, 2));
'
```

- `CODE2SKILL_EMPLOYEE_MAINTENANCE_API_BASE_URL` 为 Employee API 的 HTTP(S) 基址，由 Host 明确注入。基址可带部署路径前缀。空缺或无效时调用在发出网络请求前停止。
- `CODE2SKILL_DRY_RUN=1` 只返回拟发出的请求，不访问网络。真实使用时由 Host 提供已获授权的 API 基址并移除此开关。
- 参考应用的客户端与 API 路由未声明业务认证头。本包发送 `Accept: application/json`，写请求另带 `Content-Type: application/json`。如果部署额外使用认证网关，运行环境需具备该网关要求的访问条件。
- Tool 从 API 取得响应时返回 `httpStatus` 和完整的 `bodyText`。`bodyText` 通常是含 `data` 或 `error` 的 JSON 文本。连接等底层异常通过 MCP 错误结果返回。
- `npm test` 仅使用 mock 或 dry-run，覆盖请求组装和 MCP 初始化、发现与调用。Host 注册、离线通过、真实业务验证和部署分别核对。

只有在另行部署远程 MCP 服务后，才用 Host 的 Streamable HTTP 注册方式。本包入口使用 stdio。
