import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { navigate } from '../src/router';
import type { EmployeeDetail } from '../src/types/models';
import { departments, employee, emp005, offices, positionsFor } from './fixtures';

function json(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => payload,
  } as Response;
}

interface HarnessOptions {
  detail?: (employeeId: string, call: number) => unknown;
  create?: (body: Record<string, unknown>) => unknown;
  patch?: (employeeId: string, body: Record<string, unknown>) => unknown;
}

function installFetch(options: HarnessOptions = {}) {
  const calls = {
    detail: vi.fn(),
    create: vi.fn(),
    patch: vi.fn(),
    positions: vi.fn(),
  };
  let detailCall = 0;
  const fetchMock = vi.fn(async (rawUrl: URL | string, init?: RequestInit) => {
    const url = new URL(String(rawUrl));
    const method = init?.method ?? 'GET';
    const positionMatch = url.pathname.match(/^\/departments\/([^/]+)\/positions$/);
    const employeeMatch = url.pathname.match(/^\/employees\/([^/]+)$/);
    let result: unknown;

    if (positionMatch !== null) {
      const departmentId = decodeURIComponent(positionMatch[1]);
      calls.positions(departmentId);
      result = { items: positionsFor(departmentId) };
    } else if (url.pathname === '/departments') {
      result = { items: departments };
    } else if (url.pathname === '/offices') {
      result = { items: offices };
    } else if (url.pathname === '/employees' && method === 'POST') {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      calls.create(body);
      result = await Promise.resolve(options.create?.(body) ?? createdEmployee);
    } else if (url.pathname === '/employees' && method === 'GET') {
      result = { items: [emp005], page: 1, pageSize: 20, total: 1 };
    } else if (employeeMatch !== null && method === 'PATCH') {
      const employeeId = decodeURIComponent(employeeMatch[1]);
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      calls.patch(employeeId, body);
      result = await Promise.resolve(options.patch?.(employeeId, body) ?? { ...emp005, version: 2 });
    } else if (employeeMatch !== null && method === 'GET') {
      const employeeId = decodeURIComponent(employeeMatch[1]);
      detailCall += 1;
      calls.detail(employeeId);
      result = await Promise.resolve(
        options.detail?.(employeeId, detailCall) ?? (employeeId === emp005.employeeId ? emp005 : createdEmployee),
      );
    } else {
      throw new Error(`Unexpected request: ${method} ${url.pathname}`);
    }

    const shaped = result as { error?: unknown; status?: number } | null;
    if (shaped !== null && shaped !== undefined && 'error' in shaped) {
      return json({ error: shaped.error }, shaped.status ?? 400);
    }
    return json({ data: result }, method === 'POST' ? 201 : 200);
  });
  globalThis.fetch = fetchMock as typeof fetch;
  return { calls };
}

const createdEmployee: EmployeeDetail = employee({
  employeeId: 'emp-013',
  employeeNo: 'E1013',
  name: '测试员工',
  hireDate: '2026-11-24',
  version: 1,
  updatedAt: '2026-11-24T00:00:00Z',
});

async function renderAt(path: string) {
  window.history.replaceState({}, '', path);
  render(<App />);
  await screen.findByTestId('employee-form-page');
}

async function selectOption(label: string, optionName: string) {
  const select = screen.getByLabelText(label);
  await waitFor(() => expect(select).toBeEnabled());
  fireEvent.mouseDown(select);
  const option = await screen.findByRole('option', { name: optionName });
  fireEvent.click(option);
}

function enterDate(label: string, value: string) {
  const input = screen.getByLabelText(label);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
}

