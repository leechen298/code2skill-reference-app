export type EmployeeStatus = 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACTOR';

export interface EmployeeListItem {
  employeeId: string;
  employeeNo: string;
  name: string;
  departmentId: string;
  departmentName: string;
  positionId: string;
  positionName: string;
  officeId: string;
  officeName: string;
  status: EmployeeStatus;
  employmentType: EmploymentType;
  contractEndDate: string | null;
  hireDate: string;
  version: number;
  updatedAt: string;
}

export type EmployeeDetail = EmployeeListItem;

export interface EmployeeListParams {
  keyword?: string;
  departmentId?: string;
  status?: EmployeeStatus;
  hireDateFrom?: string;
  hireDateTo?: string;
  page: number;
  pageSize: number;
}

export interface EmployeeListResult {
  items: EmployeeListItem[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Department {
  departmentId: string;
  name: string;
  active: boolean;
}

export interface Position {
  positionId: string;
  departmentId: string;
  name: string;
  active: boolean;
}

export interface Office {
  officeId: string;
  name: string;
  city: string;
  active: boolean;
}

export interface ListResult<T> {
  items: T[];
}

export interface EmployeePatchChanges {
  departmentId?: string;
  positionId?: string;
  officeId?: string;
  employmentType?: EmploymentType;
  contractEndDate?: string | null;
}

export interface EmployeePatchRequest {
  expectedVersion: number;
  changes: EmployeePatchChanges;
}

export interface EmployeeCreateRequest {
  name: string;
  hireDate: string;
  departmentId: string;
  positionId: string;
  officeId: string;
  employmentType: EmploymentType;
  contractEndDate?: string;
}

export type EmployeePatchChangesKeys = keyof EmployeePatchChanges;
