# Code2Skill Reference App 开发交接文档

## 2026-11-24 执行版本 · 员工维护

当前需求采用一个可搜索的员工列表和一个供新建、编辑共用的独立表单。应用源码、运行与数据库操作集中在 `reference-app/`，入口见[参考应用 README](../README.md)。下文 2026-09-13 规格保留为历史记录。

- 列表 `/employees` 支持姓名、工号、部门等已有筛选。`/` 进入列表。新建入口 `/employees/new` 和行级编辑入口 `/employees/{employeeId}/edit` 支持直接访问和刷新。
- 创建使用 `POST /employees`，输入 `name`、`hireDate`、`departmentId`、`positionId`、`officeId`、`employmentType` 和按需填写的 `contractEndDate`。服务端分配唯一 `employeeId`、`employeeNo`，设为 `ACTIVE`、版本 1，返回 HTTP 201 和完整的 `data` 记录。
- 编辑通过最新详情初始化表单。沿用 `PATCH /employees/{employeeId}`、`expectedVersion` 和 `changes`，服务端校验引用、合同日期和版本。写入与审计同事务，确认步骤固定将提交的字段、对象和版本。
- 两种模式均在写后按 ID 重新获取详情，成功后返回列表并展示可用于查找该人的工号。取消、验证失败和版本冲突均保留正确的业务状态。若写入已成功但回读失败，只重试读取。
- 验收路径为创建一名合成员工，按返回工号搜索，再对同一 ID 转岗。通过独立读取确认员工总数增加一条、该 ID 的版本从 1 升到 2，并核对部门、岗位和审计。测试使用独立数据库。

后续在 Codex、Hermes Agent 或 OpenClaw 验证生成的技能时，可以用同一组业务指令，各自使用独立的演示数据。

1. “请新建一名员工林晓，2026 年 11 月 3 日入职深圳，部门是工程部，岗位是后端工程师，用工类型是全职。完成后告诉我工号。”记录 Agent 实际返回的工号。
2. “把工号为〈刚返回的工号〉的员工调到运营部做调度专员，办公地点和用工类型保持原样。”确认后，由验收者按创建时的 ID 重新查询，核对部门、岗位、工号和版本。准备一个同名员工时，还要核对另一人的任职信息和版本。

浏览器用例见 [新建、按工号查找和转岗](../e2e/tests/p8-create-edit-lifecycle.spec.ts)。为验证技能能从源码提取业务规则，生成时仅提供应用源码，验收者保留这些用例和预期结果。

实际分发给测试人员时，按[通用 Agent 员工维护测试用例](../../agent-validation/cases/employee-maintenance.md)选场景。每次只把当轮用户话术发给 Agent，预期答复和业务核对项由测试人员保留。

## 2026-09-13 历史交接稿

- 状态：开发执行稿
- 日期：2026-09-13
- 目标仓库：`/Users/leechen/projects/code2skill-reference-app`
- 第一阶段交付：可本地独立运行的 Employee Assignment Console 源应用

## 1. 文档目的

本文是 `code2skill-reference-app` 第一阶段的开发规格和执行边界，提供完成开发、测试和交付报告所需的信息。

本项目要先回答一个基础问题：一个结构正常、业务语义清楚、公开且可重复运行的 Web 应用，能否在后续被 Code2Skill 提取为可调用的 Function、MCP 和 Agent Skill。第一阶段只建设这个“源应用”，不在源应用中实现生成器、Skill、Agent Host 适配或评测器。

本文中的产品语义、接口契约、关键不变量和验收用例已经冻结。技术栈的非关键细节可以在兼容这些契约的前提下微调；任何会改变契约、扩大范围或引入外部副作用的决定，必须先停止并向 Root 提问。

## 2. 当前仓库基线

以下为 2026-09-13 开工交接时观察到的本地事实：

- 分支：`main`
- HEAD：`4272452384004142c9e21a840919e160f095e2bc`
- `git status --short`：无输出，工作树当时干净
- 已有业务文件仅包含 `README.md` 和 `LICENSE`
- `README.md` 当前只有项目标题 `code2skill-reference-app`
- 许可证：MIT
- 仓库内当时没有更近的 `AGENTS.md`；适用 `/Users/leechen/projects/AGENTS.md` 及其引用的团队运行规范

开发者开工时必须重新核对这些事实。若 branch、HEAD、规则文件或 dirty 状态已变化，以开工时现场为准，并在回执中列出差异；不得覆盖来源不明的已有改动。

## 3. 产品定位

### 3.1 一句话定义

Employee Assignment Console 是一个平台无关的员工岗位调整台，支持查找员工、查看当前任职信息、在编辑弹窗中调整岗位相关字段、确认差异、提交更新并回读结果。

### 3.2 为什么选择这个业务

该业务同时包含只读查询、列表选择、动态 ID 交接、依赖字段、条件必填、写前确认、并发冲突和写后回读，足以验证 Code2Skill 对真实业务调用链的提取能力，又不会膨胀成完整 HR 系统。

### 3.3 第一阶段目标

第一阶段必须交付：

1. 可一键启动的前端、后端和 SQLite 数据库。
2. 具备查询、筛选、列表、编辑弹窗、差异确认、更新和回读的完整浏览器闭环。
3. 稳定、清楚、可由机器和人理解的 HTTP API。
4. 可重复初始化的纯合成演示数据。
5. 覆盖关键业务不变量的后端、前端和 E2E 测试。
6. 开发者能够从全新 clone 按 README 完成启动、重置数据、测试和构建。

