import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { BASE_URL_ENV, DRY_RUN_ENV } from "../function-core/index.mjs";

const entry = fileURLToPath(new URL("../mcp-tool/index.mjs", import.meta.url));
const base = "https://employee-api.invalid";
const conflict = '{"error":{"code":"VERSION_CONFLICT","message":"newer version","details":{"currentVersion":12}}}';
const lengthyPlainText = "non-JSON gateway response\n".repeat(2000);

function mockFetchSource() {
  return `
    globalThis.fetch = async (url, options) => {
      if (url === ${JSON.stringify(`${base}/employees/conflict`)} && options.method === "PATCH") {
        const body = JSON.parse(options.body);
        if (body.expectedVersion !== "11" || body.changes !== null) {
          return new Response("open input schema rewrote the body", { status: 400 });
        }
        return new Response(${JSON.stringify(conflict)}, { status: 409 });
      }
      if (url.startsWith(${JSON.stringify(`${base}/employees?`)})) {
        return new Response(${JSON.stringify(lengthyPlainText)}, { status: 503 });
      }
      const cause = Object.assign(new Error("mock offline cause"), { code: "E_MOCK_CAUSE" });
      throw new TypeError("mock offline", { cause });
    };
  `;
}

async function withMcp(t, { dryRun, mock }, run) {
  const preload = mock ? ["--import", `data:text/javascript;base64,${Buffer.from(mockFetchSource()).toString("base64")}`] : [];
  const client = new Client({ name: "employee-maintenance-test", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [...preload, entry],
    env: { [BASE_URL_ENV]: base, [DRY_RUN_ENV]: dryRun ? "1" : "0" },
    stderr: "pipe",
  });
  t.after(() => client.close());
  await client.connect(transport);
  return run(client);
}

test("MCP stdio initializes, discovers open tools, and calls a write in dry-run", async (t) => {
  await withMcp(t, { dryRun: true }, async (client) => {
    assert.equal(client.getServerVersion().name, "employee-maintenance");
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(({ name }) => name), [
      "list_employees", "get_employee_detail", "list_departments", "list_department_positions",
      "list_offices", "create_employee", "update_employee",
    ]);
    for (const tool of tools) {
      assert.ok(tool.title && tool.description);
      assert.notEqual(tool.inputSchema.additionalProperties, false);
      assert.equal(tool.outputSchema, undefined);
    }
    const result = await client.callTool({
      name: "create_employee",
      arguments: { name: "  River Mock ", employmentType: "CONTRACTOR", contractEndDate: null, extra: true },
    });
    assert.equal(result.isError, false);
    assert.equal(result.structuredContent.dryRun, true);
    assert.deepEqual(JSON.parse(result.structuredContent.request.bodyText), {
      name: "River Mock",
      employmentType: "CONTRACTOR",
    });
  });
});

test("MCP preserves service status, exact JSON, long text, and transport errors", async (t) => {
  await withMcp(t, { mock: true }, async (client) => {
    const patchResult = await client.callTool({
      name: "update_employee",
      arguments: { selectedEmployee: { employeeId: "conflict", version: "11", extra: true }, changes: null },
    });
    assert.equal(patchResult.isError, false);
    assert.deepEqual(patchResult.structuredContent, { httpStatus: 409, bodyText: conflict });
    assert.deepEqual(JSON.parse(patchResult.content[0].text), patchResult.structuredContent);

    const listResult = await client.callTool({ name: "list_employees", arguments: {} });
    assert.equal(listResult.isError, false);
    assert.deepEqual(listResult.structuredContent, { httpStatus: 503, bodyText: lengthyPlainText });

    const offline = await client.callTool({ name: "get_employee_detail", arguments: { employeeId: "offline" } });
    assert.equal(offline.isError, true);
    assert.deepEqual(offline.structuredContent, {
      name: "TypeError",
      message: "mock offline",
      cause: { name: "Error", message: "mock offline cause", code: "E_MOCK_CAUSE" },
    });
  });
});
