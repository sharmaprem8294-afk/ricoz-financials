'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDownUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
  X,
} from 'lucide-react';
import clsx from 'clsx';

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'red' | 'amber' | 'blue';
}) {
  return <span className={clsx('badge', `badge-${tone}`)}>{children}</span>;
}
export function Empty({
  title = 'Nothing here yet',
  description = 'Try a different filter, or add your first record.',
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <FileSpreadsheet size={26} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="loading-wrap" aria-live="polite" aria-label="Loading financial data">
      <div className="skeleton skeleton-title" />
      {Array.from({ length: rows }, (_, i) => (
        <div className="skeleton" key={i} />
      ))}
    </div>
  );
}
export function Modal({
  title,
  description,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog?.close();
      document.body.style.overflow = original;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={clsx('modal', wide && 'modal-wide')}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      aria-labelledby="dialog-title"
    >
      <div className="modal-inner">
        <header className="modal-header">
          <div>
            <h2 id="dialog-title">{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog">
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function Field({
  label,
  children,
  hint,
  className = '',
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={clsx('field', className)}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function FormError({ message }: { message: string }) {
  return message ? (
    <div className="notice notice-red" role="alert">
      {message}
    </div>
  ) : null;
}
export function ExportButtons({ type, query }: { type: string; query: string }) {
  return (
    <div className="button-group no-print">
      <details className="export-menu">
        <summary className="button button-secondary">
          <Download size={16} /> Export
        </summary>
        <div className="dropdown-menu">
          <a href={`/api/reports/export?${query}&type=${type}&format=csv`}>Download CSV</a>
          <a href={`/api/reports/export?${query}&type=${type}&format=xlsx`}>Download Excel</a>
          <button onClick={() => window.print()}>
            <Printer size={15} /> Print / Save PDF
          </button>
        </div>
      </details>
    </div>
  );
}
export type Column<T> = {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  value?: (row: T) => string | number;
  numeric?: boolean;
};
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  title,
  description,
  action,
  searchPlaceholder = 'Search records…',
  empty,
  pageSize = 8,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  title?: string;
  description?: string;
  action?: ReactNode;
  searchPlaceholder?: string;
  empty?: string;
  pageSize?: number;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ key: string; descending: boolean } | null>(null);
  const filtered = useMemo(() => {
    const result = rows.filter((row) =>
      JSON.stringify(row).toLowerCase().includes(search.toLowerCase()),
    );
    const column = columns.find((c) => c.key === sort?.key);
    if (column?.value && sort)
      result.sort((a, b) => {
        const x = column.value!(a),
          y = column.value!(b);
        return (
          (typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y))) * (sort.descending ? -1 : 1)
        );
      });
    return result;
  }, [rows, search, columns, sort]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  return (
    <section className="panel table-panel">
      {(title || action) && (
        <div className="panel-header">
          <div>
            <h3>{title}</h3>
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className="table-toolbar no-print">
        <div className="search-input">
          <Search size={16} />
          <input
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>
        <span className="muted small">
          {filtered.length} record{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>
      {!filtered.length ? (
        <Empty
          title={empty || 'No matching records'}
          description="Adjust your filters or add records to this workspace."
        />
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    className={column.numeric ? 'numeric' : ''}
                    aria-sort={
                      sort?.key === column.key
                        ? sort.descending
                          ? 'descending'
                          : 'ascending'
                        : undefined
                    }
                  >
                    <button
                      disabled={!column.value}
                      onClick={() =>
                        setSort({
                          key: column.key,
                          descending: sort?.key === column.key ? !sort.descending : false,
                        })
                      }
                    >
                      {column.label}
                      {column.value && <ArrowDownUp size={12} />}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((row, index) => (
                <tr
                  key={rowKey(row)}
                  className={
                    index < safePage * pageSize || index >= (safePage + 1) * pageSize
                      ? 'table-row-hidden'
                      : undefined
                  }
                >
                  {columns.map((column) => (
                    <td key={column.key} className={column.numeric ? 'numeric tabular' : ''}>
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="table-footer no-print">
        <span>
          Showing {filtered.length ? safePage * pageSize + 1 : 0}–
          {Math.min((safePage + 1) * pageSize, filtered.length)} of {filtered.length}
        </span>
        <div className="pagination">
          <button
            className="icon-button"
            disabled={!safePage}
            onClick={() => setPage(safePage - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {safePage + 1} / {pageCount}
          </span>
          <button
            className="icon-button"
            disabled={safePage >= pageCount - 1}
            onClick={() => setPage(safePage + 1)}
            aria-label="Next page"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}
export function CheckList({
  items,
  selected,
  onChange,
}: {
  items: { id: string; name: string }[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  return (
    <div className="check-list">
      {items.map((item) => (
        <label className="check-row" key={item.id}>
          <input
            type="checkbox"
            checked={selected.includes(item.id)}
            onChange={(e) =>
              onChange(
                e.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id),
              )
            }
          />
          <span>{item.name}</span>
          {selected.includes(item.id) && <Check size={14} />}
        </label>
      ))}
    </div>
  );
}
