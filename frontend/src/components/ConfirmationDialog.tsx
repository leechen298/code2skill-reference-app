import { Alert, Button, Modal, Space, Typography } from 'antd';
import type { ConfirmationRow } from '../features/employees/formLogic';

interface ConfirmationDialogProps {
  mode: 'create' | 'edit';
  rows: ConfirmationRow[];
  targetSummary?: string;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmationDialog({
  mode,
  rows,
  targetSummary,
  submitting,
  onCancel,
  onConfirm,
}: ConfirmationDialogProps) {
  return (
    <div data-testid="confirm-layer">
      <Modal
        open
        getContainer={false}
        title={mode === 'create' ? '确认新建员工' : '确认修改'}
        width={620}
        closable={!submitting}
        keyboard={!submitting}
        mask={{ closable: false }}
        onCancel={onCancel}
        footer={(
          <Space>
            <Button onClick={onCancel} disabled={submitting}>取消</Button>
            <Button type="primary" loading={submitting} disabled={rows.length === 0} onClick={onConfirm}>
              确认提交
            </Button>
          </Space>
        )}
      >
        {targetSummary !== undefined && (
          <Alert className="confirm-target" type="info" showIcon title={targetSummary} />
        )}
        {rows.length === 0 ? (
          <Alert type="warning" showIcon title="没有检测到任何修改。" />
        ) : (
          <div className="confirm-change-list" role="table" aria-label="修改摘要">
            <div className="confirm-change-row confirm-change-header" role="row">
              <span role="columnheader">字段</span>
              <span role="columnheader">修改前</span>
              <span role="columnheader">修改后</span>
            </div>
            {rows.map((row) => (
              <div className="confirm-change-row" role="row" key={row.field}>
                <Typography.Text strong role="cell">{row.label}</Typography.Text>
                <Typography.Text type="secondary" role="cell">{row.before}</Typography.Text>
                <Typography.Text role="cell">{row.after}</Typography.Text>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
