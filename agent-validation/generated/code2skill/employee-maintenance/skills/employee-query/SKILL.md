---
name: employee-query
description: 查询员工列表、按姓名或工号找员工，或查看指定员工详情。支持部门、在职状态、入职日期区间和分页筛选。
---

# 查询员工

- 查看列表、统计命中数或按条件查人时用 `list_employees`。用 `keyword` 匹配姓名或工号。可同时传 `departmentId`、`status`、`hireDateFrom` 和 `hireDateTo`。日期用 `YYYY-MM-DD`，包含区间首尾。状态值 `ACTIVE`、`ON_LEAVE`、`INACTIVE` 分别对应在职、请假、离职。
- 用户按部门名称筛选且缺少可靠的 ID 时，先用 `list_departments`，从 `data.items` 匹配 `name` 并使用 `departmentId`。同名或不明确时列出候选供用户选择。停用的历史部门也可以用于列表筛选。查询已知 ID 或没有部门条件时可以直接查询。
- 从 `data.items` 读取员工。用 `data.total` 报告整个筛选条件的命中数，并说明当前页和页大小。默认第 1 页，每页 20 条。换页保留当前条件，改条件时回到第 1 页。用户要求完整名单时按相同条件继续取页，直到取完或遇到读取错误。按需求展示工号、姓名、部门、岗位、办公地点、状态、用工类型、入职日期等。空列表时报告当前筛选结果。
- 查看具体员工详情时，用 `get_employee_detail` 并传上游返回的 `employeeId`。已知内部 ID 可直接查。只有姓名或工号时先查询列表，结合工号、部门等信息定位。目标仍有歧义时请用户选择。工号 `employeeNo` 用于识别和展示，详情路径使用 `employeeId`。

Tool 返回 `httpStatus` 和原始 `bodyText`。从成功 JSON 的 `data` 读取结果，读取失败时按服务端的 `error.message`、`error.code` 和适用的 `error.details` 解释。空正文、缺少预期数据、无法解析的正文、传输错误或 dry-run 均无法确认查询结果。用户需要重试时，使用相同条件重试相应的只读调用。