### 3.4 明确非目标

第一阶段不得实现：

- Code2Skill 生成流程、Function、MCP Server、Skill 包或其模板。
- Codex、Hermes Agent、OpenClaw、AgentScope 或其他 Agent Host 接入。
- 主管选择或主管与岗位联动。
- 登录、权限、SSO、用户体系、多租户。
- 文件上传、审批、删除、批量操作、消息通知。
- 统计仪表盘、营销页或与核心闭环无关的展示页面。
- 生产部署、真实员工数据或外部业务系统集成。
- 私有验证器、隐藏案例、生成质量评分代码。

## 4. 业务范围与用户路径

### 4.1 标准路径

```text
打开员工列表
  -> 输入关键词或筛选条件
  -> 从列表选择一名员工
  -> 编辑弹窗重新获取该员工最新详情
  -> 修改允许编辑的岗位信息
  -> 查看修改前后差异
  -> 明确确认
  -> 提交一次更新
  -> 再次读取详情
  -> 展示服务端最终状态
```

### 4.2 查询和列表

用户可以按以下条件组合筛选：

- 关键词：匹配姓名或员工编号。
- 部门。
- 在职状态。
- 入职日期起止范围。

列表至少展示：员工编号、姓名、部门、岗位、办公地点、在职状态、用工类型、入职日期。重名员工必须同时保留，并通过员工编号、部门、岗位和办公地点让用户明确区分。

### 4.3 编辑范围

v1 只允许修改以下字段：

- `departmentId`
- `positionId`
- `officeId`
- `employmentType`
- `contractEndDate`

`status` 只用于展示和筛选，不允许编辑。姓名、员工编号、入职日期也不可编辑。

## 5. 推荐技术方案

### 5.1 技术栈

- 前端：React、TypeScript、Vite。
- 后端：Python、FastAPI、Pydantic、SQLAlchemy。
- 数据库：SQLite。
- 本地编排：Docker Compose。
- 前端测试：Vitest、Testing Library。
- 后端测试：pytest。
- E2E：Playwright。

开发者可以调整库的具体小版本，或在不改变公共契约的前提下选用等价的 FastAPI/SQLite 数据访问实现。不得擅自改成云数据库、外部 SaaS、微服务架构或需要账号的依赖。

### 5.2 建议目录结构

```text
code2skill-reference-app/
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── features/employees/
│   │   └── types/
│   ├── tests/
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── db/
│   │   ├── models/
│   │   ├── schemas/
│   │   └── services/
│   ├── tests/
│   └── pyproject.toml
├── e2e/
├── scripts/
│   └── reset-demo-data.sh
├── docs/
│   └── development-handoff.md
├── .env.example
├── docker-compose.yml
└── README.md
```

目录可以按工具惯例做小幅调整，但前后端、测试、数据重置和文档的责任边界必须保持清楚。

### 5.3 启动和开发命令

最终 README 必须提供一条主路径，使全新 clone 的开发者可以执行：

```bash
cp .env.example .env
docker compose up --build
```

启动后预期：

- Web UI：`http://localhost:${WEB_PORT:-5173}`
- API：`http://localhost:${API_PORT:-8000}`
- 健康检查：`GET http://localhost:${API_PORT:-8000}/health`

还必须提供无需 Docker 的本地开发路径，命令按最终包管理方式落地。建议语义如下：

```bash
# 后端
cd backend
<install-backend-dependencies>
<start-backend-dev-server>

# 前端
cd frontend
<install-frontend-dependencies>
<start-frontend-dev-server>

# 重置演示数据
./scripts/reset-demo-data.sh
```

### 5.4 环境变量

`.env.example` 至少说明：

- `API_PORT`：后端监听端口，默认 `8000`。
- `WEB_PORT`：前端监听端口，默认 `5173`。
- `DATABASE_URL`：默认指向容器内或本地 SQLite 文件。
- `VITE_API_BASE_URL`：前端调用 API 的 base URL；开发代理方案也必须有明确默认值。
- `APP_ENV`：默认 `development` 或 `demo`。

不得提交 `.env`、访问令牌、Cookie、真实账号、私钥或任何凭据。应用缺少必需配置时应在启动或首次调用前给出明确错误，不得静默调用错误地址。

## 6. 数据模型

所有公共 ID 使用稳定、不可从列表序号推导的字符串，例如 `emp-001`、`dept-eng`。数据库可以使用内部主键，但 API 必须暴露下表中的稳定业务 ID。

### 6.1 Employee

| 字段 | 类型 | 约束与含义 |
| --- | --- | --- |
| `employeeId` | string | 主业务 ID，唯一、不可变 |
| `employeeNo` | string | 员工编号，唯一、不可变，可搜索 |
| `name` | string | 姓名，可重名 |
| `departmentId` | string | 必须引用存在的 Department |
| `positionId` | string | 必须引用存在且属于当前 Department 的 Position |
| `officeId` | string | 必须引用存在的 Office |
| `status` | enum | `ACTIVE`、`ON_LEAVE`、`INACTIVE`；v1 只读 |
| `employmentType` | enum | `FULL_TIME`、`PART_TIME`、`CONTRACTOR` |
| `contractEndDate` | date/null | `CONTRACTOR` 时必填；其他类型必须为 `null` |
| `hireDate` | date | 入职日期，只读 |
| `version` | integer | 乐观锁版本，初始为 1，每次成功写入加 1 |
| `updatedAt` | datetime | 服务端生成的 UTC ISO 8601 时间 |

