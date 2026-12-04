import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  auditLogCount,
  currentVersion,
  gotoList,
  monitorConsoleErrors,
  monitorWriteRequests,
  openEditForm,
  resetIsolatedData,
  searchEmployeeNo,
} from './helpers';

test('P1 - 只读查询零写入', async ({ page, request }) => {
  const writes = monitorWriteRequests(page);
  const consoleErrors = monitorConsoleErrors(page);
  resetIsolatedData();

  await gotoList(page);
  await searchEmployeeNo(page, 'E1005');
  await expect(page.locator('[data-testid="employee-row-emp-005"]')).toBeVisible();
  await expect(page.locator('[data-testid="employee-row-emp-005"]')).toContainText('陈晨');
  await expect(page.locator('[data-testid="employee-row-emp-005"]')).toContainText('E1005');
  await expect(page.locator('[data-testid="employee-row-emp-005"]')).toContainText('工程部');
  await expect(page.locator('[data-testid="employee-row-emp-005"]')).toContainText('前端工程师');
  await expect(page.locator('[data-testid="employee-row-emp-005"]')).toContainText('深圳办公室');

  await openEditForm(page, 'emp-005');
  await expect(page.getByText('版本：1')).toBeVisible();
  await expect(page.getByText('员工编号：E1005')).toBeVisible();

  const detail = await request.get(`${API_BASE_URL}/employees/emp-005`);
  expect(detail.status()).toBe(200);
  const data = (await detail.json()) as { data: { employeeId: string } };
  expect(data.data.employeeId).toBe('emp-005');

  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL(/\/employees$/);

  expect(writes).toHaveLength(0);
  expect(currentVersion('emp-005')).toBe(1);
  expect(auditLogCount()).toBe(0);
  expect(consoleErrors).toHaveLength(0);
});
