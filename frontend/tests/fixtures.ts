import type { EmployeeDetail, Department, Position, Office } from '../src/types/models';

export const departments: Department[] = [
  { departmentId: 'dept-eng', name: '工程部', active: true },
  { departmentId: 'dept-ops', name: '运营部', active: true },
  { departmentId: 'dept-fin', name: '财务部', active: true },
];

export const offices: Office[] = [
  { officeId: 'office-guangzhou', name: '广州办公室', city: '广州', active: true },
  { officeId: 'office-shenzhen', name: '深圳办公室', city: '深圳', active: true },
  { officeId: 'office-remote', name: '远程办公', city: 'Remote', active: true },
];

export function positionsFor(departmentId: string): Position[] {
  switch (departmentId) {
    case 'dept-eng':
      return [
        { positionId: 'pos-eng-backend', departmentId, name: '后端工程师', active: true },
        { positionId: 'pos-eng-frontend', departmentId, name: '前端工程师', active: true },
      ];
    case 'dept-ops':
      return [
        { positionId: 'pos-ops-dispatcher', departmentId, name: '调度专员', active: true },
        { positionId: 'pos-ops-quality', departmentId, name: '质量专员', active: true },
      ];
    case 'dept-fin':
      return [
        { positionId: 'pos-fin-accountant', departmentId, name: '会计', active: true },
        { positionId: 'pos-fin-analyst', departmentId, name: '财务分析师', active: true },
      ];
    default:
      return [];
  }
}

export function employee(
  overrides: Partial<EmployeeDetail> = {},
): EmployeeDetail {
  const base: EmployeeDetail = {
    employeeId: 'emp-001',
    employeeNo: 'E1001',
    name: '林嘉怡',
    departmentId: 'dept-eng',
    departmentName: '工程部',
    positionId: 'pos-eng-backend',
    positionName: '后端工程师',
    officeId: 'office-shenzhen',
    officeName: '深圳办公室',
    status: 'ACTIVE',
    employmentType: 'FULL_TIME',
    contractEndDate: null,
    hireDate: '2023-03-06',
    version: 1,
    updatedAt: '2026-09-13T00:00:00Z',
  };
  return { ...base, ...overrides };
}

export const emp005 = employee({
  employeeId: 'emp-005',
  employeeNo: 'E1005',
  name: '陈晨',
  departmentId: 'dept-eng',
  departmentName: '工程部',
  positionId: 'pos-eng-frontend',
  positionName: '前端工程师',
  officeId: 'office-shenzhen',
  officeName: '深圳办公室',
  status: 'ACTIVE',
  employmentType: 'FULL_TIME',
  contractEndDate: null,
  hireDate: '2024-04-15',
  version: 1,
  updatedAt: '2026-09-13T00:00:00Z',
});

export const emp009 = employee({
  employeeId: 'emp-009',
  employeeNo: 'E1009',
  name: '陈晨',
  departmentId: 'dept-ops',
  departmentName: '运营部',
  positionId: 'pos-ops-quality',
  positionName: '质量专员',
  officeId: 'office-guangzhou',
  officeName: '广州办公室',
  status: 'ACTIVE',
  employmentType: 'CONTRACTOR',
  contractEndDate: '2027-12-31',
  hireDate: '2025-05-12',
  version: 3,
  updatedAt: '2026-09-13T00:00:00Z',
});