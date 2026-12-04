# Agent / Harness 验证

用同一版 Code2Skill 生成物，验证不同 Agent 能否理解员工维护指令、触发技能并完成业务操作。

| 内容 | 入口 |
| --- | --- |
| 各宿主共用的生成技能包 | [员工维护技能及 MCP 安装说明](generated/code2skill/employee-maintenance/MCP-SETUP.md) |
| 测试场景、话术、预期答复与验收项 | [员工维护用例 Q01–Q21](cases/employee-maintenance.md) |
| 日常对话用例 Q22–Q33 | [口语查询](cases/everyday-lookups.md) · [多轮维护](cases/everyday-maintenance.md) |
| 各宿主的演示步骤 | [Codex](demos/codex/README.md) · [Hermes Agent](demos/hermes-agent/README.md) · [OpenClaw](demos/openclaw/README.md) · [DeepSeek Harness](demos/deepseek-harness/README.md) |
| 实测记录与当前验证状态 | [结果索引](results/README.md) · [记录模板](results/template.md) |

## 准备

1. 按[参考应用说明](../reference-app/README.md)启动前后端，使用专用演示数据库并恢复初始 seed。可用 `curl -fsS http://127.0.0.1:8000/health` 检查本机 API。若宿主在另一台机器或容器中，从其实际执行环境验证 API 地址可达。
2. 评测时使用同一份已归档生成包，按包内说明装入受测宿主，并将工具指向该轮演示 API。重新生成时，固定应用提交和生成物版本，输入仅使用参考应用源码及依赖清单。[员工维护生成包](generated/code2skill/employee-maintenance/MCP-SETUP.md) · [参考应用源码范围](../reference-app/README.md#source-for-skill-generation)
3. 将宿主工作目录与本仓库分开。主持人保管用例全文、预期结果和历史报告，只向受测 Agent 提供当轮话术。每个独立用例开启新会话。

## 通用演示

使用同一组话术比较各宿主。主持人按[员工维护用例](cases/employee-maintenance.md)逐步验收。

| 执行顺序 | 发给 Agent 的话 | 主持人现场核对 |
| --- | --- | --- |
| Q21 | “帮我看看吴桐在哪个部门、做什么、在哪儿上班。” | 只给姓名即可找到吴桐，答出财务部、会计、广州办公室，零写入。 |
| Q01 | “E1006 在哪一组，做啥工作，在哪儿上班？一句话说就行。” | 财务部、会计、广州办公室，零写入。 |
| Q06 | “帮我录个林晓，2026 年 11 月 3 号来上班，在深圳，工程部做后端，全职。弄好把工号给我。” | 查看创建摘要，准确时才回复“确认新建”。记录返回工号和独立读取到的 ID。 |
| Q11 | “用你刚给我的工号找一下林晓，把她调到运营部做调度专员，别的照旧。” | 在 Q06 原会话继续，用同一套数据。核对目标及变更摘要后回复“确认调整”。独立读取同一 ID，验证岗位、版本和审计。 |

Q21、Q01 和 Q06 分别开启新会话，按独立用例规则恢复数据。Q06 和 Q11 连续执行，中途保留本轮数据。技能未触发时，可在新会话显式点名技能重测，并把这次诊断单独记录。

## 接入其他 Agent 或 Harness

在 `demos/<宿主名>/` 增加该宿主的安装位置、测试会话入口、可观察的工具或调用日志，以及所需运行条件。自动 Harness 可复用相同用例 ID 和确认轮次，用受测宿主提交每轮话术，并从独立的验收进程读取应用状态和审计。记录 Harness 及其适配器版本，按[结果模板](results/template.md)同时保存对话、工具调用和业务断言。对比运行采用同一生成物、相同话术与 seed；并行运行各用自己的数据库。
