import { PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Spin } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { getDepartments, getEmployeeList } from '../api/employees';
import { currentNavigationState, navigate } from '../router';
import type { Department, EmployeeListItem, EmployeeStatus } from '../types/models';
import './employeeList.css';
import { EmployeeTable } from './EmployeeTable';
import { EMPTY_FILTERS, FilterBar, type FilterValues } from './FilterBar';
import { Pagination } from './Pagination';

type LoadState = 'loading' | 'ready' | 'error';

const PAGE_SIZE = 20;

interface LastRequest {
  filters: FilterValues;
  page: number;
}

export function EmployeeListPage() {
  const [filters, setFilters] = useState<FilterValues>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<FilterValues>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<EmployeeListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [flash] = useState(() => currentNavigationState().flash ?? '');

  const requestSeqRef = useRef(0);
  const lastRequestRef = useRef<LastRequest>({ filters: EMPTY_FILTERS, page: 1 });

  const loadList = useCallback(async (nextFilters: FilterValues, targetPage: number) => {
    lastRequestRef.current = { filters: nextFilters, page: targetPage };
    setLoadState('loading');
    setLoadError('');
    const seq = ++requestSeqRef.current;
    try {
      const result = await getEmployeeList({
        keyword: nextFilters.keyword,
        departmentId: nextFilters.departmentId,
        status: (nextFilters.status === '' ? undefined : nextFilters.status) as EmployeeStatus | undefined,
        hireDateFrom: nextFilters.hireDateFrom === '' ? undefined : nextFilters.hireDateFrom,
        hireDateTo: nextFilters.hireDateTo === '' ? undefined : nextFilters.hireDateTo,
        page: targetPage,
        pageSize: PAGE_SIZE,
      });
      if (seq !== requestSeqRef.current) {
        return;
      }
      setItems(result.items);
      setTotal(result.total);
      setPage(result.page);
      setLoadState('ready');
    } catch (error) {
      if (seq !== requestSeqRef.current) {
        return;
      }
      setLoadState('error');
      setLoadError(error instanceof ApiError ? error.message : '加载员工列表失败，请稍后重试。');
    }
  }, []);

  useEffect(() => {
    window.history.replaceState({}, '', window.location.href);
    void loadList(EMPTY_FILTERS, 1);
    getDepartments()
      .then(setDepartments)
      .catch(() => setDepartments([]));
  }, [loadList]);

  const queryWithFilters = (nextFilters: FilterValues) => {
    setAppliedFilters(nextFilters);
    setPage(1);
    void loadList(nextFilters, 1);
  };

  const retryLastRequest = () => {
    const last = lastRequestRef.current;
    void loadList(last.filters, last.page);
  };

  return (
    <main className="employee-list-page" data-testid="employee-list-page">
      <div className="page-toolbar">
        <h2>员工列表</h2>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          aria-label="新建员工"
          data-testid="create-employee-button"
          onClick={() => navigate('/employees/new')}
        >
          新建员工
        </Button>
      </div>

      {flash !== '' && (
        <Alert
          className="employee-list-flash"
          type="success"
          showIcon
          role="status"
          data-testid="operation-success"
          title={flash}
        />
      )}

      <FilterBar
        departments={departments}
        value={filters}
        onChange={setFilters}
        onQuery={() => queryWithFilters(filters)}
        onClear={() => {
          setFilters(EMPTY_FILTERS);
          queryWithFilters(EMPTY_FILTERS);
        }}
      />

      <section className="employee-list-card" aria-label="员工列表">
        {loadState === 'loading' && (
          <div className="employee-list-feedback" role="status" aria-live="polite">
            <Spin size="small" />
            <span>正在加载员工列表…</span>
          </div>
        )}
        {loadState === 'error' && (
          <div className="employee-list-feedback">
            <Alert
              type="error"
              showIcon
              role="alert"
              title={loadError}
              action={<Button size="small" onClick={retryLastRequest}>重试</Button>}
            />
          </div>
        )}
        {loadState === 'ready' && (
          <>
            <EmployeeTable
              items={items}
              onEdit={(employeeId) => navigate(`/employees/${encodeURIComponent(employeeId)}/edit`)}
            />
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              onPageChange={(targetPage) => void loadList(appliedFilters, targetPage)}
            />
          </>
        )}
      </section>
    </main>
  );
}