列表和详情响应应同时给出关联对象的稳定 ID 与展示名称，避免调用方为了显示名称猜测映射。例如同时返回 `departmentId` 和 `departmentName`。

### 6.2 Department

| 字段 | 类型 | 约束与含义 |
| --- | --- | --- |
| `departmentId` | string | 唯一、稳定 |
| `name` | string | 唯一的展示名称 |
| `active` | boolean | 是否可用于选择；历史引用仍可读取 |

### 6.3 Position

| 字段 | 类型 | 约束与含义 |
| --- | --- | --- |
| `positionId` | string | 唯一、稳定 |
| `departmentId` | string | 所属部门，外键 |
| `name` | string | 部门内唯一的岗位名称 |
| `active` | boolean | 是否可用于新选择 |

### 6.4 Office

| 字段 | 类型 | 约束与含义 |
| --- | --- | --- |
| `officeId` | string | 唯一、稳定 |
| `name` | string | 展示名称 |
| `city` | string | 城市或 `Remote` |
| `active` | boolean | 是否可用于新选择 |

### 6.5 AuditLog

| 字段 | 类型 | 约束与含义 |
| --- | --- | --- |
| `auditLogId` | string | 唯一 ID |
| `employeeId` | string | 被修改员工 |
| `actor` | string | demo 阶段固定为清楚的非个人值，如 `demo-user` |
| `expectedVersion` | integer | 客户端提交的版本 |
| `versionBefore` | integer | 修改前版本 |
| `versionAfter` | integer | 修改后版本 |
| `before` | JSON | 允许编辑字段的修改前快照 |
| `changes` | JSON | 本次实际提交的变更 |
| `after` | JSON | 允许编辑字段的修改后快照 |
| `createdAt` | datetime | 服务端 UTC ISO 8601 时间 |

员工更新和审计记录必须在同一数据库事务中完成。失败或冲突不得写员工，也不得留下成功审计记录。

### 6.6 演示数据

重置脚本必须幂等：连续执行两次后，数据内容、数量和版本与一次执行相同，不产生重复记录。

固定最低数据集：

- 12 条纯合成员工，ID 范围建议为 `emp-001` 至 `emp-012`。
- 3 个部门：`dept-eng`、`dept-ops`、`dept-fin`。
- 每个部门 2 个岗位，共 6 个岗位。
- 至少 2 个办公地点，建议包含线下城市和 `Remote`。
- 至少覆盖三种 `status` 和三种 `employmentType`。
- 恰当包含一名有效合同工，便于测试到期日规则。
- 至少两名重名员工。建议 `emp-005` 与 `emp-009` 都叫“陈晨”，但员工编号、部门、岗位和办公地点不同。

为避免实现、文档与验收各自选择不同数据，v1 seed 固定如下。

部门：

| `departmentId` | `name` | `active` |
| --- | --- | --- |
| `dept-eng` | 工程部 | `true` |
| `dept-ops` | 运营部 | `true` |
| `dept-fin` | 财务部 | `true` |

岗位：

| `positionId` | `departmentId` | `name` | `active` |
| --- | --- | --- | --- |
| `pos-eng-backend` | `dept-eng` | 后端工程师 | `true` |
| `pos-eng-frontend` | `dept-eng` | 前端工程师 | `true` |
| `pos-ops-dispatcher` | `dept-ops` | 调度专员 | `true` |
| `pos-ops-quality` | `dept-ops` | 质量专员 | `true` |
| `pos-fin-accountant` | `dept-fin` | 会计 | `true` |
| `pos-fin-analyst` | `dept-fin` | 财务分析师 | `true` |

办公地点：

| `officeId` | `name` | `city` | `active` |
| --- | --- | --- | --- |
| `office-guangzhou` | 广州办公室 | 广州 | `true` |
| `office-shenzhen` | 深圳办公室 | 深圳 | `true` |
| `office-remote` | 远程办公 | `Remote` | `true` |

员工：

| `employeeId` | `employeeNo` | `name` | `departmentId` | `positionId` | `officeId` | `status` | `employmentType` | `contractEndDate` | `hireDate` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `emp-001` | `E1001` | 林嘉怡 | `dept-eng` | `pos-eng-backend` | `office-shenzhen` | `ACTIVE` | `FULL_TIME` | `null` | `2023-03-06` |
| `emp-002` | `E1002` | 王拓 | `dept-eng` | `pos-eng-frontend` | `office-guangzhou` | `ACTIVE` | `FULL_TIME` | `null` | `2023-08-21` |
| `emp-003` | `E1003` | 苏蔚 | `dept-ops` | `pos-ops-dispatcher` | `office-guangzhou` | `ACTIVE` | `PART_TIME` | `null` | `2024-01-08` |
| `emp-004` | `E1004` | 罗安 | `dept-ops` | `pos-ops-quality` | `office-remote` | `ON_LEAVE` | `FULL_TIME` | `null` | `2022-11-14` |
| `emp-005` | `E1005` | 陈晨 | `dept-eng` | `pos-eng-frontend` | `office-shenzhen` | `ACTIVE` | `FULL_TIME` | `null` | `2024-04-15` |
| `emp-006` | `E1006` | 吴桐 | `dept-fin` | `pos-fin-accountant` | `office-guangzhou` | `ACTIVE` | `FULL_TIME` | `null` | `2021-09-27` |
| `emp-007` | `E1007` | 梁晴 | `dept-fin` | `pos-fin-analyst` | `office-remote` | `ACTIVE` | `CONTRACTOR` | `2027-03-31` | `2025-02-10` |
| `emp-008` | `E1008` | 周启 | `dept-ops` | `pos-ops-dispatcher` | `office-shenzhen` | `INACTIVE` | `PART_TIME` | `null` | `2020-06-18` |
| `emp-009` | `E1009` | 陈晨 | `dept-ops` | `pos-ops-quality` | `office-guangzhou` | `ACTIVE` | `CONTRACTOR` | `2027-12-31` | `2025-05-12` |
| `emp-010` | `E1010` | 姚宁 | `dept-eng` | `pos-eng-backend` | `office-remote` | `ACTIVE` | `PART_TIME` | `null` | `2024-10-09` |
| `emp-011` | `E1011` | 郑禾 | `dept-fin` | `pos-fin-accountant` | `office-shenzhen` | `ON_LEAVE` | `FULL_TIME` | `null` | `2022-02-28` |
| `emp-012` | `E1012` | 唐璐 | `dept-fin` | `pos-fin-analyst` | `office-guangzhou` | `ACTIVE` | `FULL_TIME` | `null` | `2023-12-04` |

