import { Button, Form, Input, Select } from 'antd';
import { EmployeeDatePicker } from './EmployeeDatePicker';
import { STATUS_OPTIONS } from '../features/employees/labels';
import type { Department, EmployeeStatus } from '../types/models';

export interface FilterValues {
  keyword: string;
  departmentId: string;
  status: '' | EmployeeStatus;
  hireDateFrom: string;
  hireDateTo: string;
}

export const EMPTY_FILTERS: FilterValues = {
  keyword: '',
  departmentId: '',
  status: '',
  hireDateFrom: '',
  hireDateTo: '',
};

interface FilterBarProps {
  departments: Department[];
  value: FilterValues;
  onChange: (next: FilterValues) => void;
  onQuery: () => void;
  onClear: () => void;
}

export function FilterBar({ departments, value, onChange, onQuery, onClear }: FilterBarProps) {
  const update = <K extends keyof FilterValues>(key: K, nextValue: FilterValues[K]) => {
    onChange({ ...value, [key]: nextValue });
  };

  return (
    <Form
      className="employee-list-filter"
      layout="vertical"
      aria-label="筛选条件"
      autoComplete="off"
      onFinish={onQuery}
    >
      <Form.Item
        className="employee-list-filter-keyword"
        label="关键词"
        htmlFor="employee-filter-keyword"
      >
        <Input
          id="employee-filter-keyword"
          value={value.keyword}
          placeholder="姓名或工号"
          allowClear
          onChange={(event) => update('keyword', event.target.value)}
        />
      </Form.Item>

      <Form.Item label="部门" htmlFor="employee-filter-department">
        <Select
          id="employee-filter-department"
          value={value.departmentId || undefined}
          placeholder="全部部门"
          allowClear
          options={departments.map((department) => ({
            label: department.name,
            value: department.departmentId,
          }))}
          onChange={(departmentId: string | undefined) => {
            update('departmentId', departmentId ?? '');
          }}
        />
      </Form.Item>

      <Form.Item label="在职状态" htmlFor="employee-filter-status">
        <Select
          id="employee-filter-status"
          value={value.status || undefined}
          placeholder="全部状态"
          allowClear
          options={STATUS_OPTIONS}
          onChange={(status: EmployeeStatus | undefined) => update('status', status ?? '')}
        />
      </Form.Item>

      <Form.Item label="入职日期起" htmlFor="employee-filter-hire-date-from">
        <EmployeeDatePicker
          id="employee-filter-hire-date-from"
          value={value.hireDateFrom}
          placeholder="开始日期"
          allowClear
          onChange={(date) => update('hireDateFrom', date)}
        />
      </Form.Item>

      <Form.Item label="入职日期止" htmlFor="employee-filter-hire-date-to">
        <EmployeeDatePicker
          id="employee-filter-hire-date-to"
          value={value.hireDateTo}
          placeholder="结束日期"
          allowClear
          onChange={(date) => update('hireDateTo', date)}
        />
      </Form.Item>

      <div className="employee-list-filter-actions">
        <Button type="primary" htmlType="submit">查询</Button>
        <Button htmlType="button" onClick={onClear}>清空</Button>
      </div>
    </Form>
  );
}
