import type {
  EmployeeDetail,
  EmployeePatchChanges,
  EmploymentType,
} from '../../types/models';
import { employmentTypeLabel } from './labels';

export interface EditableFieldsSnapshot {
  departmentId: string;
  positionId: string;
  officeId: string;
  employmentType: EmploymentType;
  contractEndDate: string | null;
}

export function snapshotEditableFields(detail: EmployeeDetail): EditableFieldsSnapshot {
  return {
    departmentId: detail.departmentId,
    positionId: detail.positionId,
    officeId: detail.officeId,
    employmentType: detail.employmentType,
    contractEndDate: detail.contractEndDate,
  };
}

export interface NameResolver {
  department: (departmentId: string) => string;
  position: (positionId: string) => string;
  office: (officeId: string) => string;
}

export interface FieldDiff {
  field: keyof EditableFieldsSnapshot;
  label: string;
  before: string;
  after: string;
}

const FIELD_LABELS: Record<keyof EditableFieldsSnapshot, string> = {
  departmentId: '部门',
  positionId: '岗位',
  officeId: '办公地点',
  employmentType: '用工类型',
  contractEndDate: '合同到期日',
};

function dateLabel(value: string | null): string {
  return value === null || value === '' ? '无' : value;
}

/**
 * 计算从原始快照到当前表单的差异（仅可编辑字段、仅实际变化）。
 * 同输入永远返回相同结果，字段顺序固定，保证确定性。
 */
export function computeFieldDiffs(
  original: EditableFieldsSnapshot,
  current: EditableFieldsSnapshot,
  resolve: NameResolver,
): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  const values: readonly (keyof EditableFieldsSnapshot)[] = [
    'departmentId',
    'positionId',
    'officeId',
    'employmentType',
    'contractEndDate',
  ];
  for (const field of values) {
    const before = original[field];
    const after = current[field];
    if (before === after) {
      continue;
    }
    diffs.push({
      field,
      label: FIELD_LABELS[field],
      before: humanReadable(field, before, resolve),
      after: humanReadable(field, after, resolve),
    });
  }
  return diffs;
}

function humanReadable(
  field: keyof EditableFieldsSnapshot,
  raw: unknown,
  resolve: NameResolver,
): string {
  switch (field) {
    case 'departmentId':
      return resolve.department(String(raw));
    case 'positionId':
      return resolve.position(String(raw));
    case 'officeId':
      return resolve.office(String(raw));
    case 'employmentType':
      return employmentTypeLabel(raw as EmploymentType);
    case 'contractEndDate':
      return dateLabel(raw as string | null);
  }
}

export function referenceNameResolver(
  detail: EmployeeDetail,
  departments: { departmentId: string; name: string }[],
  positions: { positionId: string; name: string }[],
  offices: { officeId: string; name: string }[],
): NameResolver {
  const deptMap = new Map(departments.map((d) => [d.departmentId, d.name]));
  const posMap = new Map(positions.map((p) => [p.positionId, p.name]));
  const officeMap = new Map(offices.map((o) => [o.officeId, o.name]));
  return {
    department: (departmentId) =>
      deptMap.get(departmentId) ?? (departmentId === detail.departmentId ? detail.departmentName : departmentId),
    position: (positionId) =>
      posMap.get(positionId) ?? (positionId === detail.positionId ? detail.positionName : positionId),
    office: (officeId) =>
      officeMap.get(officeId) ?? (officeId === detail.officeId ? detail.officeName : officeId),
  };
}

export function buildChangesDiffs(
  original: EditableFieldsSnapshot,
  current: EditableFieldsSnapshot,
  resolve: NameResolver,
): { changes: EmployeePatchChanges; diffs: FieldDiff[] } {
  const diffs = computeFieldDiffs(original, current, resolve);
  const changes: EmployeePatchChanges = {};
  for (const diff of diffs) {
    const value = current[diff.field];
    if (typeof value === 'string' || value === null) {
      (changes as Record<string, string | null>)[diff.field] = value;
    }
  }
  return { changes, diffs };
}
