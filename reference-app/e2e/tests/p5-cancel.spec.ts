import { test, expect } from '@playwright/test';
import {
  auditLogCount,
  confirmation,
  confirmationSummary,
  currentVersion,
  expectEmptyFormSelection,
  expectFormSelection,
  gotoList,
  monitorConsoleErrors,
  monitorWriteRequests,
  openEditForm,
  resetIsolatedData,
  selectFormOption,
} from './helpers';

test('P5 - 取消确认零写入', async ({ page }) => {
  const writes = monitorWriteRequests(page);
  const consoleErrors = monitorConsoleErrors(page);
  resetIsolatedData();

  await gotoList(page);
  await openEditForm(page, 'emp-003');

  await expectFormSelection(page, '部门', '运营部');
  await expectFormSelection(page, '岗位', '调度专员');

  await selectFormOption(page, '部门', '财务部');
  await expectEmptyFormSelection(page, '岗位', '请选择岗位');
  await selectFormOption(page, '岗位', '会计');
  await selectFormOption(page, '办公地点', '深圳办公室（深圳）');

  await page.getByRole('button', { name: '保存', exact: true }).click();
  const confirmLayer = confirmation(page);
  await confirmLayer.waitFor();
  await expect(confirmationSummary(page)).toContainText('部门');
  await expect(confirmationSummary(page)).toContainText('财务部');
  await expect(confirmationSummary(page)).toContainText('会计');

  await confirmLayer.getByRole('button', { name: '取消', exact: true }).click();
  await expect(confirmLayer).toBeHidden();

  expect(writes).toHaveLength(0);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL(/\/employees$/);

  expect(currentVersion('emp-003')).toBe(1);
  expect(auditLogCount()).toBe(0);
  expect(consoleErrors).toHaveLength(0);
});
