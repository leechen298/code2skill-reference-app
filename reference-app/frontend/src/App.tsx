import { TeamOutlined } from '@ant-design/icons';
import { Button, ConfigProvider, Result } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import { EmployeeFormPage } from './components/EmployeeFormPage';
import { EmployeeListPage } from './components/EmployeeListPage';
import { navigate, useAppRoute } from './router';

dayjs.locale('zh-cn');

export function App() {
  const route = useAppRoute();

  return (
    <ConfigProvider
      locale={zhCN}
      virtual={false}
      button={{ autoInsertSpace: false }}
      theme={{
        token: {
          colorPrimary: '#225bc5',
          colorText: '#192c47',
          colorTextSecondary: '#536781',
          colorBorderSecondary: '#e2e8ef',
          borderRadius: 6,
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
        },
        components: {
          Table: { headerBg: '#f3f6fa', headerColor: '#435773' },
        },
      }}
    >
      <header className="app-header">
        <div className="app-header-inner">
          <span className="app-symbol" aria-hidden="true"><TeamOutlined /></span>
          <span className="app-brand" lang="en">Code2Skill</span>
          <h1>员工维护</h1>
        </div>
      </header>

      <div className="app-content">
        {route.kind === 'list' && <EmployeeListPage />}
        {route.kind === 'create' && <EmployeeFormPage key="create" mode="create" />}
        {route.kind === 'edit' && (
          <EmployeeFormPage key={`edit-${route.employeeId}`} mode="edit" employeeId={route.employeeId} />
        )}
        {route.kind === 'not-found' && (
          <main role="alert">
            <Result status="404" title="页面不存在" extra={
              <Button type="primary" onClick={() => navigate('/employees', {}, true)}>返回员工列表</Button>
            } />
          </main>
        )}
      </div>
    </ConfigProvider>
  );
}
