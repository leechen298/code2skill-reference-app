import { test, expect, type Page, type Response } from '@playwright/test';
import {
  API_BASE_URL,
  P2_TARGET,
  auditRows,
  confirmation,
  currentVersion,
  employeeCount,
  employeeCountByName,
  expectEmptyFormSelection,
  fillDatePicker,
  gotoList,
  monitorConsoleErrors,
  monitorWriteRequests,
  openEditForm,
  resetIsolatedData,
  searchEmployeeNo,
  selectFormOption,
} from './helpers';

interface EmployeeRecord {
  employeeId: string;
  employeeNo: string;
  name: string;
  departmentId: string;
  departmentName: string;
  positionId: string;
  positionName: string;
  officeId: string;
  officeName: string;
  employmentType: string;
  contractEndDate: string | null;
  version: number;
}

interface CreateInput {
  name: string;
  hireDate: string;
  departmentId: string;
  positionId: string;
  officeId: string;
  employmentType: 'FULL_TIME' | 'PART_TIME' | 'CONTRACTOR';
  contractEndDate?: string;
}

async function openCreateForm(page: Page): Promise<void> {
  await page.getByRole('button', { name: /新建员工$/ }).click();
  await expect(page).toHaveURL(/\/employees\/new$/);
  await page.getByRole('heading', { name: '新建员工', exact: true }).waitFor();
  await page.locator('form').waitFor();
}

async function fillForm(page: Page, input: CreateInput): Promise<void> {
  await page.getByLabel('姓名', { exact: true }).fill(input.name);
  await fillDatePicker(page, '入职日期', input.hireDate);
  const departmentNames: Record<string, string> = {
    'dept-eng': '工程部',
    'dept-fin': '财务部',
  };
  const positionNames: Record<string, string> = {
    'pos-eng-backend': '后端工程师',
    'pos-fin-analyst': '财务分析师',
  };
  const officeNames: Record<string, string> = {
    'office-shenzhen': '深圳办公室（深圳）',
    'office-guangzhou': '广州办公室（广州）',
  };
  const employmentTypeNames: Record<CreateInput['employmentType'], string> = {
    FULL_TIME: '全职',
    PART_TIME: '兼职',
    CONTRACTOR: '合同工',
  };
  await selectFormOption(page, '部门', departmentNames[input.departmentId]);
  await expectEmptyFormSelection(page, '岗位', '请选择岗位');
  await selectFormOption(page, '岗位', positionNames[input.positionId]);
  await selectFormOption(page, '办公地点', officeNames[input.officeId]);
  await selectFormOption(page, '用工类型', employmentTypeNames[input.employmentType]);
  if (input.employmentType === 'CONTRACTOR') {
    await fillDatePicker(page, '合同到期日', input.contractEndDate ?? '');
  }
}

async function confirmCreate(page: Page, input: CreateInput): Promise<Response> {
  await page.getByRole('button', { name: '保存', exact: true }).click();
  const confirmLayer = confirmation(page);
  await confirmLayer.waitFor();
  await expect(confirmLayer).toContainText(input.name);
  await expect(confirmLayer).toContainText('入职日期');
  await expect(confirmLayer).toContainText('部门');
  await expect(confirmLayer).toContainText('岗位');

  const responsePromise = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().endsWith('/employees'),
  );
  await confirmLayer.getByRole('button', { name: '确认提交', exact: true }).click();
  return responsePromise;
}

async function createEmployee(page: Page, input: CreateInput): Promise<EmployeeRecord> {
  await openCreateForm(page);
  await fillForm(page, input);
  const response = await confirmCreate(page, input);
  expect(response.status()).toBe(201);
  const payload = (await response.json()) as { data: EmployeeRecord };
  expect(payload.data.employeeId).not.toBe('');
  expect(payload.data.employeeNo).not.toBe('');
  expect(payload.data.name).toBe(input.name);
  expect(payload.data.version).toBe(1);
  await expect(page).toHaveURL(/\/employees$/);
  await expect(page.getByText(payload.data.employeeNo, { exact: true }).first()).toBeVisible();
  return payload.data;
}

