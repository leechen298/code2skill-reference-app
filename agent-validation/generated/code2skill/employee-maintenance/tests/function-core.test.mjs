import assert from "node:assert/strict";
import { beforeEach, afterEach, test } from "node:test";
import {
  BASE_URL_ENV,
  DRY_RUN_ENV,
  create_employee,
  get_employee_detail,
  list_department_positions,
  list_departments,
  list_employees,
  list_offices,
  update_employee,
} from "../function-core/index.mjs";

const base = "https://employee-api.invalid/mock";
const savedEnv = Object.fromEntries([BASE_URL_ENV, DRY_RUN_ENV].map((key) => [key, process.env[key]]));

beforeEach(() => {
  process.env[BASE_URL_ENV] = `${base}///  `;
  delete process.env[DRY_RUN_ENV];
});

afterEach(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function mockApi(t, respond) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, "https://employee-api.invalid");
    assert.equal(options.headers.Accept, "application/json");
    if (options.body !== undefined) {
      assert.equal(options.headers["Content-Type"], "application/json");
    }
    const request = {
      method: options.method,
      path: parsed.pathname,
      query: Object.fromEntries(parsed.searchParams),
      body: options.body === undefined ? undefined : JSON.parse(options.body),
    };
    requests.push(request);
    return respond(request);
  });
  return requests;
}

function data(value, status = 200) {
  return new Response(JSON.stringify({ data: value }), { status });
}

function readData(response) {
  return JSON.parse(response.bodyText).data;
}

test("lists employees with combined filters, page defaults, and no unbound inputs", async (t) => {
  const requests = mockApi(t, () => data({ items: [], total: 0, page: 2, pageSize: 20 }));
  const result = await list_employees({
    keyword: "  Kai + A&  ",
    departmentId: "studio/blue",
    status: "ACTIVE",
    hireDateFrom: "2025-01-01",
    hireDateTo: "2026-01-01",
    page: "2",
    ignored: "kept out of the query",
  });
  assert.deepEqual(requests[0], {
    method: "GET",
    path: "/mock/employees",
    query: {
      keyword: "Kai + A&",
      departmentId: "studio/blue",
      status: "ACTIVE",
      hireDateFrom: "2025-01-01",
      hireDateTo: "2026-01-01",
      page: "2",
      pageSize: "20",
    },
    body: undefined,
  });
  assert.deepEqual(readData(result), { items: [], total: 0, page: 2, pageSize: 20 });

  await list_employees({ keyword: null, status: "", hireDateTo: "", departmentId: "" });
  assert.deepEqual(requests[1].query, { page: "1", pageSize: "20" });
});

test("resolves creation IDs from separate directories and reads back the server-assigned ID", async (t) => {
  const newEmployee = { employeeId: "row /7", employeeNo: "MOCK-7", name: "Rae Moon" };
  const department = { departmentId: "studio/blue", name: "Studio", active: true };
  const position = { positionId: "draw", departmentId: department.departmentId, name: "Artist", active: true };
  const office = { officeId: "port", name: "Harbor", active: true };
  const requests = mockApi(t, ({ method, path }) => {
    if (method === "POST" && path === "/mock/employees") return data(newEmployee, 201);
    if (path === "/mock/departments") return data({ items: [department] });
    if (path === "/mock/departments/studio%2Fblue/positions") return data({ items: [position] });
    if (path === "/mock/offices") return data({ items: [office] });
    assert.equal(path, "/mock/employees/row%20%2F7");
    return data(newEmployee);
  });

  const departments = readData(await list_departments());
  const offices = readData(await list_offices());
  const chosenDepartment = departments.items.find((item) => item.name === "Studio");
  const positions = readData(await list_department_positions({ departmentId: chosenDepartment.departmentId }));
  const result = await create_employee({
    name: "  Rae Moon ",
    hireDate: "2026-04-03",
    departmentId: chosenDepartment.departmentId,
    positionId: positions.items.find((item) => item.name === "Artist").positionId,
    officeId: offices.items.find((item) => item.name === "Harbor").officeId,
    employmentType: "CONTRACTOR",
    contractEndDate: "2026-12-02",
    employeeNo: "ignore an unbound input",
  });
  assert.equal(result.httpStatus, 201);
  assert.deepEqual(requests[3], {
    method: "POST",
    path: "/mock/employees",
    query: {},
    body: {
      name: "Rae Moon",
      hireDate: "2026-04-03",
      departmentId: "studio/blue",
      positionId: "draw",
      officeId: "port",
      employmentType: "CONTRACTOR",
      contractEndDate: "2026-12-02",
    },
  });
  assert.deepEqual(readData(await get_employee_detail({ employeeId: readData(result).employeeId })), newEmployee);

  await create_employee({ name: "Jules Arbor", contractEndDate: "2026-12-02" });
  assert.deepEqual(requests.at(-1).body, { name: "Jules Arbor", employmentType: "FULL_TIME" });
  await create_employee({ name: "Lane Fern", employmentType: "CONTRACTOR", contractEndDate: null });
  assert.deepEqual(requests.at(-1).body, { name: "Lane Fern", employmentType: "CONTRACTOR" });
});

