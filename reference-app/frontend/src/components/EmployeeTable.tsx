import { Button, Empty, Table, Tag } from 'antd';
import type { TableColumnsType } from 'antd';
import { employmentTypeLabel, statusLabel } from '../features/employees/labels';
import type { EmployeeListItem, EmployeeStatus } from '../types/models';

interface EmployeeTableProps {
  items: EmployeeListItem[];
  onEdit: (employeeId: string) => void;
}

const STATUS_COLORS: Record<EmployeeStatus, string> = {
  ACTIVE: 'success',
  ON_LEAVE: 'warning',
  INACTIVE: 'error',
};

export function EmployeeTable({ items, onEdit }: EmployeeTableProps) {
  const columns: TableColumnsType<EmployeeListItem> = [
    {
      title: '工号',
      dataIndex: 'employeeNo',
      key: 'employeeNo',
      width: 145,
    },
    {
      title: '姓名',
      dataIndex: 'name',
      key: 'name',
      width: 160,
      ellipsis: { showTitle: true },
    },
    {
      title: '部门',
      dataIndex: 'departmentName',
      key: 'departmentName',
      width: 128,
    },
    {
      title: '岗位',
      dataIndex: 'positionName',
      key: 'positionName',
      width: 150,
    },
    {
      title: '地点',
      dataIndex: 'officeName',
      key: 'officeName',
      width: 150,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 96,
      render: (status: EmployeeStatus) => (
        <Tag color={STATUS_COLORS[status]}>{statusLabel(status)}</Tag>
      ),
    },
    {
      title: '用工类型',
      dataIndex: 'employmentType',
      key: 'employmentType',
      width: 112,
      render: (employmentType: EmployeeListItem['employmentType']) => (
        employmentTypeLabel(employmentType)
      ),
    },
    {
      title: '入职日期',
      dataIndex: 'hireDate',
      key: 'hireDate',
      width: 120,
    },
    {
      title: '操作',
      key: 'actions',
      width: 80,
      fixed: 'right',
      render: (_value, employee) => (
        <Button type="link" size="small" onClick={() => onEdit(employee.employeeId)}>
          编辑
        </Button>
      ),
    },
  ];

  return (
    <Table<EmployeeListItem>
      className="employee-list-table"
      columns={columns}
      dataSource={items}
      rowKey="employeeId"
      size="small"
      pagination={false}
      scroll={{ x: 1140 }}
      locale={{
        emptyText: (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="没有符合条件的员工。"
          />
        ),
      }}
      onRow={(employee) => ({
        role: 'row',
        'data-testid': `employee-row-${employee.employeeId}`,
      })}
    />
  );
}
