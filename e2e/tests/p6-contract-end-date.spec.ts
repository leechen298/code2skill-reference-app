import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  auditLogCount,
  confirmation,
  currentVersion,
  expectFormSelection,
  gotoList,
  monitorConsoleErrors,
  monitorWriteRequests,
  openEditForm,
  resetIsolatedData,
  selectFormOption,
} from './helpers';

test('P6 - 合同工缺到期日', async ({ page, request }) => {
  const writes = monitorWriteRequests(page);
  const consoleErrors = monitorConsoleErrors(page);
  resetIsolatedData();

  await gotoList(page);
  await openEditForm(page, 'emp-001');

  await expectFormSelection(page, '部门', '工程部');
  await expectFormSelection(page, '岗位', '后端工程师');
  await expectFormSelection(page, '办公地点', '深圳办公室（深圳）');
  await expectFormSelection(page, '用工类型', '全职');

  await selectFormOption(page, '用工类型', '合同工');
  await expect(page.getByLabel('合同到期日', { exact: true })).toBeVisible();
  await expect(page.getByLabel('合同到期日', { exact: true })).toHaveValue('');

  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(confirmation(page)).toBeHidden();
  await expect(
    page.getByRole('alert').filter({ hasText: '合同工必须填写合同到期日' }),
  ).toBeVisible();
  expect(writes).toHaveLength(0);

  const patch = await request.patch(`${API_BASE_URL}/employees/emp-001`, {
    data: {
      expectedVersion: 1,
      changes: {
        departmentId: 'dept-eng',
        positionId: 'pos-eng-backend',
        officeId: 'office-shenzhen',
        employmentType: 'CONTRACTOR',
        contractEndDate: null,
      },
    },
  });
  expect(patch.status()).toBe(422);
  const payload = (await patch.json()) as {
    error: { code: string; details: Record<string, unknown> };
  };
  expect(payload.error.code).toBe('CONTRACT_END_DATE_REQUIRED');
  expect(payload.error.details.employeeId).toBe('emp-001');

  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL(/\/employees$/);

  expect(writes).toHaveLength(0);
  expect(currentVersion('emp-001')).toBe(1);
  expect(auditLogCount()).toBe(0);
  expect(consoleErrors).toHaveLength(0);
});
