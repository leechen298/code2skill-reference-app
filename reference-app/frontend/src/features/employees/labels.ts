import type { EmployeeStatus, EmploymentType } from '../../types/models';

export function statusLabel(status: EmployeeStatus): string {
  return STATUS_OPTIONS.find((item) => item.value === status)?.label ?? status;
}

export function employmentTypeLabel(type: EmploymentType): string {
  return EMPLOYMENT_TYPE_OPTIONS.find((item) => item.value === type)?.label ?? type;
}

export const STATUS_OPTIONS: { value: EmployeeStatus; label: string }[] = [
  { value: 'ACTIVE', label: '在职' },
  { value: 'ON_LEAVE', label: '请假' },
  { value: 'INACTIVE', label: '离职' },
];

export const EMPLOYMENT_TYPE_OPTIONS: { value: EmploymentType; label: string }[] = [
  { value: 'FULL_TIME', label: '全职' },
  { value: 'PART_TIME', label: '兼职' },
  { value: 'CONTRACTOR', label: '合同工' },
];