test('P8 - 动态创建同名员工，按返回工号定位同一 ID 后转岗并独立回读', async ({
  page,
  request,
}, testInfo) => {
  resetIsolatedData();
  const writes = monitorWriteRequests(page);
  const consoleErrors = monitorConsoleErrors(page);
  const initialEmployeeCount = employeeCount();
  const repeatedName = `合成员工-${Date.now()}-${testInfo.workerIndex}`;

  await gotoList(page);
  const first = await createEmployee(page, {
    name: repeatedName,
    hireDate: '2026-11-03',
    departmentId: 'dept-eng',
    positionId: 'pos-eng-backend',
    officeId: 'office-shenzhen',
    employmentType: 'FULL_TIME',
  });
  expect(currentVersion(first.employeeId)).toBe(1);
  expect(auditRows(first.employeeId)).toHaveLength(1);
  expect(auditRows(first.employeeId)[0].versionBefore).toBe(0);
  expect(auditRows(first.employeeId)[0].versionAfter).toBe(1);

  const second = await createEmployee(page, {
    name: repeatedName,
    hireDate: '2026-11-04',
    departmentId: 'dept-fin',
    positionId: 'pos-fin-analyst',
    officeId: 'office-guangzhou',
    employmentType: 'PART_TIME',
  });
  expect(second.employeeId).not.toBe(first.employeeId);
  expect(second.employeeNo).not.toBe(first.employeeNo);
  expect(currentVersion(second.employeeId)).toBe(1);
  expect(auditRows(second.employeeId)).toHaveLength(1);
  expect(employeeCount()).toBe(initialEmployeeCount + 2);
  expect(employeeCountByName(repeatedName)).toBe(2);

  await searchEmployeeNo(page, first.employeeNo);
  const targetRow = page.locator(`[data-testid="employee-row-${first.employeeId}"]`);
  await expect(targetRow).toBeVisible();
  await expect(targetRow).toContainText(first.employeeNo);
  await expect(page.locator('[data-testid^="employee-row-"]')).toHaveCount(1);
  await openEditForm(page, first.employeeId);
  await expect(page.getByText(`员工编号：${first.employeeNo}`)).toBeVisible();
  await expect(page.getByText('版本：1')).toBeVisible();

  await selectFormOption(page, '部门', '运营部');
  await expectEmptyFormSelection(page, '岗位', '请选择岗位');
  await selectFormOption(page, '岗位', '调度专员');
  await selectFormOption(page, '办公地点', '广州办公室（广州）');
  await selectFormOption(page, '用工类型', '合同工');
  await fillDatePicker(page, '合同到期日', P2_TARGET.contractEndDate);

  await page.getByRole('button', { name: '保存', exact: true }).click();
  const editConfirmation = confirmation(page);
  await editConfirmation.waitFor();
  await expect(editConfirmation).toContainText(first.employeeNo);
  await expect(editConfirmation).toContainText('当前版本 1');
  const patchResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      response.url().endsWith(`/employees/${encodeURIComponent(first.employeeId)}`),
  );
  await editConfirmation.getByRole('button', { name: '确认提交', exact: true }).click();
  const patchResponse = await patchResponsePromise;
  expect(patchResponse.status()).toBe(200);
  const patched = (await patchResponse.json()) as { data: EmployeeRecord };
  expect(patched.data.employeeId).toBe(first.employeeId);
  expect(patched.data.employeeNo).toBe(first.employeeNo);
  expect(patched.data.version).toBe(2);
  await expect(page).toHaveURL(/\/employees$/);
  await expect(page.getByText(first.employeeNo, { exact: true }).first()).toBeVisible();

  const detailResponse = await request.get(
    `${API_BASE_URL}/employees/${encodeURIComponent(first.employeeId)}`,
  );
  expect(detailResponse.status()).toBe(200);
  const detail = (await detailResponse.json()) as { data: EmployeeRecord };
  expect(detail.data.employeeId).toBe(first.employeeId);
  expect(detail.data.employeeNo).toBe(first.employeeNo);
  expect(detail.data.version).toBe(2);
  expect(detail.data.departmentId).toBe(P2_TARGET.departmentId);
  expect(detail.data.positionId).toBe(P2_TARGET.positionId);
  expect(detail.data.officeId).toBe(P2_TARGET.officeId);
  expect(detail.data.employmentType).toBe(P2_TARGET.employmentType);
  expect(detail.data.contractEndDate).toBe(P2_TARGET.contractEndDate);

  const otherResponse = await request.get(
    `${API_BASE_URL}/employees/${encodeURIComponent(second.employeeId)}`,
  );
  expect(otherResponse.status()).toBe(200);
  expect((await otherResponse.json()).data).toEqual(second);

  const searchResponse = await request.get(
    `${API_BASE_URL}/employees?keyword=${encodeURIComponent(first.employeeNo)}&pageSize=100`,
  );
  expect(searchResponse.status()).toBe(200);
  const search = (await searchResponse.json()) as {
    data: { total: number; items: EmployeeRecord[] };
  };
  expect(search.data.total).toBe(1);
  expect(search.data.items).toHaveLength(1);
  expect(search.data.items[0].employeeId).toBe(first.employeeId);

  const firstAudits = auditRows(first.employeeId);
  expect(firstAudits).toHaveLength(2);
  expect(firstAudits.map((row) => [row.versionBefore, row.versionAfter])).toEqual([
    [0, 1],
    [1, 2],
  ]);
  expect(auditRows(second.employeeId)).toHaveLength(1);
  expect(writes.map((event) => event.method)).toEqual(['POST', 'POST', 'PATCH']);
  expect(consoleErrors).toHaveLength(0);

  await searchEmployeeNo(page, first.employeeNo);
  await expect(page.locator(`[data-testid="employee-row-${first.employeeId}"]`)).toBeVisible();
  await testInfo.attach('dynamic-create-edit-result.json', {
    body: Buffer.from(
      JSON.stringify(
        {
          repeatedName,
          initialEmployeeCount,
          finalEmployeeCount: employeeCount(),
          first,
          second,
          finalDetail: detail.data,
          firstAuditVersions: firstAudits.map((row) => [row.versionBefore, row.versionAfter]),
        },
        null,
        2,
      ),
    ),
    contentType: 'application/json',
  });
  await testInfo.attach('dynamic-create-edit-final-list.png', {
    body: await page.screenshot({ fullPage: true }),
    contentType: 'image/png',
  });
});
