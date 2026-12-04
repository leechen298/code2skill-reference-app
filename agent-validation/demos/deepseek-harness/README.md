# DeepSeek Harness 员工维护 Demo

这个 Demo 通过 DeepSeek Harness 加载 Code2Skill 生成的技能并执行 MCP 调用。测试版本为 Harness `0.2.2-rc.5`，模型路由为 `openai-codex / gpt-6.2-sol / xhigh`。[官方发布](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.2.2-rc.5) · [SDK 用法](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.2.2-rc.5/packages/sdk/client)

## 准备环境

1. 按参考应用说明启动一个专用的本地测试 API 与 SQLite 库。把它的地址记为 `C2S_DEMO_API_URL`。[启动与重置](../../../reference-app/README.md#data-reset)
2. 在生成包目录运行 `npm ci`，再把 `skills/` 下三个技能目录复制到独立 Harness 工作区的 `.dsh/skills/`。将生成包绝对路径记为 `C2S_EMPLOYEE_PACKAGE`。[生成包与 MCP 说明](../../generated/code2skill/employee-maintenance/MCP-SETUP.md)
3. 在独立 Harness Home 里准备 `openai-codex` 的凭据。已通过 Harness 原生授权登录时，可以删除示例配置的 `apiKeyEnv` 行。使用现有短期访问凭据时，通过进程环境设置 `C2S_CODEX_ACCESS_TOKEN`，凭据由官方 Codex 模型端点验证。[Harness 授权说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/llm/llm-pi-ai/README.md#authenticate-provider-routes)

## 执行

从独立工作目录启动 SDK profile。将 `DSH_HOME` 和 `DSH_AGENTS_HOME` 指向测试专用目录。

```bash
npx --yes @deepseek-ai/dsh@0.2.2-rc.5 --profile sdk --patch /absolute/path/to/harness.patch.example.yml
```

以 SDK 的 stdio JSON-RPC 协议发送 `initialize`，指定 `cwd`、`provider: openai-codex`、`model: gpt-6.2-sol` 和 `reasoningEffort: xhigh`。每个独立用例使用新的 `sessionId`，每轮用 `session/prompt` 发送当轮话术并等到 `turn/end`。Q06 与 Q11 沿用同一 `sessionId`。用例包含写入前确认门槛及逐轮独立核验项。[SDK 协议](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/sdk/protocol/src/types.ts) · [实测用例](cases.md)

通用场景之外，可继续验证 Q22–Q33。按用例逐轮发送原话，并在回复符合对应条件后才发送下一轮。[口语查询](../../cases/everyday-lookups.md) · [多轮维护](../../cases/everyday-maintenance.md)

在 `session.event` 中核对技能加载、`mcp__employee__` 工具调用及结果。独立检查 API 请求日志、目标员工和审计记录，再填写结果模板。[结果索引](../../results/README.md)