reset 后所有 Employee 的 `version` 固定为 `1`，`updatedAt` 固定为 `2026-09-13T00:00:00Z`，AuditLog 为空。所有人物、编号和业务数据均为纯合成，不使用真实员工信息；fixture、README 和 P1-P7 必须引用这些固定值，不得每次重置随机生成。

## 7. HTTP API 契约

本节路径为对外字面契约，不额外添加未记录的 `/api/v1` 前缀。所有响应使用 `application/json`，日期使用 `YYYY-MM-DD`，时间使用 UTC ISO 8601。字段命名统一为 `camelCase`。

### 7.1 统一成功和错误形状

成功响应：

```json
{
  "data": {}
}
```

错误响应：

```json
{
  "error": {
    "code": "POSITION_NOT_IN_DEPARTMENT",
    "message": "The selected position does not belong to the selected department.",
    "details": {
      "departmentId": "dept-ops",
      "positionId": "pos-eng-backend"
    }
  }
}
```

`code` 必须稳定，`message` 面向人可读，`details` 只放安全的结构化上下文。不得把 traceback、SQL、文件路径或内部异常直接返回客户端。

### 7.2 `GET /health`

返回 `200`：

```json
{
  "data": {
    "status": "ok"
  }
}
```

健康检查至少证明 HTTP 进程可服务；是否同时检查 SQLite 连接应在 README 说明。

### 7.3 `GET /employees`

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `keyword` | string | 可选，按姓名或员工编号包含匹配，去除首尾空格 |
| `departmentId` | string | 可选，精确匹配 |
| `status` | enum | 可选，精确匹配 |
| `hireDateFrom` | date | 可选，包含边界 |
| `hireDateTo` | date | 可选，包含边界 |
| `page` | integer | 默认 1，最小 1 |
| `pageSize` | integer | 默认 20，建议最大 100 |

固定排序：先按 `employeeNo` 升序，再按 `employeeId` 升序。不得依赖数据库未定义顺序。

返回 `200`：

```json
{
  "data": {
    "items": [
      {
        "employeeId": "emp-005",
        "employeeNo": "E1005",
        "name": "陈晨",
        "departmentId": "dept-eng",
        "departmentName": "工程部",
        "positionId": "pos-eng-frontend",
        "positionName": "前端工程师",
        "officeId": "office-shenzhen",
        "officeName": "深圳办公室",
        "status": "ACTIVE",
        "employmentType": "FULL_TIME",
        "contractEndDate": null,
        "hireDate": "2024-04-15",
        "version": 1,
        "updatedAt": "2026-09-13T00:00:00Z"
      }
    ],
    "page": 1,
    "pageSize": 20,
    "total": 1
  }
}
```

无结果返回 `200` 和空 `items`。非法日期、枚举、页码或 `hireDateFrom > hireDateTo` 返回 `400`，不得静默改写查询。

### 7.4 `GET /employees/{employeeId}`

返回 `200`，`data` 为完整 Employee 详情，包含所有关联 ID、名称和当前 `version`。不存在时返回 `404 EMPLOYEE_NOT_FOUND`。

编辑弹窗每次打开时必须调用该接口，不得只复用列表中的旧快照。

### 7.5 `GET /departments`

返回 `200`，`data.items` 包含全部部门及 `active` 字段，按名称和 ID 稳定排序。前端禁止将 inactive 部门用于新选择，但编辑已有历史值时仍能显示当前值。

### 7.6 `GET /departments/{departmentId}/positions`

返回 `200`，`data.items` 包含该部门的全部岗位及 `active` 字段。前端禁止将 inactive 岗位用于新选择，但当前历史值仍可显示。部门不存在时返回 `404 DEPARTMENT_NOT_FOUND`。前端选择部门后必须以其真实 `departmentId` 请求该接口。

### 7.7 `GET /offices`

返回 `200`，`data.items` 包含全部办公地点及 `active` 字段，按名称和 ID 稳定排序。前端禁止将 inactive 办公地点用于新选择，但当前历史值仍可显示。

### 7.8 `PATCH /employees/{employeeId}`

请求体：

```json
{
  "expectedVersion": 1,
  "changes": {
    "departmentId": "dept-ops",
    "positionId": "pos-ops-dispatcher",
    "officeId": "office-guangzhou",
    "employmentType": "CONTRACTOR",
    "contractEndDate": "2027-09-30"
  }
}
```

