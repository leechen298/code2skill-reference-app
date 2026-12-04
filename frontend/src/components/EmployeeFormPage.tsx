import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Form, Space, Spin, Typography } from 'antd';
import { ApiError } from '../api/client';
import {
  createEmployee,
  getDepartments,
  getEmployeeDetail,
  getOffices,
  getPositions,
  patchEmployee,
} from '../api/employees';
import {
  buildChangesDiffs,
  referenceNameResolver,
  snapshotEditableFields,
} from '../features/employees/editLogic';
import {
  buildCreateConfirmationRows,
  buildCreateRequest,
  detailToForm,
  EMPTY_CREATE_FORM,
  validateEmployeeForm,
  type ConfirmationRow,
  type EmployeeFormValues,
} from '../features/employees/formLogic';
import { navigate } from '../router';
import type {
  Department,
  EmployeeCreateRequest,
  EmployeeDetail,
  EmployeePatchChanges,
  Office,
  Position,
} from '../types/models';
import { ConfirmationDialog } from './ConfirmationDialog';
import { EmployeeFormFields } from './EmployeeFormFields';
import { statusLabel } from '../features/employees/labels';
import './employeeForm.css';

type FormMode = 'create' | 'edit';
type LoadState = 'loading' | 'ready' | 'error';
type PositionLoadState = 'idle' | 'loading' | 'ready' | 'error';

type PendingAction =
  | { kind: 'create'; request: EmployeeCreateRequest; rows: ConfirmationRow[] }
  | {
      kind: 'edit';
      targetEmployeeId: string;
      targetEmployeeNo: string;
      expectedVersion: number;
      changes: EmployeePatchChanges;
      rows: ConfirmationRow[];
    };

interface CommittedWrite {
  employeeId: string;
  operation: 'created' | 'updated';
}

interface EmployeeFormPageProps {
  mode: FormMode;
  employeeId?: string;
}