async function fillValidCreate(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole('heading', { name: '新建员工' });
  await waitFor(() => expect(screen.getByLabelText('部门')).toBeInTheDocument());
  await user.type(screen.getByLabelText('姓名'), '测试员工');
  enterDate('入职日期', '2026-11-24');
  await selectOption('部门', '工程部');
  await selectOption('岗位', '后端工程师');
  await selectOption('办公地点', '深圳办公室（深圳）');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('EmployeeFormPage', { timeout: 15000 }, () => {
  it('新建使用 flat POST，回读后返回列表并展示工号', async () => {
    const harness = installFetch();
    const user = userEvent.setup();
    await renderAt('/employees/new');
    await fillValidCreate(user);

    await user.click(screen.getByRole('button', { name: '保存' }));
    const confirm = await screen.findByTestId('confirm-layer');
    expect(confirm).toHaveTextContent('测试员工');
    expect(confirm).toHaveTextContent('工程部');
    await user.click(within(confirm).getByRole('button', { name: '确认提交' }));

    const feedback = await screen.findByTestId('operation-success');
    expect(feedback).toHaveTextContent('已创建员工');
    expect(feedback).toHaveTextContent('E1013');
    expect(window.location.pathname).toBe('/employees');
    expect(harness.calls.create).toHaveBeenCalledTimes(1);
    expect(harness.calls.create.mock.calls[0][0]).toEqual({
      name: '测试员工',
      hireDate: '2026-11-24',
      departmentId: 'dept-eng',
      positionId: 'pos-eng-backend',
      officeId: 'office-shenzhen',
      employmentType: 'FULL_TIME',
    });
    expect(harness.calls.detail).toHaveBeenCalledWith('emp-013');
  });

  it('编辑直接路径获取最新详情，以 ID/version PATCH 并回读', async () => {
    let patched = false;
    const updated = {
      ...emp005,
      departmentId: 'dept-ops',
      departmentName: '运营部',
      positionId: 'pos-ops-dispatcher',
      positionName: '调度专员',
      version: 2,
    };
    const harness = installFetch({
      patch: () => {
        patched = true;
        return updated;
      },
      detail: () => (patched ? updated : emp005),
    });
    const user = userEvent.setup();
    await renderAt('/employees/emp-005/edit');

    expect(await screen.findByDisplayValue('陈晨')).toHaveAttribute('readonly');
    expect(screen.getByText('版本：1')).toBeInTheDocument();
    await selectOption('部门', '运营部');
    await selectOption('岗位', '调度专员');
    await user.click(screen.getByRole('button', { name: '保存' }));
    const confirm = await screen.findByTestId('confirm-layer');
    expect(confirm).toHaveTextContent('目标员工：工号 E1005 · 当前版本 1');
    await user.click(within(confirm).getByRole('button', { name: '确认提交' }));

    expect(await screen.findByTestId('operation-success')).toHaveTextContent('已更新员工');
    expect(harness.calls.patch).toHaveBeenCalledTimes(1);
    expect(harness.calls.patch.mock.calls[0]).toEqual([
      'emp-005',
      {
        expectedVersion: 1,
        changes: { departmentId: 'dept-ops', positionId: 'pos-ops-dispatcher' },
      },
    ]);
    expect(harness.calls.detail).toHaveBeenCalledTimes(2);
  });

  it('取消确认不发送写请求', async () => {
    const harness = installFetch();
    const user = userEvent.setup();
    await renderAt('/employees/new');
    await fillValidCreate(user);

    await user.click(screen.getByRole('button', { name: '保存' }));
    const confirm = await screen.findByTestId('confirm-layer');
    await user.click(within(confirm).getByRole('button', { name: '取消' }));
    await waitFor(() => expect(screen.queryByTestId('confirm-layer')).not.toBeInTheDocument());
    expect(harness.calls.create).not.toHaveBeenCalled();
    expect(harness.calls.patch).not.toHaveBeenCalled();
  });

  it('合同工显示并要求合同到期日，切回非合同工后清空', async () => {
    const harness = installFetch();
    const user = userEvent.setup();
    await renderAt('/employees/new');
    await fillValidCreate(user);

    await selectOption('用工类型', '合同工');
    expect(await screen.findByLabelText('合同到期日')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText('合同工必须填写合同到期日。')).toBeInTheDocument();
    expect(harness.calls.create).not.toHaveBeenCalled();

    enterDate('合同到期日', '2027-12-31');
    expect(screen.queryByTestId('confirm-layer')).not.toBeInTheDocument();
    await selectOption('用工类型', '全职');
    expect(screen.queryByLabelText('合同到期日')).not.toBeInTheDocument();
  });

  it('确认后表单被锁定，提交使用同一冻结快照', async () => {
    installFetch();
    const user = userEvent.setup();
    await renderAt('/employees/new');
    await fillValidCreate(user);

    await user.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByTestId('confirm-layer');
    expect(screen.getByLabelText('姓名')).toBeDisabled();
    expect(screen.getByLabelText('部门')).toBeDisabled();
  });

  it('确认按钮快速触发两次仍只发送一次写请求', async () => {
    let resolveCreate!: (detail: EmployeeDetail) => void;
    const createGate = new Promise<EmployeeDetail>((resolve) => {
      resolveCreate = resolve;
    });
    const harness = installFetch({ create: () => createGate });
    const user = userEvent.setup();
    await renderAt('/employees/new');
    await fillValidCreate(user);
    await user.click(screen.getByRole('button', { name: '保存' }));
    const confirmButton = within(await screen.findByTestId('confirm-layer')).getByRole('button', { name: '确认提交' });

    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);
    expect(harness.calls.create).toHaveBeenCalledTimes(1);
    resolveCreate(createdEmployee);
    expect(await screen.findByTestId('operation-success')).toHaveTextContent('E1013');
    expect(harness.calls.create).toHaveBeenCalledTimes(1);
  });

  it('写入成功但首次回读失败时只重试 GET，不重复 POST', async () => {
    const harness = installFetch({
      detail: (_employeeId, call) =>
        call === 1
          ? { error: { code: 'TEMPORARY_READ_ERROR', message: '暂时无法读取' }, status: 503 }
          : createdEmployee,
    });
    const user = userEvent.setup();
    await renderAt('/employees/new');
    await fillValidCreate(user);
    await user.click(screen.getByRole('button', { name: '保存' }));
    await user.click(within(await screen.findByTestId('confirm-layer')).getByRole('button', { name: '确认提交' }));

    expect(await screen.findByText(/创建已提交，但回读最新状态失败/)).toBeInTheDocument();
    expect(harness.calls.create).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: '重试读取' }));
    expect(await screen.findByTestId('operation-success')).toHaveTextContent('E1013');
    expect(harness.calls.create).toHaveBeenCalledTimes(1);
    expect(harness.calls.detail).toHaveBeenCalledTimes(2);
  });

  it('409 后重新获取最新详情并更新版本', async () => {
    let detailCall = 0;
    const harness = installFetch({
      detail: () => {
        detailCall += 1;
        return detailCall === 1 ? emp005 : { ...emp005, version: 2, officeId: 'office-remote', officeName: '远程办公' };
      },
      patch: () => ({
        error: {
          code: 'VERSION_CONFLICT',
          message: 'Version conflict',
          details: { employeeId: 'emp-005', expectedVersion: 1, currentVersion: 2 },
        },
        status: 409,
      }),
    });
    const user = userEvent.setup();
    await renderAt('/employees/emp-005/edit');
    await selectOption('办公地点', '广州办公室（广州）');
    await user.click(screen.getByRole('button', { name: '保存' }));
    await user.click(within(await screen.findByTestId('confirm-layer')).getByRole('button', { name: '确认提交' }));

    expect(await screen.findByText('记录已被其他操作更新，请刷新后重试。')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '重新获取' }));
    expect(await screen.findByText('版本：2')).toBeInTheDocument();
    expect(screen.getByLabelText('办公地点').closest('.ant-select')).toHaveTextContent('远程办公（Remote）');
    expect(harness.calls.patch).toHaveBeenCalledTimes(1);
  });

  it('员工切换后忽略前一员工迟到的写入结果', async () => {
    let resolvePatch!: (detail: EmployeeDetail) => void;
    const patchGate = new Promise<EmployeeDetail>((resolve) => {
      resolvePatch = resolve;
    });
    const harness = installFetch({
      detail: (employeeId) => (employeeId === 'emp-005' ? emp005 : employee({
        employeeId: 'emp-009',
        employeeNo: 'E1009',
        departmentId: 'dept-ops',
        departmentName: '运营部',
        positionId: 'pos-ops-quality',
        positionName: '质量专员',
      })),
      patch: () => patchGate,
    });
    const user = userEvent.setup();
    await renderAt('/employees/emp-005/edit');
    await selectOption('办公地点', '广州办公室（广州）');
    await user.click(screen.getByRole('button', { name: '保存' }));
    await user.click(within(await screen.findByTestId('confirm-layer')).getByRole('button', { name: '确认提交' }));
    await waitFor(() => expect(harness.calls.patch).toHaveBeenCalledTimes(1));

    act(() => navigate('/employees/emp-009/edit'));
    expect(await screen.findByText('员工编号：E1009')).toBeInTheDocument();
    resolvePatch({ ...emp005, officeId: 'office-guangzhou', version: 2 });
    await waitFor(() => expect(screen.getByText('员工编号：E1009')).toBeInTheDocument());
    expect(window.location.pathname).toBe('/employees/emp-009/edit');
  });
});