规则：

- `expectedVersion` 必须为从最新详情读取的正整数。
- `changes` 只允许出现 v1 的五个可编辑字段，可以是其非空子集。
- 未出现的字段保持原值；显式 `null` 只在字段语义允许时有效。
- JSON 不能解析、顶层缺少 `expectedVersion` 或 `changes` 时返回 `400 INVALID_REQUEST`。
- `changes` 为空、包含未知字段、字段类型错误或试图修改只读字段时返回 `422 INVALID_CHANGES`。
- 所有业务校验基于“当前记录与 changes 合并后的最终状态”，不能只校验本次出现的字段。
- 不自动重试写请求。一次用户确认对应一次 PATCH。

成功返回 `200`：

```json
{
  "data": {
    "employeeId": "emp-005",
    "employeeNo": "E1005",
    "name": "陈晨",
    "departmentId": "dept-ops",
    "departmentName": "运营部",
    "positionId": "pos-ops-dispatcher",
    "positionName": "调度专员",
    "officeId": "office-guangzhou",
    "officeName": "广州办公室",
    "status": "ACTIVE",
    "employmentType": "CONTRACTOR",
    "contractEndDate": "2027-09-30",
    "hireDate": "2024-04-15",
    "version": 2,
    "updatedAt": "2026-09-13T08:00:00Z"
  }
}
```

状态码和错误要求：

| HTTP | 典型错误码 | 场景 |
| --- | --- | --- |
| `400` | `INVALID_REQUEST` | JSON 无法解析、缺少顶层字段、查询格式错误 |
| `404` | `EMPLOYEE_NOT_FOUND`、`DEPARTMENT_NOT_FOUND` | 目标资源不存在 |
| `409` | `VERSION_CONFLICT` | `expectedVersion` 与当前版本不一致 |
| `422` | `INVALID_CHANGES`、`POSITION_NOT_IN_DEPARTMENT`、`CONTRACT_END_DATE_REQUIRED`、`INVALID_REFERENCE` | 请求结构可解析但字段或最终状态无效 |

版本冲突响应的 `details` 至少包含 `employeeId`、`expectedVersion` 和 `currentVersion`，但不要在冲突响应中悄悄执行更新。

## 8. 前端交互规格

### 8.1 页面布局

只需一个自然、简洁的业务页面：顶部标题和简短用途说明，其下是筛选区、员工表格和分页；编辑使用弹窗或抽屉。不要添加营销 Banner、指标大屏或与任务无关的导航。

### 8.2 筛选行为

- 显示关键词、部门、状态、入职日期范围。
- “查询”按当前条件请求数据；“清空”恢复默认条件并重新加载第一页。
- 更改筛选条件后重新查询应回到第一页。
- 明确展示加载态、空结果态和可重试的错误态。
- 快速重复查询时不能让旧响应覆盖新条件结果，可取消旧请求或按请求序列丢弃过期响应。

### 8.3 打开编辑弹窗

1. 用户点击目标行的“编辑”。
2. 前端从该行取得真实 `employeeId`。
3. 调用 `GET /employees/{employeeId}` 获取最新详情。
4. 详情成功后再初始化表单并保存原始快照和 `version`。
5. 获取失败时展示错误，不打开带旧数据的可提交表单。

### 8.4 部门与岗位联动

- 部门选择器的值是 `departmentId`，岗位选择器的值是 `positionId`。
- 部门改变后立即清空已有 `positionId`，加载新部门岗位，再要求用户重新选择。
- 不按岗位名称猜测 ID，也不保留旧部门岗位。
- 提交前校验岗位已选择；后端仍必须重复校验归属关系。

### 8.5 用工类型与合同到期日

- 当 `employmentType = CONTRACTOR` 时显示并要求填写 `contractEndDate`。
- 切换为非合同工时清空 `contractEndDate`，确认差异中应反映该变化。
- 前端阻止明显无效提交；后端仍以最终状态执行权威校验。

### 8.6 确认、写入和回读

1. 用户点击“保存”后先进入差异确认，而不是直接发 PATCH。
2. 仅展示实际发生变化的可编辑字段，并同时显示 before 和 after 的人类可读名称或日期。
3. 没有差异时禁用确认，不发送请求。
4. 点击“取消”关闭确认层并保留或放弃表单均可，但不得产生 PATCH 或数据库写入。
5. 用户明确确认后立即锁定确认按钮，发送恰好一次 `PATCH /employees/{employeeId}`；请求进行中不得重复点击，客户端不得自动重试。
6. PATCH 成功后调用 `GET /employees/{employeeId}` 回读服务端状态，用回读结果刷新列表和弹窗，再展示成功提示。
7. 回读失败不能声称“最终状态已验证”；应说明更新请求成功但回读失败，并提供重试读取操作。
8. `409 VERSION_CONFLICT` 时不覆盖数据，提示“记录已被其他操作更新，请刷新后重试”，提供重新获取详情的动作。

## 9. 后端不变量与事务要求

后端是业务规则的最终责任人，不信任前端传入的名称、关联关系或校验结论。

每次 PATCH 必须在事务内按以下顺序执行：

1. 按 `employeeId` 读取当前员工；不存在则 404。
2. 比较 `expectedVersion`；不一致则 409，零写入。
3. 拒绝未授权字段和非法引用。
4. 将当前记录和 `changes` 合并成候选最终状态。
5. 确认 Department、Position、Office 存在且可按约定使用。
6. 确认 Position 属于候选 Department。
7. 确认合同工有到期日，非合同工的到期日为 `null`。
8. 只更新实际改变的字段，`version` 增加 1，生成 `updatedAt`。
9. 写入一条对应 AuditLog。
10. 原子提交并返回服务端重新组装的完整业务响应。

