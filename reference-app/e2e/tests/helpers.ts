import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { APIRequestContext, Locator, Page, Request, Response } from '@playwright/test';
import { expect } from '@playwright/test';
import { API_BASE_URL, ROOT, WEB_BASE_URL } from '../playwright.config';

function requiredRuntimeValue(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === '') {
    throw new Error(`${name} is required. Run E2E through \`npm test\`.`);
  }
  return value;
}

function isolatedDbPath(): string {
  const dbPath = path.resolve(requiredRuntimeValue('C2S_E2E_DB_PATH'));
  const allowedPrefix = `${path.resolve(tmpdir())}${path.sep}c2s-reference-e2e-`;
  if (!dbPath.startsWith(allowedPrefix)) {
    throw new Error(`Refusing to access a non-isolated E2E database: ${dbPath}`);
  }
  return dbPath;
}

function backendPython(): string {
  return path.join(ROOT, 'backend', '.venv', 'bin', 'python');
}

function databaseUrl(): string {
  return `sqlite:///${isolatedDbPath()}`;
}

export interface AuditLogRow {
  auditLogId: string | null;
  employeeId: string | null;
  expectedVersion: number | null;
  versionBefore: number | null;
  versionAfter: number | null;
  before: Record<string, unknown> | null;
  changes: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export function resetIsolatedData(): void {
  execFileSync(backendPython(), ['-m', 'app.db.reset'], {
    cwd: path.join(ROOT, 'backend'),
    stdio: 'pipe',
    env: {
      ...process.env,
      APP_ENV: 'test',
      DATABASE_URL: databaseUrl(),
    },
  });
}

function sqliteRows(sql: string, params: unknown[] = []): Record<string, unknown>[] {
  const source = [
    'import json, os, sqlite3',
    "db = os.environ['C2S_DB_PATH']",
    "sql = os.environ['C2S_SQL']",
    "params = json.loads(os.environ.get('C2S_SQL_PARAMS', '[]'))",
    'connection = sqlite3.connect(db)',
    'connection.row_factory = sqlite3.Row',
    'rows = [dict(row) for row in connection.execute(sql, params).fetchall()]',
    'connection.close()',
    'print(json.dumps(rows, ensure_ascii=False))',
  ].join('\n');
  const output = execFileSync(backendPython(), ['-c', source], {
    cwd: path.join(ROOT, 'backend'),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      C2S_DB_PATH: isolatedDbPath(),
      C2S_SQL: sql,
      C2S_SQL_PARAMS: JSON.stringify(params),
    },
  });
  return JSON.parse(output) as Record<string, unknown>[];
}

function singleNumber(sql: string, params: unknown[] = []): number {
  const rows = sqliteRows(sql, params);
  if (rows.length !== 1) {
    throw new Error(`Expected one SQLite row, received ${rows.length}.`);
  }
  const value = Object.values(rows[0])[0];
  if (typeof value !== 'number') {
    throw new Error(`Expected a numeric SQLite value, received ${String(value)}.`);
  }
  return value;
}

export function employeeCount(): number {
  return singleNumber('SELECT COUNT(*) AS value FROM employees');
}

export function employeeCountByName(name: string): number {
  return singleNumber('SELECT COUNT(*) AS value FROM employees WHERE name = ?', [name]);
}

export function auditLogCount(employeeId?: string): number {
  return employeeId === undefined
    ? singleNumber('SELECT COUNT(*) AS value FROM audit_logs')
    : singleNumber('SELECT COUNT(*) AS value FROM audit_logs WHERE employeeId = ?', [employeeId]);
}

function parseJsonObject(raw: unknown): Record<string, unknown> | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw !== 'string') {
    throw new Error(`Expected SQLite JSON text, received ${typeof raw}.`);
  }
  return JSON.parse(raw) as Record<string, unknown>;
}

export function auditRows(employeeId?: string): AuditLogRow[] {
  const where = employeeId === undefined ? '' : ' WHERE employeeId = ?';
  const rows = sqliteRows(
    `SELECT auditLogId, employeeId, expectedVersion, versionBefore, versionAfter, before, changes, after FROM audit_logs${where} ORDER BY createdAt, auditLogId`,
    employeeId === undefined ? [] : [employeeId],
  );
  return rows.map((row) => ({
    auditLogId: row.auditLogId as string | null,
    employeeId: row.employeeId as string | null,
    expectedVersion: row.expectedVersion as number | null,
    versionBefore: row.versionBefore as number | null,
    versionAfter: row.versionAfter as number | null,
    before: parseJsonObject(row.before),
    changes: parseJsonObject(row.changes),
    after: parseJsonObject(row.after),
  }));
}

