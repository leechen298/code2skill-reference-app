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
} from './helpers';

test('P3 - 重名员工可区分', async ({ page, request }) => {
  const writes = monitorWriteRequests(page);
  const consoleErrors = monitorConsoleErrors(page);
  resetIsolatedData();

  await gotoList(page);
  await page.getByRole('textbox', { name: '关键词', exact: true }).fill('陈晨');
  await page.getByRole('button', { name: '查询', exact: true }).click();
  await expect(page.locator('[data-testid="employee-row-emp-005"]')).toBeVisible();
  await expect(page.locator('[data-testid="employee-row-emp-009"]')).toBeVisible();

  const row005 = page.locator('[data-testid="employee-row-emp-005"]');
  const row009 = page.locator('[data-testid="employee-row-emp-009"]');
  await expect(row005).toContainText('E1005');
  await expect(row005).toContainText('工程部');
  await expect(row005).toContainText('前端工程师');
  await expect(row005).toContainText('深圳办公室');
  await expect(row009).toContainText('E1009');
  await expect(row009).toContainText('运营部');
  await expect(row009).toContainText('质量专员');
  await expect(row009).toContainText('广州办公室');

  await openEditForm(page, 'emp-005');
  await expect(page.getByText('员工编号：E1005')).toBeVisible();
  await expect(page.getByText('版本：1')).toBeVisible();
  const detailUrl0 = new URL(await request.get(`${API_BASE_URL}/employees/emp-005`).then((r) => r.url()));
  expect(detailUrl0.pathname).toBe('/employees/emp-005');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL(/\/employees$/);

  await openEditForm(page, 'emp-009');
  await expect(page.getByText('员工编号：E1009')).toBeVisible();
  await expect(page.getByText('版本：1')).toBeVisible();
  const detailUrl1 = new URL(await request.get(`${API_BASE_URL}/employees/emp-009`).then((r) => r.url()));
  expect(detailUrl1.pathname).toBe('/employees/emp-009');
  expect(detailUrl1.pathname).not.toBe(detailUrl0.pathname);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL(/\/employees$/);

  expect(writes).toHaveLength(0);
  expect(currentVersion('emp-005')).toBe(1);
  expect(currentVersion('emp-009')).toBe(1);
  expect(auditLogCount()).toBe(0);
  expect(consoleErrors).toHaveLength(0);
});
