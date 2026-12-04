import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import * as employees from "../function-core/index.mjs";
import { toAgentError, toAgentResult } from "../portable-agent-result.mjs";

const tools = [
  ["list_employees", "查询员工列表", "按姓名或工号、部门、状态和入职日期分页查询。响应 data 含 items、page、pageSize、total。"],
  ["get_employee_detail", "读取员工详情", "按内部员工 ID 获取当前详情和版本，也用于写入后回读。"],
  ["list_departments", "查询部门目录", "返回部门 ID、名称和 active 标记，可用于筛选或选择。"],
  ["list_department_positions", "查询部门岗位", "按部门 ID 返回该部门的岗位及 active 标记，选择时应核对部门归属。"],
  ["list_offices", "查询办公地点", "返回办公地点 ID、名称、城市和 active 标记。"],
  ["create_employee", "新建员工", "提交已确认的新员工信息。成功响应 data 含服务端分配的 employeeId。", "create"],
  ["update_employee", "更新员工任职信息", "用最新详情 data 和已确认的变化更新任职或合同字段，详情版本随请求提交。", "update"],
];

const server = new McpServer({ name: "employee-maintenance", version: "1.0.0" });
for (const [name, title, summary, writeKind] of tools) {
  server.registerTool(name, {
    title,
    description: `${summary} 真实响应提供 httpStatus 和原始 bodyText。`,
    inputSchema: employees.inputSchemas[name],
    annotations: {
      readOnlyHint: !writeKind,
      destructiveHint: writeKind === "update",
      idempotentHint: !writeKind,
      openWorldHint: true,
    },
  }, async (args) => {
    try {
      return toAgentResult(await employees[name](args));
    } catch (error) {
      return toAgentError(error);
    }
  });
}

await server.connect(new StdioServerTransport());
