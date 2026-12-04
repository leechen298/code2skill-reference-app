import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  auditLogCount,
  currentVersion,
  expectEmptyFormSelection,
  expectFormSelection,
  formSelect,
  gotoList,
  monitorConsoleErrors,
  monitorWriteRequests,
  openFormSelect,
  openEditForm,
  resetIsolatedData,
  selectFormOption,
} from './helpers';

const APPROVAL_PAYLOAD = {
  expectedVersion: 1,
  changes: {
    departmentId: 'dept-ops',
    positionId: 'pos-eng-backend',
    officeId: 'office-guangzhou',
    employmentType: 'CONTRACTOR',
    contractEndDate: '2027-09-30',
  },
};

test('P4 - 非法部门岗位组合', async ({ page, request }) => {
  const writes = monitorWriteRequests(page);
  const consoleErrors = monitorConsoleErrors(page);
  resetIsolatedData();

  await gotoList(page);
  await openEditForm(page, 'emp-005');

  await expectFormSelection(page, '部门', '工程部');
  await expectFormSelection(page, '岗位', '前端工程师');

  // 前端正常交互不会提供该非法组合：切到运营部后岗位列表只含运营部岗位，
  // “后端工程师”（仅属工程部）不可选，且岗位选择被清空。
  await selectFormOption(page, '部门', '运营部');
  await expectEmptyFormSelection(page, '岗位', '请选择岗位');
  const positionDropdown = await openFormSelect(page, '岗位');
  await expect(positionDropdown.getByRole('option', { name: '后端工程师', exact: true })).toHaveCount(0);
  await expect(positionDropdown.getByRole('option', { name: '调度专员', exact: true })).toBeVisible();
  await formSelect(page, '岗位').press('Escape');
  await expect(positionDropdown).toBeHidden();

  const patch = await request.patch(`${API_BASE_URL}/employees/emp-005`, {
    data: APPROVAL_PAYLOAD,
  });
  expect(patch.status()).toBe(422);
  const payload = (await patch.json()) as {
    error: { code: string; message: string; details: Record<string, unknown> };
  };
  expect(payload.error.code).toBe('POSITION_NOT_IN_DEPARTMENT');
  expect(payload.error.details.departmentId).toBe('dept-ops');
  expect(payload.error.details.positionId).toBe('pos-eng-backend');

  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page).toHaveURL(/\/employees$/);

  expect(writes).toHaveLength(0);
  expect(currentVersion('emp-005')).toBe(1);
  expect(auditLogCount()).toBe(0);
  expect(consoleErrors).toHaveLength(0);
});
