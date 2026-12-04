# Hermes Agent 演示

1. 按[验证准备说明](../../README.md#准备)启动环境并取得该轮生成包。
2. 在测试用户环境中，将完整技能目录放进 Hermes 的技能目录。默认使用 `~/.hermes/skills/`。运行 `hermes skills list` 检查能否看到技能，并按生成包说明配置运行所需工具。 [Hermes Agent 的技能安装与发现说明](https://hermes-agent.nousresearch.com/docs/user-guide/features/skills)
3. 在独立目录中开启 Hermes 对话。从[通用演示](../../README.md#通用演示)复制 Q01 话术，核对回复和调用证据，再运行 Q06 → Q11。
4. 如果技能可见但未被触发，在新会话通过对应的技能斜杠命令显式选择，再输入同一条话术。将这次结果记为诊断。 [Hermes Agent 的技能使用说明](https://hermes-agent.nousresearch.com/docs/guides/work-with-skills)

记录 Hermes 版本、模型和测试配置。运行日志可用时保存待测技能加载与工具调用片段，并按[结果模板](../../results/template.md)记录独立的业务验真。
