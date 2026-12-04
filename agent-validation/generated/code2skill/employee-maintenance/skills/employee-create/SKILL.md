---
name: employee-create
description: 新建或录入员工。查询部门、部门岗位和办公地点，准备新建信息并在确认后提交，随后按服务端分配的员工 ID 回读。
---

# 新建员工

1. 利用用户已有信息准备姓名 `name`、入职日期 `hireDate`、部门、岗位、办公地点和用工类型。用工类型默认全职 `FULL_TIME`，兼职为 `PART_TIME`，合同工为 `CONTRACTOR`。合同工还需要合同到期日 `contractEndDate`。两个日期用 `YYYY-MM-DD`。其他用工类型的创建请求省略合同到期日。若用户要求了互相不兼容的用工类型和合同日期，先澄清意图。
2. 用 `list_departments` 和 `list_offices` 获取可选部门和地点，两者可并行。按名称解析 `departmentId`、`officeId`，保留选中的记录。选定部门后，用其 `departmentId` 调用 `list_department_positions`，从 `data.items` 选择该部门下的 `positionId`。新选项需有 `active: true`。部门重选时重新查询新部门岗位，岗位也重新选择。可以复用当前会话中符合这些条件的目录结果。有同名、缺项、停用或目录读取失败时，按可用结果请用户选择或重试对应目录。用地点城市等信息帮助区分，避免猜 ID 或套用其他部门的岗位。
3. 只补问缺少的必需值和有歧义的选择。写入前展示姓名、入职日期、部门、岗位、地点、用工类型及适用的合同到期日，用名称标明选项。等待用户确认这组值，并遵循 Host 的额外确认要求。值变化后重新确认。用户取消或只要预览时停在这里。
4. 确认后调用一次 `create_employee`，传入 `name`、`hireDate`、`departmentId`、`positionId`、`officeId`、`employmentType` 和适用的 `contractEndDate`。工具会清理姓名首尾空白，并按用工类型组装请求。工号和内部员工 ID 由服务端分配。
5. 创建成功响应应为 HTTP 201 且正文 `data` 给出 `employeeId`。用该 ID 调用 `get_employee_detail`。核对回读的 `data.employeeId` 一致，再按回读结果告诉用户员工姓名、工号和需要确认的任职信息。若创建已获成功响应但回读失败、数据缺失或 ID 不符，告知已提交且最终状态待确认，只重试已知 ID 的详情读取。

Tool 返回 `httpStatus` 和原始 `bodyText`。明确被服务端拒绝时按 `error.code`、`error.message`、`error.details` 解释，例如部门与岗位不匹配时重新取得该部门的岗位，合同日期缺失时补问。改变提交内容后需要新的确认。HTTP 或正文不足以判断写入结果、或连接中途失败时，说明当前无法确认，优先用可用的员工 ID 或只读查询核对。候选员工的姓名相同不足以证明此次创建成功。结果不明或回读失败时先停止重复提交，避免新增重复记录。dry-run 只展示拟发请求。
