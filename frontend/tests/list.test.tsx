import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { departments, offices, emp005, emp009 } from './fixtures';

function json(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => payload,
  } as Response;
}

/**
 * 只 mock 列表与参考数据；详情/岗位不在此文件中使用（列表页不打开弹窗）。
 * fetchMatcher 允许按 URL 定制响应，用于防旧响应测试。
 */
function installListFetch(opts: {
  items?: typeof emp005[];
  total?: number;
  listError?: { code: string; message: string };
  listMatcher?: (path: string) => Response | undefined;
} = {}) {
  const items = opts.items ?? [emp005];
  const total = opts.total ?? items.length;
  const listCalls: string[] = [];

  const fetchMock = vi.fn(async (url: URL | string) => {
    const path = String(url);
    if (opts.listMatcher) {
      const custom = opts.listMatcher(path);
      if (custom !== undefined) {
        return custom;
      }
    }
    if (path.includes('/departments')) {
      return json({ data: { items: departments } });
    }
    if (path.includes('/offices')) {
      return json({ data: { items: offices } });
    }
    if (path.includes('/employees')) {
      listCalls.push(path);
      if (opts.listError) {
        return json({ error: opts.listError }, 400);
      }
      return json({ data: { items, page: 1, pageSize: 20, total } });
    }
    throw new Error(`Unexpected fetch: ${path}`);
  });

  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return { listCalls, fetchMock };
}

