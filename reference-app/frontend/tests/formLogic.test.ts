import { describe, expect, it } from 'vitest';
import {
  buildCreateRequest,
  detailToForm,
  validateEmployeeForm,
  type EmployeeFormValues,
} from '../src/features/employees/formLogic';
import { departments, emp005, offices, positionsFor } from './fixtures';

const validForm: EmployeeFormValues = detailToForm(emp005);

describe('formLogic', () => {
  it('创建请求为 flat 字段且非合同工不发送 contractEndDate', () => {
    expect(buildCreateRequest({ ...validForm, name: '  测试员工  ', hireDate: '2026-11-24' })).toEqual({
      name: '测试员工',
      hireDate: '2026-11-24',
      departmentId: 'dept-eng',
      positionId: 'pos-eng-frontend',
      officeId: 'office-shenzhen',
      employmentType: 'FULL_TIME',
    });
  });

  it('合同工缺到期日被阻止', () => {
    const errors = validateEmployeeForm(
      { ...validForm, employmentType: 'CONTRACTOR', contractEndDate: null },
      departments,
      positionsFor('dept-eng'),
      offices,
      null,
    );
    expect(errors.some((error) => error.field === 'contractEndDate')).toBe(true);
  });

  it('岗位必须属于表单部门', () => {
    const errors = validateEmployeeForm(
      { ...validForm, departmentId: 'dept-ops' },
      departments,
      positionsFor('dept-eng'),
      offices,
      null,
    );
    expect(errors.some((error) => error.field === 'positionId')).toBe(true);
  });

  it('编辑时允许保留当前 inactive 历史引用', () => {
    const inactiveDepartments = departments.map((item) =>
      item.departmentId === emp005.departmentId ? { ...item, active: false } : item,
    );
    const inactivePositions = positionsFor('dept-eng').map((item) =>
      item.positionId === emp005.positionId ? { ...item, active: false } : item,
    );
    const inactiveOffices = offices.map((item) =>
      item.officeId === emp005.officeId ? { ...item, active: false } : item,
    );
    expect(
      validateEmployeeForm(validForm, inactiveDepartments, inactivePositions, inactiveOffices, emp005),
    ).toEqual([]);
  });
});
