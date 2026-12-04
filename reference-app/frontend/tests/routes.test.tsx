import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { departments, offices } from './fixtures';

function response(data: unknown): Response {
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data }),
  } as Response;
}

function installFetch() {
  globalThis.fetch = vi.fn(async (rawUrl: URL | string) => {
    const url = new URL(String(rawUrl));
    if (url.pathname === '/departments') return response({ items: departments });
    if (url.pathname === '/offices') return response({ items: offices });
    if (url.pathname === '/employees') return response({ items: [], page: 1, pageSize: 20, total: 0 });
    throw new Error(`Unexpected request: ${url.pathname}`);
  }) as typeof fetch;
}

describe('员工维护路由', () => {
  it('直接访问 /employees/new 展示独立新建表单', async () => {
    installFetch();
    window.history.replaceState({}, '', '/employees/new');
    render(<App />);

    expect(await screen.findByTestId('employee-form-page')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '新建员工' })).toBeInTheDocument();
  });

  it('列表、新建页支持浏览器后退与前进', async () => {
    installFetch();
    const user = userEvent.setup();
    window.history.replaceState({}, '', '/employees');
    render(<App />);
    await screen.findByTestId('employee-list-page');

    await user.click(screen.getByTestId('create-employee-button'));
    await screen.findByTestId('employee-form-page');
    expect(window.location.pathname).toBe('/employees/new');

    window.history.back();
    await waitFor(() => expect(window.location.pathname).toBe('/employees'));
    await screen.findByTestId('employee-list-page');

    window.history.forward();
    await waitFor(() => expect(window.location.pathname).toBe('/employees/new'));
    await screen.findByTestId('employee-form-page');
  });
});
