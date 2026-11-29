'use client';
import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, ApiError, type Boot, type Entity, type User } from '@/lib/api';
import { CheckList, Field, FormError } from './ui';

function errorMessage(error: unknown) {
  if (error instanceof ApiError)
    return [
      error.message,
      ...(error.details || []).map((d) => (typeof d === 'string' ? d : JSON.stringify(d))),
    ].join(' ');
  return error instanceof Error ? error.message : 'Unable to save. Please try again.';
}
function Actions({
  busy,
  onClose,
  label = 'Save changes',
}: {
  busy: boolean;
  onClose: () => void;
  label?: string;
}) {
  return (
    <footer className="form-actions">
      <button type="button" className="button button-secondary" onClick={onClose}>
        Cancel
      </button>
      <button className="button button-primary" disabled={busy}>
        {busy ? 'Saving…' : label}
      </button>
    </footer>
  );
}
export function EntityForm({
  boot,
  entity,
  onSaved,
  onClose,
}: {
  boot: Boot;
  entity?: Entity;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [assigned, setAssigned] = useState(
    boot.users.filter((u) => entity && u.entityIds.includes(entity.id)).map((u) => u.id),
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(`/entities${entity ? `/${entity.id}` : ''}`, {
        method: entity ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...values,
          parentId: values.parentId || null,
          currency: 'INR',
          financialYearStartMonth: 4,
          userIds: assigned,
        }),
      });
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="form-body">
      <FormError message={error} />
      <div className="form-grid">
        <Field label="Company / entity name *">
          <input
            name="name"
            required
            maxLength={120}
            placeholder="e.g. Horizon Technologies"
            defaultValue={entity?.name}
          />
        </Field>
        <Field label="Parent company">
          <select name="parentId" defaultValue={entity?.parentId || ''}>
            <option value="">Independent / parent company</option>
            {boot.entities
              .filter((e) => e.id !== entity?.id)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Industry">
          <input
            name="industry"
            maxLength={100}
            placeholder="e.g. Technology"
            defaultValue={entity?.industry}
          />
        </Field>
        <Field label="Finance email">
          <input
            name="email"
            type="email"
            placeholder="finance@example.test"
            defaultValue={entity?.email}
          />
        </Field>
        <Field label="Currency">
          <select disabled aria-label="Currency">
            <option>INR — Indian Rupee</option>
          </select>
        </Field>
        <Field label="Financial year">
          <select disabled aria-label="Financial year">
            <option>April – March</option>
          </select>
        </Field>
        <Field label="Registration reference" hint="Optional. Use fictional details in this demo.">
          <input
            name="registrationNumber"
            maxLength={80}
            defaultValue={entity?.registrationNumber}
            placeholder="Demo registration reference"
          />
        </Field>
        <Field label="Status">
          <select name="status" defaultValue={entity?.status || 'active'}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Field>
        <Field label="Address" className="span-2">
          <textarea
            name="address"
            rows={2}
            maxLength={500}
            defaultValue={entity?.address}
            placeholder="Registered business address"
          />
        </Field>
      </div>
      <div className="field">
        <span>Assign users</span>
        <CheckList items={boot.users} selected={assigned} onChange={setAssigned} />
        <small>Administrators always have access to all entities.</small>
      </div>
      <Actions busy={busy} onClose={onClose} label={entity ? 'Save entity' : 'Create entity'} />
    </form>
  );
}
export function UserForm({
  boot,
  user,
  onSaved,
  onClose,
}: {
  boot: Boot;
  user?: User;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [assigned, setAssigned] = useState(user?.entityIds || []);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(`/users${user ? `/${user.id}` : ''}`, {
        method: user ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...values,
          role: user?.demoIdentity ? user.role : values.role,
          status: user?.demoIdentity ? user.status : values.status,
          entityIds: assigned,
        }),
      });
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="form-body">
      <div className="notice notice-amber">
        Profiles and permissions work. SMS invitations and mobile OTP are not connected; only the
        two built-in demo identities can sign in.
      </div>
      <FormError message={error} />
      <div className="form-grid">
        <Field label="Full name *">
          <input name="name" required maxLength={120} defaultValue={user?.name} />
        </Field>
        <Field label="Email address *">
          <input name="email" type="email" required defaultValue={user?.email} />
        </Field>
        <Field label="Role">
          <select name="role" defaultValue={user?.role || 'user'} disabled={user?.demoIdentity}>
            <option value="user">User — assigned entities</option>
            <option value="admin">Admin — all entities</option>
          </select>
        </Field>
        <Field label="Status">
          <select
            name="status"
            defaultValue={user?.status || 'active'}
            disabled={user?.demoIdentity}
          >
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </Field>
      </div>
      <div className="field">
        <span>Entity access</span>
        <CheckList items={boot.entities} selected={assigned} onChange={setAssigned} />
        <small>
          Users can view reports and import data for assigned entities. Only admins can manage
          accounts, adjustments, entities, and users.
        </small>
      </div>
      <Actions busy={busy} onClose={onClose} label={user ? 'Save user' : 'Create profile'} />
    </form>
  );
}
export function AccountForm({ onSaved, onClose }: { onSaved: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(event.currentTarget);
    try {
      await api('/accounts', {
        method: 'POST',
        body: JSON.stringify({
          code: form.get('code'),
          name: form.get('name'),
          type: form.get('type'),
          isCash: form.get('isCash') === 'on',
        }),
      });
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="form-body">
      <FormError message={error} />
      <div className="notice notice-blue">
        This is the common chart used by all entities. Existing posted accounts are immutable in
        this demo.
      </div>
      <div className="form-grid">
        <Field label="Account code *">
          <input name="code" required pattern="[0-9]{4,8}" placeholder="e.g. 5400" />
        </Field>
        <Field label="Account name *">
          <input name="name" maxLength={120} required placeholder="e.g. Professional services" />
        </Field>
        <Field label="Account type">
          <select name="type">
            <option value="expense">Expense</option>
            <option value="revenue">Revenue</option>
            <option value="asset">Asset</option>
            <option value="liability">Liability</option>
            <option value="equity">Equity</option>
          </select>
        </Field>
      </div>
      <label className="checkbox-label">
        <input name="isCash" type="checkbox" /> Cash / bank account (assets only)
      </label>
      <Actions busy={busy} onClose={onClose} label="Create account" />
    </form>
  );
}
type JournalLine = {
  key: number;
  accountCode: string;
  debit: string;
  credit: string;
  counterpartyEntityId: string;
};
export function JournalForm({
  boot,
  onSaved,
  onClose,
}: {
  boot: Boot;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [lines, setLines] = useState<JournalLine[]>([
    { key: 1, accountCode: '5200', debit: '', credit: '', counterpartyEntityId: '' },
    { key: 2, accountCode: '2000', debit: '', credit: '', counterpartyEntityId: '' },
  ]);
  const [entityId, setEntityId] = useState(
    boot.entities.find((e) => e.status === 'active')?.id || '',
  );
  function change(key: number, field: keyof Omit<JournalLine, 'key'>, value: string) {
    setLines(lines.map((line) => (line.key === key ? { ...line, [field]: value } : line)));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const form = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api('/journals', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          entityId,
          lines: lines.map(({ accountCode, debit, credit, counterpartyEntityId }) => ({
            accountCode,
            debit: debit || '0',
            credit: credit || '0',
            counterpartyEntityId: counterpartyEntityId || null,
          })),
        }),
      });
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="form-body">
      <div className="notice notice-amber">
        Posted journals cannot be edited or deleted. Correct errors with a reversing journal. Debit
        and credit totals must match; the server checks exact decimal amounts.
      </div>
      <FormError message={error} />
      <div className="form-grid">
        <Field label="Entity *">
          <select required value={entityId} onChange={(e) => setEntityId(e.target.value)}>
            {boot.entities
              .filter((e) => e.status === 'active')
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Posting date *">
          <input name="date" type="date" defaultValue="2026-03-31" required />
        </Field>
        <Field label="Reference *">
          <input name="reference" required maxLength={80} placeholder="ADJ-2026-001" />
        </Field>
        <Field label="Cash-flow category">
          <select name="cashFlowCategory" defaultValue="none">
            <option value="none">None — does not change cash</option>
            <option value="operating">Operating</option>
            <option value="investing">Investing</option>
            <option value="financing">Financing</option>
          </select>
        </Field>
        <Field label="Description *" className="span-2">
          <input
            name="description"
            maxLength={500}
            required
            placeholder="Explain the reason for this adjustment"
          />
        </Field>
      </div>
      <div className="journal-lines">
        {lines.map((line, i) => (
          <div className="journal-line" key={line.key}>
            <span className="line-number">{i + 1}</span>
            <Field label="Account">
              <select
                aria-label={`Line ${i + 1} account`}
                value={line.accountCode}
                onChange={(e) => change(line.key, 'accountCode', e.target.value)}
              >
                {boot.accounts.map((a) => (
                  <option key={a.code} value={a.code}>
                    {a.code} · {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Debit ₹">
              <input
                type="number"
                aria-label={`Line ${i + 1} debit`}
                min="0"
                max="999999999999.99"
                step="0.01"
                value={line.debit}
                onChange={(e) => change(line.key, 'debit', e.target.value)}
                placeholder="0.00"
              />
            </Field>
            <Field label="Credit ₹">
              <input
                type="number"
                aria-label={`Line ${i + 1} credit`}
                min="0"
                max="999999999999.99"
                step="0.01"
                value={line.credit}
                onChange={(e) => change(line.key, 'credit', e.target.value)}
                placeholder="0.00"
              />
            </Field>
            <button
              type="button"
              className="icon-button danger"
              disabled={lines.length <= 2}
              onClick={() => setLines(lines.filter((l) => l.key !== line.key))}
              aria-label={`Remove line ${i + 1}`}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="button button-secondary"
        disabled={lines.length >= 100}
        onClick={() =>
          setLines([
            ...lines,
            {
              key: Math.max(...lines.map((l) => l.key)) + 1,
              accountCode: boot.accounts[0]?.code || '',
              debit: '',
              credit: '',
              counterpartyEntityId: '',
            },
          ])
        }
      >
        <Plus size={16} /> Add line
      </button>
      <Actions busy={busy} onClose={onClose} label="Post balanced journal" />
    </form>
  );
}