describe('App 列表页', { timeout: 15000 }, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('加载态、就绪态与表格数据（§12 三态）', async () => {
    const { listCalls } = installListFetch();
    render(<App />);
    // 初始为加载中
    expect(screen.getByText('正在加载员工列表…')).toBeInTheDocument();
    await screen.findByText('前端工程师');
    expect(screen.getByText('陈晨')).toBeInTheDocument();
    expect(screen.getByText('E1005')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '员工列表' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^新建员工$/ })).toHaveAttribute(
      'data-testid',
      'create-employee-button',
    );
    expect(screen.getByTestId('employee-row-emp-005')).toHaveTextContent('在职');
    expect(listCalls.length).toBeGreaterThanOrEqual(1);
  });

  it('关键词查询：请求携带 keyword（8.2）', async () => {
    const { listCalls } = installListFetch();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('前端工程师');
    await user.type(screen.getByLabelText('关键词'), '陈晨');
    await user.click(screen.getByRole('button', { name: '查询' }));
    await waitFor(() => {
      const last = listCalls[listCalls.length - 1];
      expect(last).toContain('keyword=%E9%99%88%E6%99%A8');
      expect(last).toContain('page=1');
    });
  });

  it('日期筛选：DatePicker 以 YYYY-MM-DD 请求起止边界（8.2）', async () => {
    const { listCalls } = installListFetch();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('前端工程师');

    const initialRequestCount = listCalls.length;
    const from = screen.getByLabelText('入职日期起');
    await user.click(from);
    await user.type(from, '2024-01-01');
    await user.keyboard('{Enter}');

    const to = screen.getByLabelText('入职日期止');
    await user.click(to);
    await user.type(to, '2024-12-31');
    await user.keyboard('{Enter}');
    expect(listCalls).toHaveLength(initialRequestCount);

    await user.click(screen.getByRole('button', { name: '查询' }));
    await waitFor(() => {
      const last = listCalls[listCalls.length - 1];
      expect(last).toContain('hireDateFrom=2024-01-01');
      expect(last).toContain('hireDateTo=2024-12-31');
    });
  });

  it('部门和状态 Select 参与查询，清空后恢复默认条件（8.2）', async () => {
    const { listCalls } = installListFetch();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('前端工程师');

    await user.click(screen.getByLabelText('部门'));
    await user.click(await screen.findByText('运营部'));
    await user.click(screen.getByLabelText('在职状态'));
    await user.click(await screen.findByText('请假'));
    await user.click(screen.getByRole('button', { name: '查询' }));

    await waitFor(() => {
      const last = listCalls[listCalls.length - 1];
      expect(last).toContain('departmentId=dept-ops');
      expect(last).toContain('status=ON_LEAVE');
    });

    await user.click(screen.getByRole('button', { name: '清空' }));
    await waitFor(() => {
      const last = listCalls[listCalls.length - 1];
      expect(last).not.toContain('departmentId=');
      expect(last).not.toContain('status=');
    });
  });

  it('清空恢复默认条件并重新加载第一页（8.2）', async () => {
    const { listCalls } = installListFetch();
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('前端工程师');
    await user.type(screen.getByLabelText('关键词'), '陈晨');
    await user.click(screen.getByRole('button', { name: '查询' }));
    await waitFor(() => expect(listCalls.length).toBeGreaterThanOrEqual(2));
    await user.click(screen.getByRole('button', { name: '清空' }));
    await waitFor(() => {
      const last = listCalls[listCalls.length - 1];
      expect(last).toContain('page=1');
      expect(last).not.toContain('keyword=');
    });
  });

  it('更改筛选条件查询回到第一页（8.2）', async () => {
    // 走一次分页后改条件：模拟 total 使超过一页
    const { listCalls } = installListFetch({ items: [emp005], total: 25 });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('前端工程师');
    const pagination = screen.getByLabelText('分页');
    expect(pagination.textContent).toContain('第 1');
    expect(pagination.textContent).toContain('2 页');
    await user.click(screen.getByRole('button', { name: '下一页' }));
    await waitFor(() => expect(listCalls[listCalls.length - 1]).toContain('page=2'));
    // 改关键词再查询
    await user.type(screen.getByLabelText('关键词'), '陈');
    await user.click(screen.getByRole('button', { name: '查询' }));
    await waitFor(() => expect(listCalls[listCalls.length - 1]).toContain('page=1'));
  });

  it('空结果展示空态（8.2 三态）', async () => {
    installListFetch({ items: [], total: 0 });
    render(<App />);
    await screen.findByText(/没有符合条件的员工/);
    const pagination = screen.getByLabelText('分页');
    expect(pagination.textContent).toContain('共');
    expect(pagination.textContent).toContain('0');
  });

  it('错误态展示可重试错误信息（8.2 三态）', async () => {
    const { listCalls } = installListFetch({ listError: { code: 'INVALID_REQUEST', message: '查询参数无效' } });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole('alert');
    expect(screen.getByRole('alert')).toHaveTextContent('查询参数无效');
    await user.click(screen.getByRole('button', { name: '重试' }));
    await waitFor(() => expect(listCalls.length).toBeGreaterThanOrEqual(2));
  });

  it('快速查询时旧响应不覆盖新条件结果（8.2 防旧响应）', async () => {
    // 第一次查询（张）慢返回旧数据；第二次查询（陈）快返回新数据
    const installed = installListFetch({ items: [emp005] });
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText('前端工程师');

    // 覆写每次 /employees 请求：按 keyword 分派
    installed.fetchMock.mockImplementation(async (url: URL | string) => {
      const path = String(url);
      if (path.includes('/departments')) {
        return json({ data: { items: departments } });
      }
      if (path.includes('/offices')) {
        return json({ data: { items: offices } });
      }
      if (path.includes('/employees')) {
        if (path.includes('keyword=%E5%BC%B5')) {
          // 旧条件（张）：延迟后返回 emp009
          await new Promise((r) => setTimeout(r, 80));
          return json({ data: { items: [emp009], page: 1, pageSize: 20, total: 1 } });
        }
        return json({ data: { items: [emp005], page: 1, pageSize: 20, total: 1 } });
      }
      throw new Error(`Unexpected fetch: ${path}`);
    });

    await user.type(screen.getByLabelText('关键词'), '张');
    await user.click(screen.getByRole('button', { name: '查询' }));
    // 立刻改条件再查
    const input = screen.getByLabelText('关键词');
    await user.clear(input);
    await user.type(input, '陈');
    await user.click(screen.getByRole('button', { name: '查询' }));

    // 等待慢请求结束
    await new Promise((r) => setTimeout(r, 150));
    // 列表应展示新条件（emp005）：前端工程师可见，质量专员（旧）不可见
    expect(screen.getByText('前端工程师')).toBeInTheDocument();
    expect(screen.queryByText('质量专员')).toBeNull();
  });
});
