'use client';
import { useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  UploadCloud,
} from 'lucide-react';
import { api, ApiError, formatDate, type Boot, type ImportDraft } from '@/lib/api';
import { Badge, DataTable, Field, FormError, type Column } from './ui';

const fields = [
  'date',
  'reference',
  'accountCode',
  'debit',
  'credit',
  'description',
  'cashFlowCategory',
  'counterpartyEntityId',
];
const required = ['date', 'reference', 'accountCode', 'debit', 'credit', 'cashFlowCategory'];
const labels: Record<string, string> = {
  date: 'Posting date',
  reference: 'Journal reference',
  accountCode: 'Common account code',
  debit: 'Debit amount',
  credit: 'Credit amount',
  description: 'Description',
  cashFlowCategory: 'Cash-flow category',
  counterpartyEntityId: 'Counterparty entity ID',
};
export function ImportCenter({
  boot,
  imports,
  onChanged,
  notify,
}: {
  boot: Boot;
  imports: ImportDraft[];
  onChanged: () => void;
  notify: (message: string) => void;
}) {
  const [entityId, setEntityId] = useState(
    boot.entities.find((e) => e.status === 'active')?.id || '',
  );
  const [draft, setDraft] = useState<ImportDraft | null>(null),
    [mapping, setMapping] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  async function upload(file?: File) {
    if (!file || busy) return;
    if (!entityId) {
      setError('Choose an active entity first.');
      return;
    }
    setError('');
    setDraft(null);
    if (file.size > 2 * 1024 * 1024) {
      setError('File must be 2 MB or smaller.');
      return;
    }
    const body = new FormData();
    body.append('entityId', entityId);
    body.append('file', file);
    setBusy(true);
    try {
      const result = await api<{ import: ImportDraft }>('/imports/inspect', {
        method: 'POST',
        body,
      });
      setDraft(result.import);
      setMapping(result.import.mapping);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }
  async function validate() {
    if (!draft) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ import: ImportDraft; errorCount: number }>(
        `/imports/${draft.id}/preview`,
        { method: 'POST', body: JSON.stringify({ mapping }) },
      );
      setDraft(result.import);
      onChanged();
      if (result.errorCount > 200)
        setError(
          `${result.errorCount} validation errors. Showing the first 200. Correct the source file and upload it again.`,
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Validation failed.');
    } finally {
      setBusy(false);
    }
  }
  async function commit() {
    if (!draft) return;
    setBusy(true);
    setError('');
    try {
      const result = await api<{ import: ImportDraft }>(`/imports/${draft.id}/commit`, {
        method: 'POST',
      });
      setDraft(result.import);
      onChanged();
      notify(`${result.import.journalCount} balanced journals imported successfully.`);
    } catch (e) {
      setError(
        e instanceof ApiError && e.details
          ? `${e.message} ${e.details.map((d) => (typeof d === 'string' ? d : JSON.stringify(d))).join(' ')}`
          : e instanceof Error
            ? e.message
            : 'Import failed.',
      );
    } finally {
      setBusy(false);
    }
  }
  const previewColumns: Column<Record<string, string>>[] = [
    { key: 'row', label: 'Row', render: (r) => r.row },
    ...['date', 'reference', 'accountCode', 'debit', 'credit', 'cashFlowCategory'].map((field) => ({
      key: field,
      label: labels[field],
      render: (r: Record<string, string>) => r[field] || '—',
    })),
  ];
  const historyColumns: Column<ImportDraft>[] = [
    {
      key: 'file',
      label: 'File name',
      value: (i) => i.fileName,
      render: (i) => (
        <div className="entity-cell">
          <span className="file-icon">
            <FileSpreadsheet size={20} />
          </span>
          <span>
            <strong>{i.fileName}</strong>
            <small>{formatDate(i.createdAt)}</small>
          </span>
        </div>
      ),
    },
    {
      key: 'entity',
      label: 'Entity',
      render: (i) =>
        boot.entities.find((e) => e.id === i.entityId)?.name.replace(' (Demo)', '') ||
        'Unavailable',
    },
    {
      key: 'rows',
      label: 'Rows',
      value: (i) => i.rowCount,
      render: (i) => i.rowCount,
      numeric: true,
    },
    {
      key: 'journals',
      label: 'Journals',
      value: (i) => i.journalCount,
      render: (i) => i.journalCount,
      numeric: true,
    },
    {
      key: 'status',
      label: 'Status',
      value: (i) => i.status,
      render: (i) => (
        <Badge
          tone={
            i.status === 'completed'
              ? 'green'
              : i.status === 'invalid'
                ? 'red'
                : i.status === 'ready'
                  ? 'blue'
                  : 'amber'
          }
        >
          {i.status}
        </Badge>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      render: (i) => (
        <button
          className="text-button"
          disabled={busy}
          onClick={() => {
            setDraft(i);
            setMapping(i.mapping);
            setEntityId(i.entityId);
            setError('');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          {i.status === 'completed' ? 'View import' : 'Resume'} <ArrowRight size={14} />
        </button>
      ),
    },
  ];
  const step = !draft ? 1 : draft.status === 'mapping' || draft.status === 'invalid' ? 2 : 3;
  return (
    <>
      <div className="import-steps">
        {['Upload your file', 'Map & validate', 'Review & import'].map((label, i) => (
          <div className={step === i + 1 ? 'current' : step > i + 1 ? 'done' : ''} key={label}>
            <span>{step > i + 1 ? <CheckCircle2 size={17} /> : `0${i + 1}`}</span>
            <strong>{label}</strong>
            {i < 2 && <i />}
          </div>
        ))}
      </div>
      <FormError message={error} />
      {!draft ? (
        <section className="panel upload-panel">
          <div className="panel-header">
            <div>
              <h3>Bring your financial data together</h3>
              <p>Upload journal lines, map your columns, and validate before posting.</p>
            </div>
            <a className="button button-secondary" href="/samples/transactions.csv" download>
              <Download size={15} /> Sample CSV
            </a>
          </div>
          <div className="upload-content">
            <Field label="Import into entity">
              <select
                value={entityId}
                disabled={busy}
                onChange={(e) => setEntityId(e.target.value)}
              >
                <option value="" disabled>
                  Select an active entity
                </option>
                {boot.entities
                  .filter((e) => e.status === 'active')
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
              </select>
            </Field>
            <div
              className={`dropzone ${dragging ? 'dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void upload(e.dataTransfer.files[0]);
              }}
            >
              <span className="upload-icon">
                <UploadCloud size={30} />
              </span>
              <h3>{busy ? 'Reading your file…' : 'Drop your financial file here'}</h3>
              <p>or choose a file from your computer</p>
              <button
                className="button button-primary"
                disabled={busy || !entityId}
                onClick={() => fileRef.current?.click()}
              >
                {busy ? 'Uploading…' : 'Browse files'}
              </button>
              <small>CSV or XLSX · 2 MB maximum · 5,000 data rows · one worksheet</small>
              <input
                ref={fileRef}
                type="file"
                hidden
                accept=".csv,.xlsx"
                aria-label="Choose financial import file"
                onChange={(e) => void upload(e.target.files?.[0])}
              />
            </div>
            <div className="notice notice-blue">
              <Info size={18} />
              <span>
                Use YYYY-MM-DD dates, plain numbers without ₹ symbols or separators, and common
                chart account codes. Each date/reference group must balance. Cash-flow values:{' '}
                <code>operating</code>, <code>investing</code>, <code>financing</code>, or{' '}
                <code>none</code>. Legacy XLS, formulas, macros, and multiple worksheets are not
                supported.
              </span>
            </div>
          </div>
        </section>
      ) : (
        <>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h3>{draft.fileName}</h3>
                <p>
                  {boot.entities.find((e) => e.id === draft.entityId)?.name} · {draft.rowCount} rows
                  · {draft.journalCount} journals
                </p>
              </div>
              <div className="button-group">
                <Badge
                  tone={
                    draft.status === 'completed'
                      ? 'green'
                      : draft.status === 'invalid'
                        ? 'red'
                        : 'blue'
                  }
                >
                  {draft.status}
                </Badge>
                <button
                  className="button button-secondary"
                  disabled={busy}
                  onClick={() => {
                    setDraft(null);
                    setError('');
                  }}
                >
                  New upload
                </button>
              </div>
            </div>
            {draft.status !== 'completed' && (
              <div className="mapping-content">
                <h4>Match source columns to the common format</h4>
                <div className="mapping-grid">
                  {fields.map((field) => (
                    <Field
                      label={`${labels[field]}${required.includes(field) ? ' *' : ''}`}
                      key={field}
                    >
                      <select
                        value={mapping[field] || ''}
                        onChange={(e) => {
                          setMapping({ ...mapping, [field]: e.target.value });
                          setDraft({ ...draft, status: 'mapping' });
                        }}
                      >
                        <option value="">
                          {required.includes(field)
                            ? 'Select a source column'
                            : 'Not mapped (optional)'}
                        </option>
                        {draft.headers.map((header) => (
                          <option value={header} key={header}>
                            {header}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ))}
                </div>
                <div className="mapping-actions">
                  <p className="muted small">
                    Account values must match the common chart. Validation never posts data.
                  </p>
                  <button
                    className="button button-secondary"
                    onClick={() => void validate()}
                    disabled={busy}
                  >
                    {busy ? 'Processing…' : 'Validate & preview'}
                  </button>
                </div>
              </div>
            )}
          </section>
          {!!draft.errors.length && (
            <section className="validation-errors" role="alert">
              <h3>
                {draft.errors.length} validation issue{draft.errors.length !== 1 ? 's' : ''} shown
              </h3>
              <p>
                Correct mapping, or fix the original file and start a new upload. No journals have
                been posted.
              </p>
              <ul>
                {draft.errors.map((issue, i) => (
                  <li key={i}>
                    <strong>
                      Row {issue.row} · {issue.field}
                    </strong>
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!!draft.preview.length && (
            <DataTable
              title="Data preview"
              description={`Showing the first ${draft.preview.length} of ${draft.rowCount} rows. Validation covers the entire file.`}
              rows={draft.preview}
              columns={previewColumns}
              rowKey={(r) => String(r.row)}
              pageSize={8}
            />
          )}
          {draft.status === 'ready' && (
            <div className="commit-bar">
              <div>
                <CheckCircle2 size={23} />
                <span>
                  <strong>Validation passed</strong>
                  <small>
                    {draft.journalCount} balanced journals ready. Duplicate checks run again when
                    you commit.
                  </small>
                </span>
              </div>
              <button
                className="button button-primary"
                disabled={busy}
                onClick={() => void commit()}
              >
                {busy ? 'Importing…' : 'Confirm & import'} <ArrowRight size={16} />
              </button>
            </div>
          )}
          {draft.status === 'completed' && (
            <div className="notice notice-green">
              <CheckCircle2 size={21} />
              Import completed. The ledger and financial reports now include these journals when the
              entity and dates match your report filters.
            </div>
          )}
        </>
      )}
      <DataTable
        title="Import history"
        description="Track uploads, validation, and posting status"
        columns={historyColumns}
        rows={imports}
        rowKey={(i) => i.id}
      />
    </>
  );
}