export function EmployeeFormPage({ mode, employeeId }: EmployeeFormPageProps) {
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [offices, setOffices] = useState<Office[]>([]);
  const [positionLoadState, setPositionLoadState] = useState<PositionLoadState>('idle');
  const [positionError, setPositionError] = useState('');
  const [detail, setDetail] = useState<EmployeeDetail | null>(null);
  const [form, setForm] = useState<EmployeeFormValues>(EMPTY_CREATE_FORM);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [readbackError, setReadbackError] = useState('');
  const [committedWrite, setCommittedWrite] = useState<CommittedWrite | null>(null);

  const epochRef = useRef(0);
  const positionSeqRef = useRef(0);
  const writeInFlightRef = useRef(false);

  useEffect(() => {
    const epoch = ++epochRef.current;
    positionSeqRef.current += 1;
    setLoadState('loading');
    setLoadError('');
    setPositionLoadState('idle');
    setPositionError('');
    setDetail(null);
    setForm(EMPTY_CREATE_FORM);
    setPendingAction(null);
    setSubmitting(false);
    setRefreshing(false);
    setSubmitError('');
    setReadbackError('');
    setCommittedWrite(null);

    void (async () => {
      try {
        if (mode === 'edit') {
          if (employeeId === undefined || employeeId === '') {
            throw new Error('缺少要编辑的员工 ID。');
          }
          const [departmentItems, officeItems, employeeDetail] = await Promise.all([
            getDepartments(),
            getOffices(),
            getEmployeeDetail(employeeId),
          ]);
          if (employeeDetail.employeeId !== employeeId) {
            throw new Error('详情响应与当前员工 ID 不一致。');
          }
          const positionItems = await getPositions(employeeDetail.departmentId);
          if (epochRef.current !== epoch) {
            return;
          }
          setDepartments(departmentItems);
          setOffices(officeItems);
          setPositions(positionItems);
          setPositionLoadState('ready');
          setDetail(employeeDetail);
          setForm(detailToForm(employeeDetail));
        } else {
          const [departmentItems, officeItems] = await Promise.all([getDepartments(), getOffices()]);
          if (epochRef.current !== epoch) {
            return;
          }
          setDepartments(departmentItems);
          setOffices(officeItems);
          setPositions([]);
          setPositionLoadState('idle');
          setForm(EMPTY_CREATE_FORM);
        }
        setLoadState('ready');
      } catch (error) {
        if (epochRef.current !== epoch) {
          return;
        }
        setLoadState('error');
        setLoadError(error instanceof ApiError ? error.message : error instanceof Error ? error.message : '加载员工表单失败。');
      }
    })();

    return () => {
      if (epochRef.current === epoch) {
        epochRef.current += 1;
      }
    };
  }, [employeeId, mode]);

  const loadPositions = async (departmentId: string) => {
    const epoch = epochRef.current;
    const seq = ++positionSeqRef.current;
    if (departmentId === '') {
      setPositions([]);
      setPositionLoadState('idle');
      setPositionError('');
      return;
    }
    setPositionLoadState('loading');
    setPositionError('');
    try {
      const items = await getPositions(departmentId);
      if (epochRef.current !== epoch || positionSeqRef.current !== seq) {
        return;
      }
      setPositions(items);
      setPositionLoadState('ready');
    } catch (error) {
      if (epochRef.current !== epoch || positionSeqRef.current !== seq) {
        return;
      }
      setPositions([]);
      setPositionLoadState('error');
      setPositionError(error instanceof ApiError ? error.message : '加载岗位失败，请重试。');
    }
  };

  const updateField = <K extends keyof EmployeeFormValues>(field: K, value: EmployeeFormValues[K]) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleDepartmentChange = (departmentId: string) => {
    setForm((current) => ({ ...current, departmentId, positionId: '' }));
    void loadPositions(departmentId);
  };

  const handleEmploymentTypeChange = (employmentType: EmployeeFormValues['employmentType']) => {
    setForm((current) => ({
      ...current,
      employmentType,
      contractEndDate: employmentType === 'CONTRACTOR' ? current.contractEndDate : null,
    }));
  };

  const enterConfirmation = () => {
    if (submitting || refreshing || committedWrite !== null) {
      return;
    }
    setSubmitError('');
    setReadbackError('');
    const errors = validateEmployeeForm(form, departments, positions, offices, detail);
    if (errors.length > 0) {
      setPendingAction(null);
      setSubmitError(errors.map((error) => error.message).join(' '));
      return;
    }

    if (mode === 'create') {
      setPendingAction({
        kind: 'create',
        request: buildCreateRequest(form),
        rows: buildCreateConfirmationRows(form, departments, positions, offices),
      });
      return;
    }
    if (detail === null) {
      return;
    }
    const { changes, diffs } = buildChangesDiffs(
      snapshotEditableFields(detail),
      form,
      referenceNameResolver(detail, departments, positions, offices),
    );
    setPendingAction({
      kind: 'edit',
      targetEmployeeId: detail.employeeId,
      targetEmployeeNo: detail.employeeNo,
      expectedVersion: detail.version,
      changes,
      rows: diffs,
    });
  };

  const readbackAndReturnToList = async (
    targetEmployeeId: string,
    operation: 'created' | 'updated',
    epoch: number,
  ) => {
    try {
      const refreshed = await getEmployeeDetail(targetEmployeeId);
      if (epochRef.current !== epoch) {
        return;
      }
      if (refreshed.employeeId !== targetEmployeeId) {
        throw new Error('回读响应与目标员工 ID 不一致。');
      }
      const action = operation === 'created' ? '已创建员工' : '已更新员工';
      navigate('/employees', { flash: `${action}：${refreshed.name}（工号 ${refreshed.employeeNo}）` });
    } catch {
      if (epochRef.current !== epoch) {
        return;
      }
      setSubmitting(false);
      setReadbackError(
        `${operation === 'created' ? '创建' : '更新'}已提交，但回读最新状态失败。请使用“重试读取”获取服务端最终状态。`,
      );
    }
  };

  const confirmSubmit = async () => {
    const frozen = pendingAction;
    if (frozen === null || frozen.rows.length === 0 || writeInFlightRef.current) {
      return;
    }
    const epoch = epochRef.current;
    writeInFlightRef.current = true;
    setSubmitting(true);
    setSubmitError('');
    setReadbackError('');
    try {
      const written = frozen.kind === 'create'
        ? await createEmployee(frozen.request)
        : await patchEmployee(frozen.targetEmployeeId, {
            expectedVersion: frozen.expectedVersion,
            changes: frozen.changes,
          });
      if (epochRef.current !== epoch) {
        return;
      }
      const committed: CommittedWrite = {
        employeeId: frozen.kind === 'create' ? written.employeeId : frozen.targetEmployeeId,
        operation: frozen.kind === 'create' ? 'created' : 'updated',
      };
      setPendingAction(null);
      setCommittedWrite(committed);
      await readbackAndReturnToList(committed.employeeId, committed.operation, epoch);
    } catch (error) {
      if (epochRef.current !== epoch) {
        return;
      }
      setSubmitting(false);
      setPendingAction(null);
      if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
        setSubmitError('记录已被其他操作更新，请刷新后重试。');
      } else {
        setSubmitError(error instanceof ApiError ? error.message : '提交失败，请稍后重试。');
      }
    } finally {
      writeInFlightRef.current = false;
    }
  };

  const retryReadback = async () => {
    if (committedWrite === null || submitting) {
      return;
    }
    const target = committedWrite;
    const epoch = epochRef.current;
    setSubmitting(true);
    setReadbackError('');
    await readbackAndReturnToList(target.employeeId, target.operation, epoch);
  };

  const refreshAfterConflict = async () => {
    if (mode !== 'edit' || employeeId === undefined || refreshing) {
      return;
    }
    const epoch = epochRef.current;
    setRefreshing(true);
    setSubmitError('');
    try {
      const refreshed = await getEmployeeDetail(employeeId);
      if (epochRef.current !== epoch) {
        return;
      }
      if (refreshed.employeeId !== employeeId) {
        throw new Error('刷新响应与当前员工 ID 不一致。');
      }
      const refreshedPositions = await getPositions(refreshed.departmentId);
      if (epochRef.current !== epoch) {
        return;
      }
      setDetail(refreshed);
      setForm(detailToForm(refreshed));
      setPositions(refreshedPositions);
      setPositionLoadState('ready');
    } catch {
      if (epochRef.current !== epoch) {
        return;
      }
      setSubmitError('重新获取详情失败，请稍后重试。');
    } finally {
      if (epochRef.current === epoch) {
        setRefreshing(false);
      }
    }
  };

  const formLocked = pendingAction !== null || submitting || refreshing || committedWrite !== null;
  const confirmationOpen = pendingAction !== null;
  const title = mode === 'create' ? '新建员工' : '编辑员工';

  return (
    <main className="employee-form-page" data-testid="employee-form-page">
      <div className="form-page-heading">
        <div>
          <Typography.Title level={2}>{title}</Typography.Title>
        </div>
        <Button
          onClick={() => navigate('/employees')}
          disabled={submitting || confirmationOpen}
        >
          返回列表
        </Button>
      </div>

      {loadState === 'loading' && (
        <Card className="employee-form-card employee-form-state-card">
          <div className="employee-form-loading" role="status">
            <Spin size="large" />
            <Typography.Text type="secondary">正在加载员工表单…</Typography.Text>
          </div>
        </Card>
      )}
      {loadState === 'error' && (
        <Alert
          type="error"
          showIcon
          title="员工表单加载失败"
          description={loadError}
          action={<Button onClick={() => navigate('/employees')}>返回列表</Button>}
        />
      )}

      {loadState === 'ready' && (
        <Card className="employee-form-card" aria-label={title}>
          {detail !== null && (
            <Space className="employee-form-meta" size={[20, 8]} wrap>
              <Typography.Text>员工编号：{detail.employeeNo}</Typography.Text>
              <Typography.Text>在职状态：{statusLabel(detail.status)}</Typography.Text>
              <Typography.Text>版本：{detail.version}</Typography.Text>
            </Space>
          )}

          <Form
            layout="vertical"
            requiredMark={false}
            data-testid="employee-form"
            onFinish={enterConfirmation}
          >
            <EmployeeFormFields
              mode={mode}
              form={form}
              detail={detail}
              departments={departments}
              positions={positions}
              offices={offices}
              positionsLoading={positionLoadState === 'loading'}
              positionsUnavailable={positionLoadState === 'error'}
              locked={formLocked}
              onFieldChange={updateField}
              onDepartmentChange={handleDepartmentChange}
              onEmploymentTypeChange={handleEmploymentTypeChange}
            />

            {positionLoadState === 'error' && (
              <Alert
                type="error"
                showIcon
                title={positionError}
                action={<Button onClick={() => void loadPositions(form.departmentId)}>重试岗位</Button>}
              />
            )}
            {submitError !== '' && (
              <Alert
                type="error"
                showIcon
                title={submitError}
                action={submitError.includes('刷新后重试') ? (
                  <Button loading={refreshing} onClick={() => void refreshAfterConflict()}>
                    重新获取
                  </Button>
                ) : undefined}
              />
            )}
            {readbackError !== '' && (
              <Alert
                type="warning"
                showIcon
                title={readbackError}
                action={<Button loading={submitting} onClick={() => void retryReadback()}>重试读取</Button>}
              />
            )}

            <Space className="employee-form-actions">
              <Button
                onClick={() => navigate('/employees')}
                disabled={submitting || confirmationOpen}
              >
                取消
              </Button>
              <Button type="primary" htmlType="submit" disabled={formLocked}>
                保存
              </Button>
            </Space>
          </Form>
        </Card>
      )}

      {pendingAction !== null && (
        <ConfirmationDialog
          mode={mode}
          rows={pendingAction.rows}
          targetSummary={
            pendingAction.kind === 'edit'
              ? `目标员工：工号 ${pendingAction.targetEmployeeNo} · 当前版本 ${pendingAction.expectedVersion}`
              : undefined
          }
          submitting={submitting}
          onCancel={() => setPendingAction(null)}
          onConfirm={() => void confirmSubmit()}
        />
      )}
    </main>
  );
}
