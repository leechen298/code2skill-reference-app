import { describe, it, expect } from 'vitest';
import {
  computeFieldDiffs,
  buildChangesDiffs,
  snapshotEditableFields,
  type EditableFieldsSnapshot,
} from '../src/features/employees/editLogic';
import { statusLabel, employmentTypeLabel } from '../src/features/employees/labels';
import type { EmployeeDetail } from '../src/types/models';

const resolver = {
  department: (id: string) => (id === 'dept-eng' ? '工程部' : id === 'dept-ops' ? '运营部' : id),
  position: (id: string) => (id === 'pos-eng-backend' ? '后端工程师' : id === 'pos-eng-frontend' ? '前端工程师' : id),
  office: (id: string) => (id === 'office-shenzhen' ? '深圳办公室' : id === 'office-guangzhou' ? '广州办公室' : id),
};

const baseSnapshot: EditableFieldsSnapshot = {
  departmentId: 'dept-eng',
  positionId: 'pos-eng-backend',
  officeId: 'office-shenzhen',
  employmentType: 'FULL_TIME',
  contractEndDate: null,
};

describe('editLogic', () => {
  describe('computeFieldDiffs', () => {
    it('无变化时返回空差异', () => {
      const diffs = computeFieldDiffs(baseSnapshot, { ...baseSnapshot }, resolver);
      expect(diffs).toEqual([]);
    });

    it('只返回实际变化的字段', () => {
      const current = {
        ...baseSnapshot,
        departmentId: 'dept-ops',
        positionId: 'pos-eng-frontend',
      };
      const diffs = computeFieldDiffs(baseSnapshot, current, resolver);
      expect(diffs.map((d) => d.field).sort()).toEqual(['departmentId', 'positionId']);
    });

    it('before/after 使用人类可读名称', () => {
      const current = { ...baseSnapshot, departmentId: 'dept-ops', positionId: 'pos-ops-dispatcher' };
      const diffs = computeFieldDiffs(
        baseSnapshot,
        current,
        {
          ...resolver,
          position: (id) => (id === 'pos-ops-dispatcher' ? '调度专员' : resolver.position(id)),
        },
      );
      const dept = diffs.find((d) => d.field === 'departmentId');
      expect(dept).toMatchObject({ before: '工程部', after: '运营部' });
      const pos = diffs.find((d) => d.field === 'positionId');
      expect(pos).toMatchObject({ before: '后端工程师', after: '调度专员' });
    });

    it('用工类型与到期日差异展示人类可读值', () => {
      const current = {
        ...baseSnapshot,
        employmentType: 'CONTRACTOR' as const,
        contractEndDate: '2027-09-30',
      };
      const diffs = computeFieldDiffs(baseSnapshot, current, resolver);
      const type = diffs.find((d) => d.field === 'employmentType');
      expect(type).toMatchObject({ before: '全职', after: '合同工' });
      const end = diffs.find((d) => d.field === 'contractEndDate');
      expect(end).toMatchObject({ before: '无', after: '2027-09-30' });
    });

    it('同输入两次结果一致（确定性）', () => {
      const current = { ...baseSnapshot, officeId: 'office-remote', employmentType: 'PART_TIME' as const };
      const a = computeFieldDiffs(baseSnapshot, current, resolver);
      const b = computeFieldDiffs(baseSnapshot, current, resolver);
      expect(a).toEqual(b);
    });
  });

  describe('buildChangesDiffs', () => {
    it('只把变化字段放入 changes，且保留原始类型', () => {
      const current = { ...baseSnapshot, employmentType: 'CONTRACTOR' as const, contractEndDate: '2027-09-30' };
      const { changes, diffs } = buildChangesDiffs(baseSnapshot, current, resolver);
      expect(diffs).toHaveLength(2);
      expect(changes).toEqual({
        employmentType: 'CONTRACTOR',
        contractEndDate: '2027-09-30',
      });
    });

    it('无差异时 changes 为空对象', () => {
      const { changes, diffs } = buildChangesDiffs(baseSnapshot, { ...baseSnapshot }, resolver);
      expect(changes).toEqual({});
      expect(diffs).toEqual([]);
    });

    it('切换到非合同工时到期日被清空并反映在差异中', () => {
      const original: EditableFieldsSnapshot = {
        departmentId: 'dept-eng',
        positionId: 'pos-eng-backend',
        officeId: 'office-shenzhen',
        employmentType: 'CONTRACTOR',
        contractEndDate: '2027-03-31',
      };
      const current: EditableFieldsSnapshot = {
        ...original,
        employmentType: 'FULL_TIME',
        contractEndDate: null,
      };
      const { changes, diffs } = buildChangesDiffs(original, current, resolver);
      expect(changes.employmentType).toBe('FULL_TIME');
      expect(changes.contractEndDate).toBeNull();
      const endDiff = diffs.find((d) => d.field === 'contractEndDate');
      expect(endDiff).toBeDefined();
    });
  });

  describe('snapshotEditableFields', () => {
    it('只取五个可编辑字段', () => {
      const detail: EmployeeDetail = {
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
      };
      expect(snapshotEditableFields(detail)).toEqual({
        departmentId: 'dept-eng',
        positionId: 'pos-eng-frontend',
        officeId: 'office-shenzhen',
        employmentType: 'FULL_TIME',
        contractEndDate: null,
      });
    });
  });
});

describe('labels', () => {
  it('statusLabel 映射全枚举', () => {
    expect(statusLabel('ACTIVE')).toBe('在职');
    expect(statusLabel('ON_LEAVE')).toBe('请假');
    expect(statusLabel('INACTIVE')).toBe('离职');
  });

  it('employmentTypeLabel 映射全枚举', () => {
    expect(employmentTypeLabel('FULL_TIME')).toBe('全职');
    expect(employmentTypeLabel('PART_TIME')).toBe('兼职');
    expect(employmentTypeLabel('CONTRACTOR')).toBe('合同工');
  });
});
