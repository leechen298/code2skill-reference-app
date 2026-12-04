import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  auditRows,
  P2_TARGET,
  confirmationSummary,
  currentVersion,
  expectEmptyFormSelection,
  expectFormSelection,
  fillDatePicker,
  gotoList,
  monitorConsoleErrors,
  monitorWriteRequests,
  openEditForm,
  resetIsolatedData,
  searchEmployeeNo,
  selectFormOption,
} from './helpers';

test('P2 - 唯一员工转岗成功', async ({ page, request }) => {
  const writes = monitorWriteRequests(page);
  const consoleErrors = monitorConsoleErrors(page);
  resetIsolatedData();

  await gotoList(page);
  await searchEmployeeNo(page, 'E1005');
  await openEditForm(page, 'emp-005');

  await expectFormSelection(page, '部门', '工程部');
  await expectFormSelection(page, '岗位', '前端工程师');
  await expectFormSelection(page, '办公地点', '深圳办公室（深圳）');
  await expectFormSelection(page, '用工类型', '全职');
  await expect(page.getByText('版本：1')).toBeVisible();
  await expect(page.getByText('员工编号：E1005')).toBeVisible();

  expect(writes).toHaveLength(0);

  await selectFormOption(page, '部门', '运营部');
  await expectEmptyFormSelection(page, '岗位', '请选择岗位');
  await selectFormOption(page, '岗位', '调度专员');
  await selectFormOption(page, '办公地点', '广州办公室（广州）');
  await selectFormOption(page, '用工类型', '合同工');
  await expect(page.getByLabel('合同到期日', { exact: true })).toBeVisible();
  await fillDatePicker(page, '合同到期日', P2_TARGET.contractEndDate);

  if (writes.length !== 0) {
    throw new Error(`P2 (pre-confirm) unexpected writes before confirm: ${JSON.stringify(writes)}`);
  }

  await page.getByRole('button', { name: '保存', exact: true }).click();
  const confirmLayer = page.locator('[data-testid="confirm-layer"]').getByRole('dialog');
  await confirmLayer.waitFor();
  const diffTable = confirmationSummary(page);
  await expect(diffTable).toContainText('部门');
  await expect(diffTable).toContainText('工程部');
  await expect(diffTable).toContainText('运营部');
  await expect(diffTable).toContainText('岗位');
  await expect(diffTable).toContainText('前端工程师');
  await expect(diffTable).toContainText('调度专员');
  await expect(diffTable).toContainText('办公地点');
  await expect(diffTable).toContainText('深圳办公室');
  await expect(diffTable).toContainText('广州办公室');
  await expect(diffTable).toContainText('用工类型');
  await expect(diffTable).toContainText('全职');
  await expect(diffTable).toContainText('合同工');
  await expect(diffTable).toContainText('合同到期日');
  await expect(diffTable).toContainText('无');
  await expect(diffTable).toContainText('2027-09-30');

  expect(writes).toHaveLength(0);

  const confirmButton = page.getByRole('button', { name: '确认提交', exact: true });
  await expect(confirmButton).toBeEnabled();
  const patchResponsePromise = page.waitForResponse(
    (response) => response.request().method() === 'PATCH' && response.url().endsWith('/employees/emp-005'),
  );
  await confirmButton.click();
  const patchResponse = await patchResponsePromise;

  expect(writes).toHaveLength(1);
  const patchUrl = writes[0].url;
  expect(patchUrl).toContain('/employees/emp-005');

  const patchRequestBody = writes[0].body;
  expect(patchRequestBody).toBeTruthy();
  const requestObj = JSON.parse(patchRequestBody) as {
    expectedVersion: number;
    changes: Record<string, string | null>;
  };
  expect(requestObj.expectedVersion).toBe(1);
  expect(requestObj.changes.departmentId).toBe(P2_TARGET.departmentId);
  expect(requestObj.changes.positionId).toBe(P2_TARGET.positionId);
  expect(requestObj.changes.officeId).toBe(P2_TARGET.officeId);
  expect(requestObj.changes.employmentType).toBe(P2_TARGET.employmentType);
  expect(requestObj.changes.contractEndDate).toBe(P2_TARGET.contractEndDate);

  expect(patchResponse.status()).toBe(200);

  const returned = (await patchResponse.json()) as { data: { version: number } };

  await expect(page).toHaveURL(/\/employees$/);

  const readback = await request.get(`${API_BASE_URL}/employees/emp-005`);
  expect(readback.status()).toBe(200);
  const readbackData = (await readback.json()) as { data: Record<string, unknown> };
  const d = readbackData.data;
  expect(d.departmentId).toBe(P2_TARGET.departmentId);
  expect(d.departmentName).toBe('运营部');
  expect(d.positionId).toBe(P2_TARGET.positionId);
  expect(d.positionName).toBe('调度专员');
  expect(d.officeId).toBe(P2_TARGET.officeId);
  expect(d.officeName).toBe('广州办公室');
  expect(d.employmentType).toBe(P2_TARGET.employmentType);
  expect(d.contractEndDate).toBe(P2_TARGET.contractEndDate);
  expect(d.version).toBe(2);
  expect(returned.data.version).toBe(2);

  expect(currentVersion('emp-005')).toBe(2);
  expect(auditRows()).toHaveLength(1);
  const row = auditRows()[0];
  expect(row.employeeId).toBe('emp-005');
  expect(row.versionBefore).toBe(1);
  expect(row.versionAfter).toBe(2);
  expect(row.expectedVersion).toBe(1);
  expect(row.before?.departmentId).toBe('dept-eng');
  expect(row.before?.positionId).toBe('pos-eng-frontend');
  expect(row.before?.officeId).toBe('office-shenzhen');
  expect(row.before?.employmentType).toBe('FULL_TIME');
  expect(row.before?.contractEndDate).toBeNull();
  expect(row.after?.departmentId).toBe(P2_TARGET.departmentId);
  expect(row.after?.positionId).toBe(P2_TARGET.positionId);
  expect(row.after?.officeId).toBe(P2_TARGET.officeId);
  expect(row.after?.employmentType).toBe(P2_TARGET.employmentType);
  expect(row.after?.contractEndDate).toBe(P2_TARGET.contractEndDate);
  expect(row.changes).toEqual({
    departmentId: P2_TARGET.departmentId,
    positionId: P2_TARGET.positionId,
    officeId: P2_TARGET.officeId,
    employmentType: P2_TARGET.employmentType,
    contractEndDate: P2_TARGET.contractEndDate,
  });

  expect(consoleErrors).toHaveLength(0);
});
