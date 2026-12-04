import { z } from "zod";
import { readHttpResponse } from "../portable-agent-result.mjs";

export const BASE_URL_ENV = "CODE2SKILL_EMPLOYEE_MAINTENANCE_API_BASE_URL";
export const DRY_RUN_ENV = "CODE2SKILL_DRY_RUN";

const optional = (description) => z.unknown().optional().describe(description);
const openObject = (fields = {}) => z.object(fields).passthrough();
const selectedEmployeeFields = {
  employeeId: optional("详情返回的内部员工 ID，用于定位更新对象。"),
  version: optional("详情返回的原始版本，用于更新时的并发校验。"),
  departmentId: optional("更新前的部门 ID。"),
  positionId: optional("更新前的岗位 ID。"),
  officeId: optional("更新前的办公地点 ID。"),
  employmentType: optional("更新前的用工类型。"),
  contractEndDate: optional("更新前的合同到期日，可以为 null。"),
};
const updateFields = {
  departmentId: optional("目录给出的新部门 ID。"),
  positionId: optional("当前或新部门的岗位目录给出的新岗位 ID。"),
  officeId: optional("目录给出的新办公地点 ID。"),
  employmentType: optional("新的用工类型：FULL_TIME、PART_TIME、CONTRACTOR。"),
  contractEndDate: optional("新的合同到期日，格式 YYYY-MM-DD。null 表示清除。"),
};

export const inputSchemas = {
  list_employees: openObject({
    keyword: optional("按姓名或工号匹配，去除首尾空白。"),
    departmentId: optional("部门目录中的内部部门 ID。"),
    status: optional("员工状态：ACTIVE 在职、ON_LEAVE 请假、INACTIVE 离职。"),
    hireDateFrom: optional("入职日期起点，含当日，YYYY-MM-DD。"),
    hireDateTo: optional("入职日期终点，含当日，YYYY-MM-DD。"),
    page: optional("页码，从 1 开始，默认 1。"),
    pageSize: optional("每页条数，默认 20。"),
  }),
  get_employee_detail: openObject({
    employeeId: optional("员工查询或创建响应中的内部员工 ID。"),
  }),
  list_departments: openObject(),
  list_department_positions: openObject({
    departmentId: optional("要查询岗位的部门 ID，来自部门目录或员工详情。"),
  }),
  list_offices: openObject(),
  create_employee: openObject({
    name: optional("员工姓名，去除首尾空白。"),
    hireDate: optional("入职日期，YYYY-MM-DD。"),
    departmentId: optional("所选启用部门的 ID。"),
    positionId: optional("所选部门下启用岗位的 ID。"),
    officeId: optional("所选启用办公地点的 ID。"),
    employmentType: optional("用工类型，默认 FULL_TIME；也支持 PART_TIME、CONTRACTOR。"),
    contractEndDate: optional("合同到期日，YYYY-MM-DD，选择 CONTRACTOR 时填写。"),
  }),
  update_employee: openObject({
    selectedEmployee: openObject(selectedEmployeeFields)
      .optional()
      .describe("传入最新员工详情响应的完整 data，用于锁定员工、版本和原值。"),
    changes: z
      .union([openObject(updateFields), z.unknown()])
      .optional()
      .describe("用户确认的目标值，仅提供要改的任职或合同字段。"),
  }),
};

function baseUrl() {
  const value = process.env[BASE_URL_ENV]?.trim();
  if (!value) {
    const error = new Error(`Consumer Host must configure ${BASE_URL_ENV} before making API requests.`);
    error.code = "MISSING_API_BASE_URL";
    throw error;
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    // Report only the config key, since an invalid value could contain credentials.
  }
  if (!url || !/^https?:\/\//i.test(value) || url.href.includes("?") || url.href.includes("#") || url.username || url.password) {
    const error = new Error(`${BASE_URL_ENV} must be an absolute HTTP(S) base URL without credentials, a query, or a fragment.`);
    error.code = "INVALID_API_BASE_URL";
    throw error;
  }
  return url.href.replace(/\/+$/, "");
}

function idSegment(value, field) {
  const isStringId = typeof value === "string" && value.length > 0;
  const isNumericId = typeof value === "number" && Number.isFinite(value);
  if ((!isStringId && !isNumericId) || value === "." || value === "..") {
    throw new TypeError(`${field} must identify a single API path segment.`);
  }
  return encodeURIComponent(value);
}

async function request(method, path, body) {
  const url = `${baseUrl()}${path}`;
  const headers = { Accept: "application/json" };
  const bodyText = body === undefined ? undefined : JSON.stringify(body);
  if (bodyText !== undefined) headers["Content-Type"] = "application/json";
  if (process.env[DRY_RUN_ENV] === "1") {
    return { dryRun: true, request: { method, url, headers, bodyText } };
  }
  return readHttpResponse(await fetch(url, { method, headers, body: bodyText, redirect: "manual" }));
}

function trimText(value) {
  return typeof value === "string" ? value.trim() : value;
}

export async function list_employees(input = {}) {
  const query = new URLSearchParams();
  const filters = {
    keyword: trimText(input.keyword) ?? undefined,
    departmentId: input.departmentId,
    status: input.status,
    hireDateFrom: input.hireDateFrom,
    hireDateTo: input.hireDateTo,
  };
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  query.set("page", String(input.page === undefined ? 1 : input.page));
  query.set("pageSize", String(input.pageSize === undefined ? 20 : input.pageSize));
  return request("GET", `/employees?${query}`);
}

export async function get_employee_detail({ employeeId } = {}) {
  return request("GET", `/employees/${idSegment(employeeId, "employeeId")}`);
}

export async function list_departments() {
  return request("GET", "/departments");
}

export async function list_department_positions({ departmentId } = {}) {
  return request("GET", `/departments/${idSegment(departmentId, "departmentId")}/positions`);
}

export async function list_offices() {
  return request("GET", "/offices");
}

export async function create_employee(input = {}) {
  const {
    name, hireDate, departmentId, positionId, officeId, employmentType = "FULL_TIME", contractEndDate,
  } = input;
  const body = { name: trimText(name), hireDate, departmentId, positionId, officeId, employmentType };
  if (employmentType === "CONTRACTOR" && contractEndDate !== null) body.contractEndDate = contractEndDate;
  return request("POST", "/employees", body);
}

function changedFields(selectedEmployee, changes) {
  if (changes === null || typeof changes !== "object" || Array.isArray(changes)) return changes;
  const target = { ...changes };
  const changesEmploymentType = Object.hasOwn(target, "employmentType")
    && target.employmentType !== selectedEmployee.employmentType;
  if (changesEmploymentType && ["FULL_TIME", "PART_TIME"].includes(target.employmentType)) {
    target.contractEndDate = null;
  }
  return Object.fromEntries(
    Object.keys(updateFields)
      .filter((field) => Object.hasOwn(target, field) && target[field] !== selectedEmployee[field])
      .map((field) => [field, target[field]]),
  );
}

export async function update_employee({ selectedEmployee, changes } = {}) {
  const employeeId = idSegment(selectedEmployee?.employeeId, "selectedEmployee.employeeId");
  return request("PATCH", `/employees/${employeeId}`, {
    expectedVersion: selectedEmployee.version,
    changes: changedFields(selectedEmployee, changes),
  });
}
