import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  caption,
  emptyLabel = '—',
  className,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T, index: number) => string;
  caption?: string;
  emptyLabel?: string;
  className?: string;
}) {
  if (rows.length === 0) {
    return <p className="py-4 text-sm text-text-secondary">{emptyLabel}</p>;
  }
  return (
    <div className={cn('w-full overflow-x-auto rounded-xl border border-border', className)}>
      <table className="w-full border-collapse text-left text-sm">
        {caption ? <caption className="visually-hidden">{caption}</caption> : null}
        <thead className="bg-surface-secondary">
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cn(
                  'whitespace-nowrap px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-text-secondary',
                  column.className,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={getRowKey(row, index)} className="border-t border-border">
              {columns.map((column) => (
                <td key={column.key} className={cn('px-3 py-2.5 align-top', column.className)}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