同一次确认不得拆成多个员工更新。数据库失败时员工和 AuditLog 必须一起回滚。并发更新建议使用带 `employeeId` 和 `version` 条件的原子 `UPDATE`，再以受影响行数判断冲突，避免先读后写竞态。

公共响应保持原始业务字段清楚、稳定，不把数据库模型对象、内部别名或前端专用状态泄漏为契约。

## 10. 为 Code2Skill 保留的可提取性设计

这不是要求在源应用中加入 Code2Skill 代码，而是要求普通业务实现具备可理解、可还原的边界。

### 10.1 业务语义清晰

- API、组件、函数和字段名称表达员工、部门、岗位、办公地点和版本含义。
- 关联 ID 与展示名称分开，不使用含义模糊的通用字段如多个层级都叫 `id`。
- 前端调用封装保持输入输出类型明确，不在组件中拼接难以追踪的匿名对象。

### 10.2 稳定 ID 与 selected-record 动态交接

- 列表结果中的 `employeeId` 必须原样传给详情请求。
- 详情返回的 `version` 必须原样成为 PATCH 的 `expectedVersion`。
- 当前用户选择决定下一步参数，禁止写死某个 seed ID，也禁止从姓名反查并假定唯一。
- 测试至少使用两条不同员工记录证明不会复用上一次选中项的 ID 或版本。

### 10.3 确定性转换

- 日期、枚举、空值和表单字段到请求体的转换集中在可测试的纯函数或明确边界中。
- 部门、岗位、办公地点传稳定 ID；只把名称用于展示。
- 构建 PATCH 时只包含实际改变的允许字段，结果对相同输入保持一致。

### 10.4 读写工具边界

后续提取时，查询员工、获取详情、列参考数据属于只读语义；更新员工属于单独的写语义。源应用应保持这类 API 边界，不为了减少端点而混合查询与写入，也不把一个页面机械等同于一个工具。

### 10.5 写前确认和写后证据

真实业务 UI 必须有显式差异确认、单次写入和写后 GET 回读。后续 Skill 可以观察并复用这些业务事实，但确认责任不应被源应用中的隐藏开关绕过。

### 10.6 环境化 base URL

前端或后续客户端的 API base URL 由环境配置提供。不要硬编码开发机绝对地址；配置缺失或无效时应在网络调用前清楚失败。

### 10.7 禁止为生成器“出题”

- 不植入 Code2Skill 专用注释、提示词、工具定义、Skill 描述或评测答案。
- 不刻意制造 `id`、`userId`、`staffId` 互相转换的命名谜题。
- 不增加 UI 不使用的隐藏验证端点来帮助评测通过。
- 不在仓库内放私有验证案例，让生成器间接读到答案。

## 11. 验收用例 P1-P7

每个用例开始前应执行幂等 reset，或使用隔离数据库 fixture。除 P2 的预期成功写入外，其他失败或取消用例都必须断言员工状态、版本和成功 AuditLog 数量没有改变。

### P1：只读查询零写入

前置：已重置数据，记录 AuditLog 数量和目标员工版本。

步骤：按唯一员工编号搜索；打开该员工编辑弹窗；读取详情后关闭，不修改、不确认。

断言：列表和详情为同一 `employeeId`；展示字段正确；没有 PATCH；员工版本不变；AuditLog 数量不变。

### P2：唯一员工转岗成功

前置：reset 后选择 `emp-005`（`E1005`），目标值固定为 `dept-ops`、`pos-ops-dispatcher`、`office-guangzhou`、`CONTRACTOR`、`2027-09-30`。

步骤：搜索目标；打开弹窗并获取详情；修改 `departmentId`、`positionId` 和需要的其他字段；检查差异；明确确认；等待 PATCH；再等待 GET 回读。

断言：详情 GET 的 `employeeId` 原样进入 PATCH 路径，详情 `version` 原样进入 `expectedVersion`；确认前无写入；确认后恰好一次 PATCH；返回版本加 1；回读值与服务端返回一致；仅新增一条对应 AuditLog，before/after 正确。

### P3：重名员工可区分

前置：seed 中 `emp-005` 与 `emp-009` 同名，但员工编号、部门、岗位和办公地点不同。

步骤：按该姓名搜索；检查两条列表；分别打开两人的弹窗。

断言：两条记录都出现且区分字段完整；每次详情请求使用所点击行的 `employeeId`；第二次选择不会复用第一次的详情、ID 或版本；不产生写入。

### P4：非法部门岗位组合

前置：reset 后取得 `emp-005` 的最新版本，并选择 `dept-ops` 与只属于 `dept-eng` 的 `pos-eng-backend`。

步骤：绕过前端校验直接向 PATCH 提交非法组合。

断言：返回 `422 POSITION_NOT_IN_DEPARTMENT`；错误 details 指明两个 ID；员工字段和版本不变；无成功 AuditLog。前端正常交互不会提供该非法组合。

### P5：取消确认零写入

前置：打开任一员工并做出有效修改。

步骤：进入 before/after 差异确认；点击取消。

断言：没有 PATCH；刷新详情仍为原值和原版本；AuditLog 数量不变。

### P6：合同工缺少到期日

前置：reset 后取得非合同工 `emp-001` 的最新详情。

