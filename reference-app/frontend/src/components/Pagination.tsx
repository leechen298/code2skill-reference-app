import { Button, Pagination as AntPagination } from 'antd';
import type { PaginationProps as AntPaginationProps } from 'antd';

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  const itemRender: AntPaginationProps['itemRender'] = (_page, type, originalElement) => {
    if (type === 'prev') {
      return <Button type="text" size="small" aria-label="上一页">上一页</Button>;
    }
    if (type === 'next') {
      return <Button type="text" size="small" aria-label="下一页">下一页</Button>;
    }
    return originalElement;
  };

  return (
    <div className="employee-list-pagination" aria-label="分页">
      <span className="employee-list-pagination-summary">
        共 {total} 条（第 {start}-{end} 条），第 {page} / {totalPages} 页
      </span>
      <AntPagination
        current={page}
        pageSize={pageSize}
        total={total}
        showSizeChanger={false}
        showTitle={false}
        itemRender={itemRender}
        onChange={onPageChange}
      />
    </div>
  );
}
