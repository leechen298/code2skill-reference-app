# OpenClaw 演示

1. 按[验证准备说明](../../README.md#准备)启动环境并取得该轮生成包。
2. 将完整技能目录放入测试 Agent 的 `<workspace>/skills/`，按生成包说明配置运行工具。用 `openclaw skills check --agent <id>` 核对测试 Agent 可见的技能和运行条件，将 `<id>` 换为实际 Agent ID。 [OpenClaw 的技能目录说明](https://docs.openclaw.ai/tools/skills) · [OpenClaw Skills CLI](https://docs.openclaw.ai/cli/skills)
3. 从实际运行工具的 Gateway 或节点确认演示 API 地址可达。打开测试 Agent 的新会话，从[通用演示](../../README.md#通用演示)复制 Q01 话术，再运行 Q06 → Q11。
4. 若安装成功但自然话术未触发，可在新会话显式选中技能并重跑同一句话。保留首次盲测和显式诊断的各自结果。

记录 OpenClaw 版本、实际测试的 Agent ID、模型及运行方式。将可取得的工具执行记录、业务接口回读和审计证据填入[结果模板](../../results/template.md)。
