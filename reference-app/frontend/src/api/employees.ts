import { apiRequest, ApiError } from './client';
import type {
  EmployeeDetail,
  EmployeeListParams,
  EmployeeListResult,
  EmployeePatchRequest,
  EmployeePatchChanges,
  EmployeeCreateRequest,
  Department,
  Position,
  Office,
  ListResult,
} from '../types/models';

const EMPLOYEES_PATH = '/employees';
const DEPARTMENTS_PATH = '/departments';
const OFFICES_PATH = '/offices';

export function buildEmployeeQuery(params: EmployeeListParams): string {
  const url = new URLSearchParams();
  const keyword = params.keyword?.trim();
  if (keyword !== undefined && keyword !== '') {
    url.set('keyword', keyword);
  }
  if (params.departmentId !== undefined && params.departmentId !== '') {
    url.set('departmentId', params.departmentId);
  }
  if (params.status !== undefined) {
    url.set('status', params.status);
  }
  if (params.hireDateFrom !== undefined && params.hireDateFrom !== '') {
    url.set('hireDateFrom', params.hireDateFrom);
  }
  if (params.hireDateTo !== undefined && params.hireDateTo !== '') {
    url.set('hireDateTo', params.hireDateTo);
  }
  url.set('page', String(params.page));
  url.set('pageSize', String(params.pageSize));
  const qs = url.toString();
  return qs === '' ? '' : `?${qs}`;
}

export function getEmployeeList(params: EmployeeListParams): Promise<EmployeeListResult> {
  return apiRequest<EmployeeListResult>(`${EMPLOYEES_PATH}${buildEmployeeQuery(params)}`);
}

export function getEmployeeDetail(employeeId: string): Promise<EmployeeDetail> {
  return apiRequest<EmployeeDetail>(`${EMPLOYEES_PATH}/${encodeURIComponent(employeeId)}`);
}

export function createEmployee(request: EmployeeCreateRequest): Promise<EmployeeDetail> {
  return apiRequest<EmployeeDetail>(EMPLOYEES_PATH, {
    method: 'POST',
    body: request as unknown as Record<string, unknown>,
  });
}

export function patchEmployee(employeeId: string, request: EmployeePatchRequest): Promise<EmployeeDetail> {
  return apiRequest<EmployeeDetail>(`${EMPLOYEES_PATH}/${encodeURIComponent(employeeId)}`, {
    method: 'PATCH',
    body: request as unknown as Record<string, unknown>,
  });
}

export function getDepartments(): Promise<Department[]> {
  return apiRequest<ListResult<Department>>(DEPARTMENTS_PATH).then((result) => result.items);
}

export function getPositions(departmentId: string): Promise<Position[]> {
  return apiRequest<ListResult<Position>>(
    `${DEPARTMENTS_PATH}/${encodeURIComponent(departmentId)}/positions`,
  ).then((result) => result.items);
}

export function getOffices(): Promise<Office[]> {
  return apiRequest<ListResult<Office>>(OFFICES_PATH).then((result) => result.items);
}

export type { EmployeePatchChanges };
export { ApiError };
export type { EmployeeDetail };
