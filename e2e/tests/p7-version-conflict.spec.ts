import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  auditLogCount,
  confirmation,
  confirmationSummary,
  currentVersion,
  expectFormSelection,
  gotoList,
  monitorConsoleErrors,
  monitorWriteRequests,
  openEditForm,
  resetIsolatedData,
  searchEmployeeNo,
  selectFormOption,
} from './helpers';

test('P7 - 陈旧版本冲突（浏览器端冲突恢复闭环）', async ({ page, request }) => {
  const writes = monitorWriteRequests(page);
  const consoleErrors = monitorConsoleErrors(page);
  resetIsolatedData();
  const employeeId = 'emp-002';
  const apiBase = API_BASE_URL.replace(/\/+$/, '');

  // 1. reset 后打开 emp-002 编辑弹窗，页面持有 version 1。
  await gotoList(page);
  await searchEmployeeNo(page, 'E1002');
  await openEditForm(page, employeeId);
  await expect(page.getByText('版本：1')).toBeVisible();
  await expect(page.getByText('员工编号：E1002')).toBeVisible();

  const detail = await request.get(`${apiBase}/employees/${employeeId}`);
  expect(detail.status()).toBe(200);
  const data = (await detail.json()) as { data: { version: number } };
  const n = data.data.version;
  expect(n).toBe(1);

  // 2. 带外用 expectedVersion=1 推进版本到 2，模拟另一用户先写入。
  const advancing = await request.patch(`${apiBase}/employees/${employeeId}`, {
    data: {
      expectedVersion: n,
      changes: {
        departmentId: 'dept-fin',
        positionId: 'pos-fin-accountant',
        officeId: 'office-remote',
        employmentType: 'FULL_TIME',
        contractEndDate: null,
      },
    },
  });
  expect(advancing.status()).toBe(200);
  const advanced = (await advancing.json()) as { data: { version: number } };
  expect(advanced.data.version).toBe(n + 1);
  expect(currentVersion(employeeId)).toBe(n + 1);
  expect(auditLogCount()).toBe(1);

  // 3. 不刷新页面，弹窗内改一个字段，走 保存 -> 确认提交。
  await expectFormSelection(page, '办公地点', '广州办公室（广州）');
  await selectFormOption(page, '办公地点', '深圳办公室（深圳）');

  await page.getByRole('button', { name: '保存', exact: true }).click();
  const confirmLayer = confirmation(page);
  await confirmLayer.waitFor();
  await expect(confirmationSummary(page)).toContainText('办公地点');
  await expect(writes).toHaveLength(0);

  await page.getByRole('button', { name: '确认提交', exact: true }).click();

  // UI 提交返回 409：恰好一次 PATCH，响应状态 409，请求仍带陈旧 expectedVersion=1。
  const conflictAlert = page.getByRole('alert').filter({
    hasText: '记录已被其他操作更新，请刷新后重试。',
  });
  await expect(conflictAlert).toBeVisible();
  await expect(page.getByRole('button', { name: '重新获取', exact: true })).toBeVisible();

  expect(writes).toHaveLength(1);
  expect(writes[0].method).toBe('PATCH');
  expect(writes[0].url).toContain(`/employees/${employeeId}`);
  const uiRequestBody = JSON.parse(writes[0].body as string) as {
    expectedVersion: number;
    changes: Record<string, string | null>;
  };
  expect(uiRequestBody.expectedVersion).toBe(n);
  expect(uiRequestBody.changes.officeId).toBe('office-shenzhen');
  expect(writes[0].response).not.toBeNull();
  expect(writes[0].response?.status()).toBe(409);

  // 4. 点击 重新获取：弹窗刷新为 version 2 的服务端最新数据，错误提示消失。
  await page.getByRole('button', { name: '重新获取', exact: true }).click();
  await expect(conflictAlert).toBeHidden();
  await expect(page.getByText('版本：2')).toBeVisible();
  await expectFormSelection(page, '部门', '财务部');
  await expectFormSelection(page, '办公地点', '远程办公（Remote）');

  // 5. 服务端状态未被陈旧请求覆盖：version 保持 2，UI 的 409 未写审计。
  expect(currentVersion(employeeId)).toBe(n + 1);
  expect(auditLogCount()).toBe(1);

  // console 白名单：Chromium 会对任何非 2xx 响应自动记录一条网络级
  // "Failed to load resource" 消息。本用例的 409 VERSION_CONFLICT 是被测的
  // 预期响应，且应用已正确处理（错误提示 + 重新获取），故仅放行该条；
  // 其余任何 console error / pageerror 仍必须为零。
  const whitelisted = consoleErrors.filter(
    (e) => e.includes('Failed to load resource') && e.includes('409'),
  );
  const unexpectedErrors = consoleErrors.filter(
    (e) => !(e.includes('Failed to load resource') && e.includes('409')),
  );
  expect(whitelisted.length).toBeLessThanOrEqual(1);
  expect(unexpectedErrors).toHaveLength(0);
});