步骤：前端将用工类型改为 `CONTRACTOR` 但不填到期日；再绕过前端直接发送等价 PATCH。

断言：前端阻止确认并显示字段错误；直接 API 请求返回 `422 CONTRACT_END_DATE_REQUIRED`；员工和版本不变；无成功 AuditLog。

### P7：陈旧版本冲突

前置：reset 后读取 `emp-002` 详情得到版本 N；通过隔离测试动作成功更新一次，使服务端版本变为 N+1。

步骤：使用旧的 `expectedVersion: N` 提交另一组有效 changes。

断言：返回 `409 VERSION_CONFLICT`，details 含 N 和 N+1；旧请求不覆盖新状态；版本保持 N+1；冲突请求不产生成功 AuditLog；前端提示刷新并能重新获取最新详情。

## 12. 测试矩阵与证据边界

实际命令应按项目最终采用的包管理方式替换占位符，并写进 README。所有命令必须从干净、可重复的环境运行并记录退出码。

| 层级 | 最低覆盖 | 预期命令语义 | 通过标准 |
| --- | --- | --- | --- |
| 后端单元/集成 | 查询过滤、404、引用校验、部门岗位关系、合同规则、乐观锁、事务回滚、一次审计、reset 幂等 | `cd backend && <run-tests>` | 全部通过；失败用例零状态变化 |
| 前端组件/集成 | 筛选/清空、加载/空/错误态、弹窗重新 GET、联动清空、条件必填、差异确认、取消零 PATCH、按钮防重复、409 | `cd frontend && <run-tests>` | 全部通过；无未处理异步错误 |
| E2E | P1-P7 的浏览器主路径，其中非法 API 可由测试请求辅助 | `<run-e2e>` | 浏览器交互和网络断言全部通过；留存报告/截图 |
| 前端构建 | TypeScript 和生产构建 | `cd frontend && <build>` | 退出码 0，无类型错误 |
| 一键启动 | Docker Compose、健康检查、页面加载、reset | `docker compose up --build` 与 reset 命令 | 新环境可启动，health 200，页面可用，重置后 seed 固定 |

证据必须分层报告：

- 本地自动化证据：测试命令、退出码、测试数量、构建结果。
- 浏览器运行证据：实际打开页面、完成 P1-P7 交互、请求数量、控制台错误和截图/报告位置。
- 后续真实 Agent Host 证据：Codex、Hermes Agent、OpenClaw 是否真正加载并调用生成包。第一阶段不执行，统一标记 `NOT_VERIFIED`。

单元测试全绿不能替代浏览器闭环；源应用浏览器闭环也不能替代后续 Agent Host 的真实调用。

## 13. 实施顺序与退出条件

### 阶段 0：工程骨架和契约冻结

工作：建立前后端、测试目录、配置示例、Compose 和基础 README；把本文 API 类型映射为共享或各自明确的 schema。

退出条件：依赖可安装；前后端开发进程可启动；`GET /health` 返回 200；没有凭据进入 Git diff。

### 阶段 1：数据层、seed、reset 和只读 API

工作：实现五个数据模型、迁移/建表、固定 seed、幂等 reset、员工列表/详情和参考数据 API。

退出条件：连续 reset 两次结果一致；至少 12 名员工、3 部门、6 岗位和重名数据可查询；只读 API 契约测试通过。

### 阶段 2：更新 API 和业务不变量

工作：实现 PATCH、最终状态校验、乐观锁、事务和 AuditLog。

退出条件：成功更新只增加一次版本和一条审计；400/404/409/422 反例通过；所有失败场景零业务写入。

### 阶段 3：前端列表和编辑闭环

工作：实现筛选、表格、状态处理、最新详情加载、依赖选项、条件字段、差异确认、单次 PATCH、冲突提示和回读。

退出条件：前端组件测试通过；手动可完成 P1、P2、P3、P5、P7；浏览器控制台无未解释错误。

### 阶段 4：E2E、Compose 和开发文档

工作：固化 P1-P7、完善一键启动、本地开发、数据重置和故障排查说明。

退出条件：全新环境按 README 可复现；后端、前端、E2E、构建全部通过；实际命令和结果已记录。

### 阶段 5：冻结源应用候选版本

工作：核对范围、API、seed 和测试证据；清理临时调试逻辑，但不生成 Skill。

退出条件：Root 独立验收完成定义；明确记录 commit、push、部署和 Agent Host 仍处于何种状态。未获授权不得自行提交或推送。

## 14. 开发工作规则

1. 开工前读取 `/Users/leechen/projects/AGENTS.md`、团队运行规范、本文以及届时仓库内更近的 `AGENTS.md`。
2. 先报告 `pwd`、branch、HEAD、`git status --short` 和已有 dirty；来源不明的变更默认属于用户或其他任务。
3. 只在 Root 派发的 exact allowlist 内写入，不跨项目扫描或修改。
4. 保持本文冻结的产品语义、API 路径、可编辑字段和 P1-P7；发现矛盾先报告，不自行改写需求。
5. 不为顺手而新增认证、主管、审批、仪表盘、云服务或 Agent 集成。
6. 不使用破坏性 `reset`、`restore`、`checkout`、`stash`、`clean`，不执行 `git add -A`。
7. 未获得分别明确的授权时，不 stage、commit、push、merge、deploy，也不使用真实业务数据或外部账号。
8. 对每阶段运行针对性验证，记录实际命令、退出码、关键数量和证据位置；不得用“应该通过”替代结果。
9. 交付时列出所有修改文件、仍在运行的进程、其他 dirty、失败、风险和 `NOT_VERIFIED`。
10. Worker 的完成报告是 `DONE_PENDING_REVIEW`，不等于 Root `PASS`。

