import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  buildEmployeeQuery,
  getEmployeeList,
  getEmployeeDetail,
  createEmployee,
  patchEmployee,
} from '../src/api/employees';
import { ApiError } from '../src/api/client';
import type { EmployeeListParams } from '../src/types/models';

function mockFetchOk(data: unknown, status = 200) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ data }),
  } as Response);
}

function mockFetchError(error: { code: string; message: string; details?: Record<string, unknown> }, status = 400) {
  return vi.fn().mockResolvedValue({
    ok: false,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ error: error }),
  } as Response);
}

describe('buildEmployeeQuery', () => {
  it('拼接全部条件并按升序页码参数', () => {
    const params: EmployeeListParams = {
      keyword: '陈',
      departmentId: 'dept-eng',
      status: 'ACTIVE',
      hireDateFrom: '2024-01-01',
      hireDateTo: '2024-12-31',
      page: 3,
      pageSize: 20,
    };
    expect(buildEmployeeQuery(params)).toContain('keyword=%E9%99%88');
    expect(buildEmployeeQuery(params)).toContain('departmentId=dept-eng');
    expect(buildEmployeeQuery(params)).toContain('status=ACTIVE');
    expect(buildEmployeeQuery(params)).toContain('hireDateFrom=2024-01-01');
    expect(buildEmployeeQuery(params)).toContain('hireDateTo=2024-12-31');
    expect(buildEmployeeQuery(params)).toContain('page=3');
    expect(buildEmployeeQuery(params)).toContain('pageSize=20');
  });

  it('忽略空值条件', () => {
    const params: EmployeeListParams = { page: 1, pageSize: 20 };
    expect(buildEmployeeQuery(params)).toBe('?page=1&pageSize=20');
  });

  it('keyword 去除首尾空格', () => {
    const params: EmployeeListParams = { keyword: '  陈晨  ', page: 1, pageSize: 20 };
    expect(buildEmployeeQuery(params)).toContain('keyword=%E9%99%88%E6%99%A8');
    expect(buildEmployeeQuery(params)).not.toContain('+');
  });
});

describe('api client', () => {
  let originalFetch: typeof globalThis.fetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
  });

  it('getEmployeeList 解包 data 并传 base url', async () => {
    globalThis.fetch = mockFetchOk({
      items: [{ employeeId: 'emp-005' }],
      page: 1,
      pageSize: 20,
      total: 1,
    }) as typeof fetch;
    const result = await getEmployeeList({ page: 1, pageSize: 20 });
    expect(result.total).toBe(1);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('getEmployeeDetail 使用传入的 employeeId，不写死 seed ID', async () => {
    globalThis.fetch = mockFetchOk({ employeeId: 'emp-009' });
    const result = await getEmployeeDetail('emp-009');
    expect(result.employeeId).toBe('emp-009');
    const url = vi.mocked(globalThis.fetch).mock.calls[0][0] as string;
    expect(url).toContain('/employees/emp-009');
  });

  it('patchEmployee 以 PATCH 方法、JSON body 提交 expectedVersion 与 changes', async () => {
    globalThis.fetch = mockFetchOk({ employeeId: 'emp-005', version: 2 });
    const result = await patchEmployee('emp-005', {
      expectedVersion: 1,
      changes: { departmentId: 'dept-ops', positionId: 'pos-ops-dispatcher' },
    });
    expect(result.version).toBe(2);
    const call = vi.mocked(globalThis.fetch).mock.calls[0];
    const [url, init] = call as [string, RequestInit];
    expect(url).toContain('/employees/emp-005');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual({
      expectedVersion: 1,
      changes: { departmentId: 'dept-ops', positionId: 'pos-ops-dispatcher' },
    });
  });

  it('createEmployee 以 POST 方法提交 flat 创建字段', async () => {
    globalThis.fetch = mockFetchOk({ employeeId: 'emp-013', employeeNo: 'E1013', version: 1 });
    await createEmployee({
      name: '测试员工',
      hireDate: '2026-11-24',
      departmentId: 'dept-eng',
      positionId: 'pos-eng-backend',
      officeId: 'office-shenzhen',
      employmentType: 'FULL_TIME',
    });
    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/employees$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      name: '测试员工',
      hireDate: '2026-11-24',
      departmentId: 'dept-eng',
      positionId: 'pos-eng-backend',
      officeId: 'office-shenzhen',
      employmentType: 'FULL_TIME',
    });
  });

  it('错误响应映射为 ApiError，保留状态码、code 与 details', async () => {
    globalThis.fetch = mockFetchError(
      {
        code: 'POSITION_NOT_IN_DEPARTMENT',
        message: 'The selected position does not belong to the selected department.',
        details: { departmentId: 'dept-ops', positionId: 'pos-eng-backend' },
      },
      422,
    ) as typeof fetch;
    const err = await getEmployeeList({ page: 1, pageSize: 20 }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(422);
    expect((err as ApiError).code).toBe('POSITION_NOT_IN_DEPARTMENT');
    expect((err as ApiError).details).toMatchObject({
      departmentId: 'dept-ops',
      positionId: 'pos-eng-backend',
    });
  });

  it('网络失败映射为 NETWORK_ERROR ApiError', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) as typeof fetch;
    const err = await getEmployeeList({ page: 1, pageSize: 20 }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('NETWORK_ERROR');
  });
});