export function currentVersion(employeeId: string): number {
  const rows = sqliteRows('SELECT version FROM employees WHERE employeeId = ?', [employeeId]);
  if (rows.length !== 1 || typeof rows[0].version !== 'number') {
    throw new Error(`Employee ${employeeId} does not have exactly one numeric version.`);
  }
  return rows[0].version;
}

export async function apiEmployeeDetail(
  request: APIRequestContext,
  employeeId: string,
): Promise<Record<string, unknown>> {
  const response = await request.get(`${API_BASE_URL}/employees/${encodeURIComponent(employeeId)}`);
  expect(response.status()).toBe(200);
  const payload = (await response.json()) as { data: Record<string, unknown> };
  return payload.data;
}

export interface WriteEvent {
  method: string;
  url: string;
  body: string | undefined;
  request: Request;
  response: Response | null;
}

export function monitorWriteRequests(page: Page): WriteEvent[] {
  const writes: WriteEvent[] = [];
  page.on('request', (request) => {
    const method = request.method();
    if (['PATCH', 'POST', 'PUT', 'DELETE'].includes(method)) {
      writes.push({
        method,
        url: request.url(),
        body: request.postData() ?? undefined,
        request,
        response: null,
      });
    }
  });
  page.on('response', (response) => {
    const event = writes.find((item) => item.request === response.request());
    if (event !== undefined) {
      event.response = response;
    }
  });
  return writes;
}

export function monitorConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  return errors;
}

export async function gotoList(page: Page): Promise<void> {
  await page.goto(`${WEB_BASE_URL}/employees`);
  await page.waitForLoadState('networkidle');
  await page.locator('[data-testid="employee-row-emp-001"]').waitFor();
}

export async function searchEmployeeNo(page: Page, employeeNo: string): Promise<void> {
  const input = page.getByRole('textbox', { name: '关键词', exact: true });
  await input.fill(employeeNo);
  await page.getByRole('button', { name: '查询', exact: true }).click();
}

export async function openEditForm(page: Page, employeeId: string): Promise<void> {
  await page
    .locator(`[data-testid="employee-row-${employeeId}"]`)
    .getByRole('button', { name: '编辑', exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/employees/${employeeId}/edit$`));
  await page.getByRole('heading', { name: /编辑员工/ }).waitFor();
  await page.locator('form').waitFor();
}

export function formSelect(page: Page, label: string) {
  return page.getByRole('combobox', { name: label, exact: true });
}

function formSelectContainer(page: Page, label: string): Locator {
  return formSelect(page, label).locator(
    'xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " ant-select ")][1]',
  );
}

export async function expectFormSelection(
  page: Page,
  label: string,
  optionName: string,
): Promise<void> {
  await expect(formSelectContainer(page, label)).toContainText(optionName);
}

export async function expectEmptyFormSelection(
  page: Page,
  label: string,
  placeholder: string,
): Promise<void> {
  const container = formSelectContainer(page, label);
  await expect(container).toContainText(placeholder);
}

export async function openFormSelect(page: Page, label: string): Promise<Locator> {
  const select = formSelect(page, label);
  await expect(select).toBeEnabled();
  await select.click();
  const dropdown = page.locator('.ant-select-dropdown:visible');
  await expect(dropdown).toBeVisible();
  return dropdown;
}

export async function selectFormOption(
  page: Page,
  label: string,
  optionName: string,
): Promise<void> {
  const dropdown = await openFormSelect(page, label);
  const option = dropdown.getByRole('option', { name: optionName, exact: true });
  await expect(option).toBeVisible();
  await option.click();
  await expect(dropdown).toBeHidden();
  await expectFormSelection(page, label, optionName);
}

export async function fillDatePicker(page: Page, label: string, date: string): Promise<void> {
  const input = page.getByRole('textbox', { name: label, exact: true });
  await input.fill(date);
  await input.press('Enter');
  await expect(input).toHaveValue(date);
}

export function confirmation(page: Page) {
  return page.locator('[data-testid="confirm-layer"]').getByRole('dialog');
}

export function confirmationSummary(page: Page) {
  return confirmation(page).getByRole('table', { name: '修改摘要', exact: true });
}

export const P2_TARGET = {
  departmentId: 'dept-ops',
  positionId: 'pos-ops-dispatcher',
  officeId: 'office-guangzhou',
  employmentType: 'CONTRACTOR',
  contractEndDate: '2027-09-30',
};

export { API_BASE_URL, WEB_BASE_URL };
