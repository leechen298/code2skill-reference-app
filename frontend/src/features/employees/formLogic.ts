import type {
  Department,
  EmployeeCreateRequest,
  EmployeeDetail,
  Office,
  Position,
} from '../../types/models';
import type { EditableFieldsSnapshot } from './editLogic';
import { employmentTypeLabel } from './labels';

export interface EmployeeFormValues extends EditableFieldsSnapshot {
  name: string;
  hireDate: string;
}

export interface FormError {
  field: keyof EmployeeFormValues;
  message: string;
}

export interface ConfirmationRow {
  field: keyof EmployeeFormValues;
  label: string;
  before: string;
  after: string;
}

export const EMPTY_CREATE_FORM: EmployeeFormValues = {
  name: '',
  hireDate: '',
  departmentId: '',
  positionId: '',
  officeId: '',
  employmentType: 'FULL_TIME',
  contractEndDate: null,
};

export function detailToForm(detail: EmployeeDetail): EmployeeFormValues {
  return {
    name: detail.name,
    hireDate: detail.hireDate,
    departmentId: detail.departmentId,
    positionId: detail.positionId,
    officeId: detail.officeId,
    employmentType: detail.employmentType,
    contractEndDate: detail.contractEndDate,
  };
}

export function validateEmployeeForm(
  form: EmployeeFormValues,
  departments: Department[],
  positions: Position[],
  offices: Office[],
  current: EmployeeDetail | null,
): FormError[] {
  const errors: FormError[] = [];
  if (form.name.trim() === '') {
    errors.push({ field: 'name', message: '请填写姓名。' });
  }
  if (form.hireDate === '') {
    errors.push({ field: 'hireDate', message: '请选择入职日期。' });
  }

  const selectedDepartment = departments.find((item) => item.departmentId === form.departmentId);
  if (form.departmentId === '') {
    errors.push({ field: 'departmentId', message: '请选择部门。' });
  } else if (selectedDepartment === undefined) {
    errors.push({ field: 'departmentId', message: '所选部门不存在，请重新选择。' });
  } else if (!selectedDepartment.active && current?.departmentId !== form.departmentId) {
    errors.push({ field: 'departmentId', message: '所选部门已停用，请选择其他部门。' });
  }

  const selectedPosition = positions.find((item) => item.positionId === form.positionId);
  if (form.positionId === '') {
    errors.push({ field: 'positionId', message: '请选择岗位。' });
  } else if (selectedPosition === undefined || selectedPosition.departmentId !== form.departmentId) {
    errors.push({ field: 'positionId', message: '所选岗位不属于当前部门，请重新选择。' });
  } else if (!selectedPosition.active && current?.positionId !== form.positionId) {
    errors.push({ field: 'positionId', message: '所选岗位已停用，请选择其他岗位。' });
  }

  const selectedOffice = offices.find((item) => item.officeId === form.officeId);
  if (form.officeId === '') {
    errors.push({ field: 'officeId', message: '请选择办公地点。' });
  } else if (selectedOffice === undefined) {
    errors.push({ field: 'officeId', message: '所选办公地点不存在，请重新选择。' });
  } else if (!selectedOffice.active && current?.officeId !== form.officeId) {
    errors.push({ field: 'officeId', message: '所选办公地点已停用，请选择其他地点。' });
  }

  if (form.employmentType === 'CONTRACTOR') {
    if (form.contractEndDate === null || form.contractEndDate === '') {
      errors.push({ field: 'contractEndDate', message: '合同工必须填写合同到期日。' });
    }
  } else if (form.contractEndDate !== null && form.contractEndDate !== '') {
    errors.push({ field: 'contractEndDate', message: '非合同工不能填写合同到期日。' });
  }
  return errors;
}

export function buildCreateRequest(form: EmployeeFormValues): EmployeeCreateRequest {
  const base: EmployeeCreateRequest = {
    name: form.name.trim(),
    hireDate: form.hireDate,
    departmentId: form.departmentId,
    positionId: form.positionId,
    officeId: form.officeId,
    employmentType: form.employmentType,
  };
  if (form.employmentType === 'CONTRACTOR' && form.contractEndDate !== null) {
    base.contractEndDate = form.contractEndDate;
  }
  return base;
}

function lookupName<T>(items: T[], id: string, getId: (item: T) => string, getName: (item: T) => string): string {
  const found = items.find((item) => getId(item) === id);
  return found === undefined ? id : getName(found);
}

export function buildCreateConfirmationRows(
  form: EmployeeFormValues,
  departments: Department[],
  positions: Position[],
  offices: Office[],
): ConfirmationRow[] {
  const values: Array<[keyof EmployeeFormValues, string, string]> = [
    ['name', '姓名', form.name.trim()],
    ['hireDate', '入职日期', form.hireDate],
    [
      'departmentId',
      '部门',
      lookupName(departments, form.departmentId, (item) => item.departmentId, (item) => item.name),
    ],
    [
      'positionId',
      '岗位',
      lookupName(positions, form.positionId, (item) => item.positionId, (item) => item.name),
    ],
    [
      'officeId',
      '办公地点',
      lookupName(offices, form.officeId, (item) => item.officeId, (item) => item.name),
    ],
    ['employmentType', '用工类型', employmentTypeLabel(form.employmentType)],
  ];
  if (form.employmentType === 'CONTRACTOR') {
    values.push(['contractEndDate', '合同到期日', form.contractEndDate ?? '']);
  }
  return values.map(([field, label, after]) => ({ field, label, before: '未设置', after }));
}