test("changes employees without carrying over the previous record or overwriting unchanged fields", async (t) => {
  const first = {
    employeeId: "row A",
    employeeNo: "MOCK-A",
    version: 7,
    departmentId: "maps",
    positionId: "cartographer",
    officeId: "north",
    employmentType: "CONTRACTOR",
    contractEndDate: "2026-12-02",
  };
  const second = {
    employeeId: "row/B",
    employeeNo: "MOCK-B",
    version: 63,
    departmentId: "survey",
    positionId: "tracker",
    officeId: "south",
    employmentType: "FULL_TIME",
    contractEndDate: null,
  };
  const position = { positionId: "auditor", departmentId: "archive", active: true };
  const records = new Map([
    ["/mock/employees/row%20A", first],
    ["/mock/employees/row%2FB", second],
  ]);
  const requests = mockApi(t, ({ method, path, body }) => {
    if (path === "/mock/employees") return data({ items: [first, second] });
    if (path === "/mock/departments/archive/positions") return data({ items: [position] });
    const current = records.get(path);
    assert.ok(current);
    if (method === "GET") return data(current);
    assert.equal(method, "PATCH");
    const updated = { ...current, ...body.changes, version: current.version + 1 };
    records.set(path, updated);
    return data(updated);
  });

  const { items } = readData(await list_employees({ keyword: "MOCK-" }));
  const firstResult = readData(await get_employee_detail({ employeeId: items[0].employeeId }));
  await update_employee({
    selectedEmployee: firstResult,
    changes: { officeId: firstResult.officeId, employmentType: "PART_TIME", name: "unbound" },
  });
  assert.equal(readData(await get_employee_detail({ employeeId: firstResult.employeeId })).version, 8);

  const secondResult = readData(await get_employee_detail({ employeeId: items[1].employeeId }));
  const { items: newPositions } = readData(await list_department_positions({ departmentId: "archive" }));
  await update_employee({
    selectedEmployee: secondResult,
    changes: { departmentId: newPositions[0].departmentId, positionId: newPositions[0].positionId },
  });
  assert.deepEqual(requests.filter(({ method }) => method === "PATCH"), [
    {
      method: "PATCH",
      path: "/mock/employees/row%20A",
      query: {},
      body: {
        expectedVersion: 7,
        changes: { employmentType: "PART_TIME", contractEndDate: null },
      },
    },
    {
      method: "PATCH",
      path: "/mock/employees/row%2FB",
      query: {},
      body: {
        expectedVersion: 63,
        changes: { departmentId: "archive", positionId: "auditor" },
      },
    },
  ]);
});

test("dry-run previews both write requests and absent configuration prevents fetch", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("called fetch"));
  process.env[DRY_RUN_ENV] = "1";
  const create = await create_employee({ name: "  Kai ", hireDate: "2025-03-08" });
  assert.equal(create.dryRun, true);
  assert.equal(create.request.method, "POST");
  assert.equal(create.request.url, `${base}/employees`);
  assert.deepEqual(JSON.parse(create.request.bodyText), {
    name: "Kai",
    hireDate: "2025-03-08",
    employmentType: "FULL_TIME",
  });
  const edit = await update_employee({
    selectedEmployee: { employeeId: "dry-run", version: 5, officeId: "ship" },
    changes: { officeId: "pier" },
  });
  assert.equal(edit.request.method, "PATCH");
  assert.deepEqual(JSON.parse(edit.request.bodyText), { expectedVersion: 5, changes: { officeId: "pier" } });

  delete process.env[DRY_RUN_ENV];
  delete process.env[BASE_URL_ENV];
  await assert.rejects(list_employees(), { code: "MISSING_API_BASE_URL" });
  process.env[BASE_URL_ENV] = "employee-api.invalid";
  await assert.rejects(list_employees(), { code: "INVALID_API_BASE_URL" });
  assert.equal(fetch.mock.callCount(), 0);
});
