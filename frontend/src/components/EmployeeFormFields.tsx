import { Col, Form, Input, Row, Select, Typography } from 'antd';
import { EmployeeDatePicker } from './EmployeeDatePicker';
import { EMPLOYMENT_TYPE_OPTIONS } from '../features/employees/labels';
import type { EmployeeFormValues } from '../features/employees/formLogic';
import type { Department, EmployeeDetail, Office, Position } from '../types/models';

interface EmployeeFormFieldsProps {
  mode: 'create' | 'edit';
  form: EmployeeFormValues;
  detail: EmployeeDetail | null;
  departments: Department[];
  positions: Position[];
  offices: Office[];
  positionsLoading: boolean;
  positionsUnavailable: boolean;
  locked: boolean;
  onFieldChange: <K extends keyof EmployeeFormValues>(field: K, value: EmployeeFormValues[K]) => void;
  onDepartmentChange: (departmentId: string) => void;
  onEmploymentTypeChange: (employmentType: EmployeeFormValues['employmentType']) => void;
}

export function EmployeeFormFields({
  mode,
  form,
  detail,
  departments,
  positions,
  offices,
  positionsLoading,
  positionsUnavailable,
  locked,
  onFieldChange,
  onDepartmentChange,
  onEmploymentTypeChange,
}: EmployeeFormFieldsProps) {
  return (
    <div className="employee-form-fields">
      <section aria-labelledby="basic-info-heading">
        <Typography.Title id="basic-info-heading" level={5} className="employee-form-section-title">
          基础信息
        </Typography.Title>
        <Row gutter={[16, 0]}>
          <Col xs={24} md={12}>
            <Form.Item label="姓名" htmlFor="employee-name" required>
              <Input
                id="employee-name"
                value={form.name}
                readOnly={mode === 'edit'}
                disabled={locked}
                autoComplete="name"
                onChange={(event) => onFieldChange('name', event.target.value)}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="入职日期" htmlFor="employee-hire-date" required>
              <EmployeeDatePicker
                id="employee-hire-date"
                value={form.hireDate}
                allowClear={mode === 'create'}
                disabled={locked || mode === 'edit'}
                onChange={(value) => onFieldChange('hireDate', value)}
              />
            </Form.Item>
          </Col>
        </Row>
      </section>

      <section aria-labelledby="assignment-info-heading">
        <Typography.Title id="assignment-info-heading" level={5} className="employee-form-section-title">
          任职信息
        </Typography.Title>
        <Row gutter={[16, 0]}>
          <Col xs={24} md={12}>
            <Form.Item label="部门" htmlFor="employee-department" required>
              <Select
                id="employee-department"
                value={form.departmentId || undefined}
                placeholder="请选择部门"
                disabled={locked}
                options={departments.map((department) => ({
                  value: department.departmentId,
                  label: department.name,
                  disabled: !department.active && detail?.departmentId !== department.departmentId,
                }))}
                onChange={onDepartmentChange}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="岗位" htmlFor="employee-position" required>
              <Select
                id="employee-position"
                value={form.positionId || undefined}
                placeholder={positionsLoading ? '正在加载岗位…' : '请选择岗位'}
                loading={positionsLoading}
                disabled={locked || positionsLoading || positionsUnavailable}
                options={positions.map((position) => ({
                  value: position.positionId,
                  label: position.name,
                  disabled: !position.active && detail?.positionId !== position.positionId,
                }))}
                onChange={(value) => onFieldChange('positionId', value)}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="办公地点" htmlFor="employee-office" required>
              <Select
                id="employee-office"
                value={form.officeId || undefined}
                placeholder="请选择办公地点"
                disabled={locked}
                options={offices.map((office) => ({
                  value: office.officeId,
                  label: `${office.name}（${office.city}）`,
                  disabled: !office.active && detail?.officeId !== office.officeId,
                }))}
                onChange={(value) => onFieldChange('officeId', value)}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="用工类型" htmlFor="employee-employment-type" required>
              <Select
                id="employee-employment-type"
                value={form.employmentType}
                disabled={locked}
                options={EMPLOYMENT_TYPE_OPTIONS}
                onChange={onEmploymentTypeChange}
              />
            </Form.Item>
          </Col>
          {form.employmentType === 'CONTRACTOR' && (
            <Col xs={24} md={12}>
              <Form.Item label="合同到期日" htmlFor="employee-contract-end-date" required>
                <EmployeeDatePicker
                  id="employee-contract-end-date"
                  value={form.contractEndDate}
                  disabled={locked}
                  onChange={(value) => onFieldChange('contractEndDate', value || null)}
                />
              </Form.Item>
            </Col>
          )}
        </Row>
      </section>
    </div>
  );
}
