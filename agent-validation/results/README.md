# Agent / Harness 测试结果

| 宿主 | 演示入口 | 实测记录 |
| --- | --- | --- |
| Codex | [Codex 演示](../demos/codex/README.md) | 待验证 |
| Hermes Agent | [Hermes Agent 演示](../demos/hermes-agent/README.md) | 待验证 |
| OpenClaw | [OpenClaw 演示](../demos/openclaw/README.md) | 待验证 |

每次运行按[记录模板](template.md)复制一份报告，保存为 `results/<宿主名>/<YYYY-MM-DD>-<运行编号>.md`，并在索引中链接对应报告。填写具体用例、生成物与环境版本，以及实测判断和可核对的证据。多次运行使用不同编号。

用例有通过、失败、阻塞和未执行四种状态。记录实际运行数量，同时写明未执行的用例。应用自身的单元测试和浏览器 E2E 可作为运行环境基线，Agent 结论由当轮对话、技能调用和业务结果共同支持。

归档前，移除凭据、Cookie、真实个人数据和私有地址，将可分享的日志片段与运行报告关联。