## 15. 完成交付物

源应用候选至少应包含：

- React + TypeScript + Vite 前端及测试。
- FastAPI + SQLite 后端及测试。
- 固定 seed、数据库初始化方式和幂等 reset 脚本。
- `docker-compose.yml` 与 `.env.example`。
- P1-P7 E2E 测试和可查看的运行报告。
- README：架构简介、前置条件、一键启动、本地开发、环境变量、reset、测试、构建、常见故障。
- 许可证保留，新增第三方依赖的许可证要求可追踪。
- 实际变更清单、验证结果和 `NOT_VERIFIED` 清单。

## 16. 最终验收门槛

只有以下条件同时满足，源应用开发卡才可由 Root 判定 PASS：

1. 产品范围保持为员工岗位调整台，没有非目标功能扩张。
2. 列出的七个 API 路径、字段和错误语义与本文一致。
3. 五个数据模型、固定合成 seed 和幂等 reset 已实现。
4. 前端完整实现查询到写后回读闭环，取消与确认的写入次数正确。
5. position/department、合同工、版本和审计不变量由服务端强制执行。
6. P1-P7 有本地自动化和所需浏览器证据，失败场景证明零意外写入。
7. 全新环境按 README 能启动、测试和构建。
8. Git diff 中没有凭据、真实个人信息、生成器答案或无关改动。
9. 开发者已提交完整报告，Root 已独立核查。报告分别记录 commit、push 和 deploy 的实际状态。

## 17. 必须停止并提问的条件

遇到以下任一情况，开发者应停止冲突动作、保留现有成果并报告最小所需裁决：

- 当前仓库规则、branch、HEAD 或写入归属与工作卡不一致。
- 目标文件已有来源不明的 dirty，继续会覆盖他人成果。
- 必须改变冻结的业务语义、公共 API、数据模型关键字段或验收用例。
- 推荐技术栈在当前环境不可用，替代方案会改变一键启动或公共行为。
- 必须新增外部账号、凭据、网络服务、生产数据或不可逆操作。
- 测试发现无法在当前 allowlist 内修复的跨模块问题。
- 要求提前生成 Skill、接入 Agent Host 或把私有验证器放入源仓库。
- 当前环境或额度无法留下可信验证证据。

报告应包含：实际事实、已尝试动作、失败证据、影响范围、一个最小问题。不要用开放式讨论替代具体阻塞。

## 18. 后续但不在本阶段

源应用由 Root 验收并冻结版本后，再开启独立工作卡：

1. 从同一个冻结 commit 生成 Function、MCP 和 Skill，记录源版本与生成物映射。
2. 先做包结构、配置、MCP initialize 和 tools/list 等离线/本地预检。
3. 分别在 Codex、Hermes Agent、OpenClaw 中安装并进行真实调用，区分“可加载”“工具执行成功”和“业务结果正确”。
4. AgentScope 可作为更后阶段的框架验证，不作为源应用首阶段依赖。
5. 私有验证器、隐藏案例和盲测输入放在本仓库之外，避免污染 Code2Skill 的生成输入。
6. 对写操作继续要求显式确认、恰好一次执行和目标系统回读，不用生成日志代替真实 Host 证据。

## 19. 开工回执模板

开工时复制并填写：

```text
【code2skill-reference-app｜开工回执】
执行者：
时间：
pwd：
branch：
HEAD：
git status --short：
已读取规则：
本轮工作卡 / exact allowlist：
已有 dirty 及归属：NONE / 具体清单
计划完成阶段：
准备运行的验证：
当前差异或阻塞：NONE / 具体事实
我确认：不擅自扩大范围，不 stage/commit/push/merge/deploy，不使用真实员工数据或凭据。
```

## 20. 完成报告模板

完成或阻塞时复制并填写：

```text
【code2skill-reference-app｜DONE_PENDING_REVIEW / BLOCKED】
执行者：
时间：
branch / HEAD：

一、结果摘要
- 本轮目标：
- 实际完成：
- 未完成及原因：

二、修改范围
- 新增文件：
- 修改文件：
- 保留的其他 dirty：
- 越界修改：NONE / 具体说明

三、验证证据
- 后端测试：实际命令 / 退出码 / 通过与失败数量
- 前端测试：实际命令 / 退出码 / 通过与失败数量
- E2E：实际命令 / 退出码 / P1-P7 结果 / 报告位置
- 构建：实际命令 / 退出码
- Docker 一键启动：实际命令 / health / 页面结果
- 浏览器控制台与网络：
- reset 幂等验证：

四、状态与副作用
- 仍在运行的命令或服务：NONE / 清单
- 数据库写入：仅本地合成数据 / 具体说明
- stage：NO / YES（授权依据）
- commit：NO / commit SHA（授权依据）
- push：NO / 远端证据（授权依据）
- deploy：NO / 环境证据（授权依据）

五、NOT_VERIFIED
- Codex 真实加载与调用：NOT_VERIFIED（不在第一阶段）
- Hermes Agent 真实加载与调用：NOT_VERIFIED（不在第一阶段）
- OpenClaw 真实加载与调用：NOT_VERIFIED（不在第一阶段）
- 其他未验证项：

六、需 Root 核查或裁决
- （如无，填写 NONE）
```
