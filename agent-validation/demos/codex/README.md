# Codex 演示

1. 按[验证准备说明](../../README.md#准备)启动环境并取得该轮生成包。
2. 在独立测试工作目录中，将完整的本地技能目录放在 `.agents/skills/<技能目录>/`，保留 `SKILL.md` 和随包资源。按生成包说明配置运行所需工具。 [OpenAI 的项目技能安装说明](https://developers.openai.com/api/reference/cli)
3. 在测试目录开启 Codex 会话，发送通用演示的 Q01 话术。确认运行记录可核实是否调用了待测技能，再运行 Q06 → Q11。实际提交给 Codex 的内容从[通用演示](../../README.md#通用演示)复制。
4. 若自然话术未触发技能，在新会话用 `$技能名称` 显式选择已安装的技能，再发送同一条话术。将显式调用记为单独的诊断记录。 [OpenAI 的技能触发与评估示例](https://developers.openai.com/blog/eval-skills)

保存 Codex 版本和所用模型，记录会话中可见的技能、工具及员工业务请求。按[结果模板](../../results/template.md)提交实际证据。
