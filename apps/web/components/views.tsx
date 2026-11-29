'use client';
import { useState, type ReactNode } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  FileCheck2,
  Layers3,
  List,
  MoreHorizontal,
  Plus,
  ShieldCheck,
  Wallet,
  TrendingUp,
  Receipt,
  LayoutGrid,
  Pencil,
  UploadCloud,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  formatDate,
  formatMoney,
  initials,
  type Account,
  type AccountBalance,
  type Activity,
  type Boot,
  type Entity,
  type EntityPerformance,
  type ImportDraft,
  type LedgerLine,
  type Report,
  type User,
} from '@/lib/api';
import { Badge, DataTable, Empty, ExportButtons, type Column } from './ui';

const palette = ['#ce292d', '#ee7772', '#eeb3a2', '#e7cfb4', '#9aa8a0'];
export function Metrics({ report }: { report: Report }) {
  const cards = [
    {
      label: 'Companies',
      value: String(report.entityCount).padStart(2, '0'),
      detail: `${report.activeEntities} active entities`,
      icon: Building2,
      amount: false,
    },
    {
      label: 'Total assets',
      value: report.summary.assets,
      detail: 'At the end of the period',
      icon: Wallet,
      amount: true,
    },
    {
      label: 'Total liabilities',
      value: report.summary.liabilities,
      detail: 'At the end of the period',
      icon: Layers3,
      amount: true,
    },
    {
      label: 'Revenue',
      value: report.summary.revenue,
      detail: 'Recognized in this period',
      icon: TrendingUp,
      amount: true,
    },
    {
      label: 'Expenses',
      value: report.summary.expenses,
      detail: 'Recorded in this period',
      icon: Receipt,
      amount: true,
    },
    {
      label: 'Net profit',
      value: report.summary.profit,
      detail: 'Revenue less expenses',
      icon: CircleDollarSign,
      amount: true,
    },
  ];
  return (
    <div className="metrics-grid">
      {cards.map((card, i) => (
        <article
          className={`metric-card ${i === 5 ? 'metric-featured' : ''}`}
          key={card.label}
          style={{ animationDelay: `${i * 45}ms` }}
        >
          <div className="metric-top">
            <span>{card.label}</span>
            <card.icon size={17} />
          </div>
          <strong className="metric-value">
            {card.amount ? formatMoney(card.value, true) : card.value}
          </strong>
          <div className="metric-detail">
            {i === 5 && (
              <span className={Number(card.value) >= 0 ? 'status-dot green' : 'status-dot red'} />
            )}
            {card.detail}
          </div>
        </article>
      ))}
    </div>
  );
}
export const performanceColumns: Column<EntityPerformance>[] = [
  {
    key: 'name',
    label: 'Company / entity',
    value: (e) => e.name,
    render: (e) => (
      <div className="entity-cell">
        <span className="entity-avatar">{initials(e.name)}</span>
        <span>
          <strong>{e.name.replace(' (Demo)', '')}</strong>
          <small>{e.code}</small>
        </span>
      </div>
    ),
  },
  {
    key: 'revenue',
    label: 'Revenue',
    value: (e) => Number(e.revenue),
    render: (e) => formatMoney(e.revenue),
    numeric: true,
  },
  {
    key: 'expenses',
    label: 'Expenses',
    value: (e) => Number(e.expenses),
    render: (e) => formatMoney(e.expenses),
    numeric: true,
  },
  {
    key: 'profit',
    label: 'Net profit',
    value: (e) => Number(e.profit),
    render: (e) => (
      <span className={Number(e.profit) >= 0 ? 'text-green' : 'text-red'}>
        {formatMoney(e.profit)}
      </span>
    ),
    numeric: true,
  },
  {
    key: 'status',
    label: 'Status',
    value: (e) => e.status,
    render: (e) => (
      <Badge tone={e.status === 'active' ? 'green' : 'neutral'}>
        <span className="status-dot" />
        {e.status}
      </Badge>
    ),
  },
];
export function Overview({
  report,
  boot,
  imports,
  activities,
  navigate,
}: {
  report: Report;
  boot: Boot;
  imports: ImportDraft[];
  activities: Activity[];
  navigate: (path: string) => void;
}) {
  const chart = report.monthly.map((m) => ({
    ...m,
    name: new Date(`${m.month}-01T00:00:00Z`).toLocaleDateString('en-IN', {
      month: 'short',
      timeZone: 'UTC',
    }),
    revenue: Number(m.revenue),
    expenses: Number(m.expenses),
  }));
  const expenses = report.periodAccounts
    .filter((a) => a.type === 'expense' && Number(a.balance) > 0)
    .map((a) => ({ name: a.name, value: Number(a.balance) }));
  const pending = imports.filter((i) => i.status !== 'completed');
  return (
    <>
      <div className="welcome-strip">
        <div>
          <span className="eyebrow">
            <span className="status-dot red" /> YOUR FINANCES, CONNECTED
          </span>
          <h2>
            A clearer picture.
            <br />
            <span>Better decisions.</span>
          </h2>
          <p>Every entity. Every number. One connected workspace.</p>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-card art-card-back">
            <Layers3 size={24} />
            <span>Connected entities</span>
            <b>{report.entityCount}</b>
          </div>
          <div className="art-card art-card-front">
            <div className="art-card-icon">
              <TrendingUp size={18} />
            </div>
            <span>Group performance</span>
            <b>{formatMoney(report.summary.revenue, true)}</b>
            <div className="mini-bars">
              {[30, 45, 39, 60, 51, 72, 64, 87, 77, 100].map((v, i) => (
                <i key={i} style={{ height: `${v}%` }} />
              ))}
            </div>
          </div>
          <span className="art-spark spark-one">+</span>
          <span className="art-spark spark-two">+</span>
        </div>
      </div>
      <Metrics report={report} />
      <div className="chart-grid">
        <section className="panel revenue-panel">
          <div className="panel-header">
            <div>
              <h3>Revenue & expenses</h3>
              <p>Your financial performance over time</p>
            </div>
            <Badge>INR</Badge>
          </div>
          <div className="chart-legend">
            <span>
              <i style={{ background: '#cf292d' }} /> Revenue{' '}
              <b>{formatMoney(report.summary.revenue, true)}</b>
            </span>
            <span>
              <i style={{ background: '#b7c1c7' }} /> Expenses{' '}
              <b>{formatMoney(report.summary.expenses, true)}</b>
            </span>
          </div>
          {chart.length ? (
            <div className="area-chart" role="img" aria-label="Monthly revenue and expenses chart">
              <ResponsiveContainer width="100%" height={245}>
                <AreaChart data={chart} margin={{ top: 15, right: 10, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ce292d" stopOpacity={0.19} />
                      <stop offset="100%" stopColor="#ce292d" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expense-fill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#94a3b8" stopOpacity={0.12} />
                      <stop offset="100%" stopColor="#94a3b8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                  <XAxis
                    dataKey="name"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    dy={9}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fill: 'var(--muted)', fontSize: 10 }}
                    tickFormatter={(v: number) => formatMoney(v, true)}
                    width={65}
                  />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      color: 'var(--text)',
                    }}
                    formatter={(v) => formatMoney(Number(v))}
                  />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#a8b4bc"
                    strokeWidth={2}
                    fill="url(#expense-fill)"
                  />
                  <Area
                    isAnimationActive={false}
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#ce292d"
                    strokeWidth={2.5}
                    fill="url(#revenue-fill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty title="No entries in this period" />
          )}
        </section>
        <section className="panel expense-panel">
          <div className="panel-header">
            <div>
              <h3>Expense breakdown</h3>
              <p>Positive expense account balances</p>
            </div>
            <Receipt size={17} className="muted" />
          </div>
          {expenses.length ? (
            <>
              <div className="donut-wrap" role="img" aria-label="Expense breakdown chart">
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie
                      isAnimationActive={false}
                      data={expenses}
                      innerRadius={60}
                      outerRadius={82}
                      paddingAngle={4}
                      dataKey="value"
                      stroke="none"
                    >
                      {expenses.map((_, i) => (
                        <Cell key={i} fill={palette[i % palette.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: 12,
                      }}
                      formatter={(v) => formatMoney(Number(v))}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <span>Total expenses</span>
                  <strong>{formatMoney(report.summary.expenses, true)}</strong>
                </div>
              </div>
              <div className="expense-legend">
                {expenses.map((e, i) => (
                  <div key={e.name}>
                    <span>
                      <i style={{ background: palette[i % palette.length] }} />
                      {e.name}
                    </span>
                    <b>{formatMoney(e.value, true)}</b>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <Empty title="No expense balances" />
          )}
        </section>
      </div>
      <DataTable
        title="Entity performance"
        description="A shared view of your companies, without intercompany eliminations"
        columns={performanceColumns}
        rows={report.entityPerformance}
        rowKey={(e) => e.id}
        action={
          <button className="text-button" onClick={() => navigate('/entities')}>
            Manage entities <ArrowRight size={15} />
          </button>
        }
      />
      <div className="bottom-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h3>Recent activity</h3>
              <p>A traceable record of your workspace</p>
            </div>
            <button className="text-button" onClick={() => navigate('/audit')}>
              View all <ArrowRight size={14} />
            </button>
          </div>
          <div className="activity-list">
            {activities.slice(0, 4).map((a) => (
              <div className="activity-item" key={a.id}>
                <span className="activity-icon">
                  <FileCheck2 size={17} />
                </span>
                <div>
                  <strong>{a.action}</strong>
                  <p>{a.detail}</p>
                  <small>
                    {a.actorName} · {formatDate(a.createdAt)}
                  </small>
                </div>
              </div>
            ))}
            {!activities.length && <p className="muted">No activity visible to this profile.</p>}
          </div>
        </section>
        <section className="panel tasks-panel">
          <div className="panel-header">
            <div>
              <h3>Workspace checklist</h3>
              <p>Keep the essentials moving</p>
            </div>
            <Badge tone={pending.length ? 'amber' : 'green'}>{pending.length} pending</Badge>
          </div>
          <button className="task-row" onClick={() => navigate('/data/imports')}>
            <span className={pending.length ? 'task-icon amber' : 'task-icon'}>
              {pending.length ? <Clock3 size={19} /> : <CheckCircle2 size={19} />}
            </span>
            <span>
              <strong>
                {pending.length
                  ? `Review ${pending.length} pending import${pending.length > 1 ? 's' : ''}`
                  : 'All imports up to date'}
              </strong>
              <small>
                {pending.length
                  ? 'Resolve validation and commit ready data'
                  : 'Upload a file to add financial records'}
              </small>
            </span>
            <ChevronRight size={16} />
          </button>
          <div className="task-row">
            <span className="task-icon">
              <ShieldCheck size={19} />
            </span>
            <span>
              <strong>
                {Number(report.summary.balanceCheck) === 0
                  ? 'Balance sheet reconciles'
                  : 'Balance difference detected'}
              </strong>
              <small>
                Assets − liabilities − equity: {formatMoney(report.summary.balanceCheck)}
              </small>
            </span>
          </div>
          <div className="task-row">
            <span className="task-icon">
              <Building2 size={19} />
            </span>
            <span>
              <strong>
                {boot.storage === 'mongodb' ? 'MongoDB connected' : 'Temporary demo storage'}
              </strong>
              <small>
                {boot.storage === 'mongodb'
                  ? 'Data persists across application restarts'
                  : 'Data resets when the API restarts'}
              </small>
            </span>
          </div>
          <button
            className="button button-secondary full-width"
            onClick={() => navigate('/data/imports')}
          >
            <UploadCloud size={16} /> Go to import center
          </button>
        </section>
      </div>
    </>
  );
}
export function EntitiesView({
  boot,
  onAdd,
  onEdit,
  onView,
  onExplore,
}: {
  boot: Boot;
  onAdd: () => void;
  onEdit: (e: Entity) => void;
  onView: (e: Entity) => void;
  onExplore: (e: Entity) => void;
}) {
  const [layout, setLayout] = useState<'grid' | 'list'>('grid'),
    [search, setSearch] = useState('');
  const entities = boot.entities.filter((e) =>
    `${e.name} ${e.code} ${e.industry}`.toLowerCase().includes(search.toLowerCase()),
  );
  const columns: Column<Entity>[] = [
    {
      key: 'name',
      label: 'Company',
      value: (e) => e.name,
      render: (e) => (
        <button className="table-link" onClick={() => onView(e)}>
          {e.name}
        </button>
      ),
    },
    {
      key: 'code',
      label: 'Entity ID',
      value: (e) => e.code,
      render: (e) => <span className="mono">{e.code}</span>,
    },
    {
      key: 'parent',
      label: 'Parent company',
      render: (e) =>
        boot.entities.find((p) => p.id === e.parentId)?.name ||
        (e.parentId ? 'Outside your access' : 'Parent / independent'),
    },
    {
      key: 'status',
      label: 'Status',
      value: (e) => e.status,
      render: (e) => <Badge tone={e.status === 'active' ? 'green' : 'neutral'}>{e.status}</Badge>,
    },
    {
      key: 'action',
      label: 'Actions',
      render: (e) => (
        <button
          className="text-button"
          onClick={() => (boot.user.role === 'admin' ? onEdit(e) : onView(e))}
        >
          {boot.user.role === 'admin' ? 'Edit profile' : 'View profile'} <ArrowRight size={14} />
        </button>
      ),
    },
  ];
  return (
    <>
      <div className="section-banner">
        <span className="large-icon">
          <Building2 size={27} />
        </span>
        <div>
          <h3>Your business, connected.</h3>
          <p>Manage company profiles, relationships, and access in one place.</p>
        </div>
        <Badge>{boot.entities.length} entities</Badge>
      </div>
      <div className="section-toolbar">
        <div className="search-input">
          <input
            aria-label="Search companies"
            placeholder="Search companies or entity ID…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="button-group">
          <div className="segmented">
            <button
              className={layout === 'grid' ? 'selected' : ''}
              onClick={() => setLayout('grid')}
              aria-label="Grid view"
            >
              <LayoutGrid size={17} />
            </button>
            <button
              className={layout === 'list' ? 'selected' : ''}
              onClick={() => setLayout('list')}
              aria-label="List view"
            >
              <List size={17} />
            </button>
          </div>
          {boot.user.role === 'admin' && (
            <button className="button button-primary" onClick={onAdd}>
              <Plus size={16} /> Add entity
            </button>
          )}
        </div>
      </div>
      {layout === 'list' ? (
        <DataTable columns={columns} rows={entities} rowKey={(e) => e.id} />
      ) : entities.length ? (
        <div className="entity-grid">
          {entities.map((e, index) => (
            <article className="panel entity-card" key={e.id}>
              <div className="entity-card-top">
                <span className={`entity-avatar avatar-color-${index % 4}`}>
                  {initials(e.name)}
                </span>
                <Badge tone={e.status === 'active' ? 'green' : 'neutral'}>
                  <span className="status-dot" />
                  {e.status}
                </Badge>
              </div>
              <button className="entity-title" onClick={() => onView(e)}>
                {e.name.replace(' (Demo)', '')}
              </button>
              <p>{e.industry || 'Industry not specified'}</p>
              <div className="entity-properties">
                <span>
                  Entity ID <b>{e.code}</b>
                </span>
                <span>
                  Relationship <b>{e.parentId ? 'Subsidiary' : 'Parent / independent'}</b>
                </span>
                <span>
                  Financial year <b>April – March · INR</b>
                </span>
              </div>
              <footer>
                <button className="text-button" onClick={() => onExplore(e)}>
                  Explore financials <ArrowUpRight size={15} />
                </button>
                <button
                  className="icon-button"
                  aria-label={`${boot.user.role === 'admin' ? 'Edit' : 'View'} ${e.name}`}
                  onClick={() => (boot.user.role === 'admin' ? onEdit(e) : onView(e))}
                >
                  {boot.user.role === 'admin' ? <Pencil size={16} /> : <MoreHorizontal size={16} />}
                </button>
              </footer>
            </article>
          ))}
          {boot.user.role === 'admin' && (
            <button className="entity-add-card" onClick={onAdd}>
              <span>
                <Plus size={25} />
              </span>
              <h3>Add a new entity</h3>
              <p>Bring another company into your workspace</p>
            </button>
          )}
        </div>
      ) : (
        <Empty title="No entities found" />
      )}
    </>
  );
}
export function EntityProfile({
  entity,
  boot,
  onEdit,
}: {
  entity: Entity;
  boot: Boot;
  onEdit: () => void;
}) {
  return (
    <div className="form-body">
      <div className="profile-heading">
        <span className="entity-avatar">{initials(entity.name)}</span>
        <div>
          <h3>{entity.name}</h3>
          <p>
            {entity.code} · {entity.industry || 'Industry not specified'}
          </p>
        </div>
      </div>
      <dl className="detail-grid">
        {Object.entries({
          Status: entity.status,
          Currency: entity.currency,
          'Financial year': 'April – March',
          Parent:
            boot.entities.find((e) => e.id === entity.parentId)?.name ||
            (entity.parentId ? 'Outside your access' : 'Independent / parent'),
          Email: entity.email || 'Not provided',
          Address: entity.address || 'Not provided',
          'Registration reference': entity.registrationNumber || 'Not provided',
          Created: formatDate(entity.createdAt),
        }).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {boot.user.role === 'admin' && (
        <button className="button button-primary" onClick={onEdit}>
          <Pencil size={15} /> Edit entity
        </button>
      )}
    </div>
  );
}
export function AccountsView({ boot, onAdd }: { boot: Boot; onAdd: () => void }) {
  const columns: Column<Account>[] = [
    {
      key: 'code',
      label: 'Account code',
      value: (a) => a.code,
      render: (a) => <span className="mono">{a.code}</span>,
    },
    {
      key: 'name',
      label: 'Account name',
      value: (a) => a.name,
      render: (a) => <strong>{a.name}</strong>,
    },
    {
      key: 'type',
      label: 'Classification',
      value: (a) => a.type,
      render: (a) => (
        <Badge tone={a.type === 'revenue' ? 'green' : a.type === 'expense' ? 'amber' : 'blue'}>
          {a.type}
        </Badge>
      ),
    },
    {
      key: 'cash',
      label: 'Cash / bank',
      render: (a) =>
        a.isCash ? <Badge tone="green">Yes</Badge> : <span className="muted">—</span>,
    },
    { key: 'scope', label: 'Scope', render: () => 'All entities · common chart' },
  ];
  return (
    <>
      <div className="notice notice-blue">
        <Layers3 size={18} /> Imported account codes are mapped to this common chart. Custom source
        columns can be mapped during import; source account codes must already match a common
        account.
      </div>
      <DataTable
        title="Common chart of accounts"
        description="One consistent classification across your companies"
        columns={columns}
        rows={boot.accounts}
        rowKey={(a) => a.id}
        action={
          boot.user.role === 'admin' && (
            <button className="button button-primary" onClick={onAdd}>
              <Plus size={16} /> Add account
            </button>
          )
        }
      />
    </>
  );
}
export function LedgerView({
  report,
  adjustments = false,
  admin,
  onAdd,
  query,
}: {
  report: Report;
  adjustments?: boolean;
  admin: boolean;
  onAdd: () => void;
  query: string;
}) {
  const rows = adjustments
    ? report.ledger.filter((line) => line.source === 'adjustment')
    : report.ledger;
  const columns: Column<LedgerLine>[] = [
    {
      key: 'date',
      label: 'Date',
      value: (l) => l.date,
      render: (l) => <span className="nowrap">{formatDate(l.date)}</span>,
    },
    {
      key: 'reference',
      label: 'Reference',
      value: (l) => l.reference,
      render: (l) => (
        <span>
          <strong className="mono">{l.reference}</strong>
          <small className="cell-subtitle">{l.description}</small>
        </span>
      ),
    },
    {
      key: 'entity',
      label: 'Entity',
      value: (l) => l.entity,
      render: (l) => l.entity.replace(' (Demo)', ''),
    },
    {
      key: 'account',
      label: 'Account',
      value: (l) => l.accountCode,
      render: (l) => (
        <span>
          {l.accountName}
          <small className="cell-subtitle mono">{l.accountCode}</small>
        </span>
      ),
    },
    {
      key: 'debit',
      label: 'Debit',
      value: (l) => Number(l.debit),
      render: (l) => (Number(l.debit) ? formatMoney(l.debit) : <span className="muted">—</span>),
      numeric: true,
    },
    {
      key: 'credit',
      label: 'Credit',
      value: (l) => Number(l.credit),
      render: (l) => (Number(l.credit) ? formatMoney(l.credit) : <span className="muted">—</span>),
      numeric: true,
    },
  ];
  return (
    <>
      <div className="notice notice-blue">
        <ShieldCheck size={18} />
        {adjustments
          ? 'Adjustments are balanced, append-only journals. Post a reversing entry to correct an error.'
          : 'Posted journal lines for the selected entities and date range. All amounts are in INR.'}
      </div>
      <DataTable
        title={adjustments ? 'Financial adjustments' : 'General ledger'}
        columns={columns}
        rows={rows}
        rowKey={(l) => l.id}
        pageSize={12}
        action={
          <div className="button-group">
            <ExportButtons type="ledger" query={query} />
            {adjustments && admin && (
              <button className="button button-primary" onClick={onAdd}>
                <Plus size={15} /> Post adjustment
              </button>
            )}
          </div>
        }
      />
    </>
  );
}
export function ReportView({
  kind,
  report,
  query,
}: {
  kind: string;
  report: Report;
  query: string;
}) {
  const [combinedTab, setCombinedTab] = useState('entities');
  const amountColumn: Column<AccountBalance> = {
    key: 'balance',
    label: kind === 'pnl' ? 'Period amount (INR)' : 'Closing amount (INR)',
    value: (a) => Number(a.balance),
    render: (a) => formatMoney(a.balance),
    numeric: true,
  };
  const accountColumns: Column<AccountBalance>[] = [
    {
      key: 'code',
      label: 'Code',
      value: (a) => a.code,
      render: (a) => <span className="mono">{a.code}</span>,
    },
    {
      key: 'name',
      label: 'Account',
      value: (a) => a.name,
      render: (a) => <strong>{a.name}</strong>,
    },
    {
      key: 'type',
      label: 'Classification',
      value: (a) => a.type,
      render: (a) => (
        <Badge tone={a.type === 'revenue' ? 'green' : a.type === 'expense' ? 'amber' : 'blue'}>
          {a.type}
        </Badge>
      ),
    },
    amountColumn,
  ];
  if (kind === 'trial-balance') {
    const columns = accountColumns.slice(0, 3).concat([
      {
        key: 'debit',
        label: 'Closing debit (INR)',
        numeric: true,
        value: (a: AccountBalance) => Math.max(0, Number(a.netDebit)),
        render: (a: AccountBalance) => (Number(a.netDebit) > 0 ? formatMoney(a.netDebit) : '—'),
      },
      {
        key: 'credit',
        label: 'Closing credit (INR)',
        numeric: true,
        value: (a: AccountBalance) => Math.max(0, -Number(a.netDebit)),
        render: (a: AccountBalance) =>
          Number(a.netDebit) < 0 ? formatMoney(-Number(a.netDebit)) : '—',
      },
    ]);
    return (
      <>
        <div className="notice notice-green">
          <CheckCircle2 size={18} />
          Cumulative closing trial balance as of {formatDate(report.to)}. Period revenue and expense
          accounts remain unclosed in this demo.
        </div>
        <DataTable
          title="Trial balance"
          description={`Closing account balances through ${formatDate(report.to)} · INR`}
          rows={report.closingAccounts}
          columns={columns}
          rowKey={(a) => a.id}
          pageSize={16}
          action={<ExportButtons type={kind} query={query} />}
        />
      </>
    );
  }
  if (kind === 'cash-flow') {
    const rows = [
      {
        id: 'opening',
        label: 'Opening cash & bank',
        detail: 'Before the selected start date',
        value: report.cashFlow.opening,
      },
      {
        id: 'operating',
        label: 'Operating activities',
        detail: 'Net cash from operations',
        value: report.cashFlow.operating,
      },
      {
        id: 'investing',
        label: 'Investing activities',
        detail: 'Net cash from investing',
        value: report.cashFlow.investing,
      },
      {
        id: 'financing',
        label: 'Financing activities',
        detail: 'Net cash from financing',
        value: report.cashFlow.financing,
      },
      {
        id: 'net',
        label: 'Net change in cash',
        detail: 'Operating + investing + financing',
        value: report.cashFlow.netChange,
      },
      {
        id: 'closing',
        label: 'Closing cash & bank',
        detail: 'At the selected end date',
        value: report.cashFlow.closing,
      },
    ];
    return (
      <>
        <div className="summary-grid three">
          <Summary label="Opening cash" value={report.cashFlow.opening} />
          <Summary label="Net movement" value={report.cashFlow.netChange} />
          <Summary label="Closing cash" value={report.cashFlow.closing} />
        </div>
        <div className="notice notice-blue">
          Cash flows use each journal’s declared category. Split mixed-purpose payments into
          separate journals before import.
        </div>
        <DataTable
          title="Cash flow statement"
          description="Direct cash movement by assigned category · demonstration"
          rows={rows}
          rowKey={(r) => r.id}
          action={<ExportButtons type={kind} query={query} />}
          columns={[
            {
              key: 'label',
              label: 'Cash-flow item',
              value: (r) => r.label,
              render: (r) => (
                <span>
                  <strong>{r.label}</strong>
                  <small className="cell-subtitle">{r.detail}</small>
                </span>
              ),
            },
            {
              key: 'value',
              label: 'Amount (INR)',
              numeric: true,
              value: (r) => Number(r.value),
              render: (r) => (
                <strong className={Number(r.value) < 0 ? 'text-red' : ''}>
                  {formatMoney(r.value)}
                </strong>
              ),
            },
          ]}
        />
        <div className="notice notice-green">
          Reconciliation difference: {formatMoney(report.cashFlow.reconciliationDifference)}
        </div>
      </>
    );
  }
  if (kind === 'consolidated')
    return (
      <>
        <div className="notice notice-amber">
          <Layers3 size={20} />
          <span>
            <strong>Combined reporting, not formal consolidation.</strong> Select multiple entities
            using the entity filter. Totals are added together; no ownership adjustments, currency
            conversion, or intercompany eliminations are applied.
          </span>
        </div>
        <Metrics report={report} />
        <div className="report-tabs">
          {[
            { id: 'entities', name: 'Entity comparison' },
            { id: 'pnl', name: 'Combined P&L' },
            { id: 'balance-sheet', name: 'Combined balance sheet' },
            { id: 'cash-flow', name: 'Combined cash flow' },
          ].map((tab) => (
            <button
              key={tab.id}
              className={combinedTab === tab.id ? 'active' : ''}
              onClick={() => setCombinedTab(tab.id)}
            >
              {tab.name}
            </button>
          ))}
        </div>
        {combinedTab === 'entities' ? (
          <DataTable
            title="Combined entity performance"
            rows={report.entityPerformance}
            columns={performanceColumns}
            rowKey={(e) => e.id}
            action={<ExportButtons type="consolidated" query={query} />}
          />
        ) : (
          <ReportView kind={combinedTab} report={report} query={query} />
        )}
      </>
    );
  const isPnl = kind === 'pnl';
  const earnings: AccountBalance = {
    id: 'earnings',
    code: '—',
    name: 'Accumulated earnings (unclosed)',
    type: 'equity',
    isCash: false,
    debit: '0',
    credit: report.retainedEarnings,
    balance: report.retainedEarnings,
    netDebit: '0',
  };
  const rows = isPnl
    ? report.periodAccounts.filter((a) => ['revenue', 'expense'].includes(a.type))
    : [
        ...report.closingAccounts.filter((a) => ['asset', 'liability', 'equity'].includes(a.type)),
        earnings,
      ];
  return (
    <>
      <div className="summary-grid three">
        {isPnl ? (
          <>
            <Summary label="Total revenue" value={report.summary.revenue} />
            <Summary label="Total expenses" value={report.summary.expenses} />
            <Summary label="Net profit" value={report.summary.profit} featured />
          </>
        ) : (
          <>
            <Summary label="Assets" value={report.summary.assets} />
            <Summary label="Liabilities" value={report.summary.liabilities} />
            <Summary label="Equity incl. earnings" value={report.summary.equity} featured />
          </>
        )}
      </div>
      <DataTable
        title={isPnl ? 'Profit & loss statement' : 'Balance sheet'}
        description={
          isPnl
            ? `${formatDate(report.from)} – ${formatDate(report.to)} · period movements`
            : `As of ${formatDate(report.to)} · cumulative closing balances`
        }
        rows={rows}
        columns={accountColumns}
        rowKey={(a) => a.id}
        pageSize={16}
        action={<ExportButtons type={kind} query={query} />}
      />
      <div className="report-footnote">
        <ShieldCheck size={16} />
        {isPnl
          ? 'Net profit is revenue less recorded expenses. No statutory assurance; sample data does not model all tax or closing requirements.'
          : `Assets − liabilities − equity = ${formatMoney(report.summary.balanceCheck)}. Accumulated earnings are shown separately because period closing is not implemented.`}
      </div>
    </>
  );
}
function Summary({
  label,
  value,
  featured = false,
}: {
  label: string;
  value: string;
  featured?: boolean;
}) {
  return (
    <div className={`panel summary-card ${featured ? 'summary-featured' : ''}`}>
      <span>{label}</span>
      <strong>{formatMoney(value)}</strong>
    </div>
  );
}
export function UsersView({
  boot,
  onAdd,
  onEdit,
}: {
  boot: Boot;
  onAdd: () => void;
  onEdit: (u: User) => void;
}) {
  const columns: Column<User>[] = [
    {
      key: 'name',
      label: 'Team member',
      value: (u) => u.name,
      render: (u) => (
        <div className="entity-cell">
          <span className="user-avatar">{initials(u.name)}</span>
          <span>
            <strong>{u.name}</strong>
            <small>{u.email}</small>
          </span>
        </div>
      ),
    },
    {
      key: 'role',
      label: 'Role',
      value: (u) => u.role,
      render: (u) => (
        <Badge tone={u.role === 'admin' ? 'red' : 'blue'}>
          {u.role === 'admin' ? 'Administrator' : 'User'}
        </Badge>
      ),
    },
    {
      key: 'access',
      label: 'Entity access',
      render: (u) =>
        u.role === 'admin' ? 'All entities' : `${u.entityIds.length} assigned entities`,
    },
    {
      key: 'status',
      label: 'Status',
      value: (u) => u.status,
      render: (u) => <Badge tone={u.status === 'active' ? 'green' : 'neutral'}>{u.status}</Badge>,
    },
    {
      key: 'login',
      label: 'Sign-in',
      render: (u) => (u.demoIdentity ? 'Built-in demo identity' : 'Not enabled · SMS pending'),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (u) => (
        <button className="icon-button" onClick={() => onEdit(u)} aria-label={`Edit ${u.name}`}>
          <Pencil size={16} />
        </button>
      ),
    },
  ];
  return (
    <>
      <div className="notice notice-amber">
        <ShieldCheck size={18} />
        Demo login is intentionally public. Do not enter real mobile numbers, personal information,
        or confidential financial records.
      </div>
      <DataTable
        title="People & permissions"
        description="Manage roles and entity-level access"
        columns={columns}
        rows={boot.users}
        rowKey={(u) => u.id}
        action={
          <button className="button button-primary" onClick={onAdd}>
            <Plus size={16} /> Add user profile
          </button>
        }
      />
    </>
  );
}
export function AuditView({ activities }: { activities: Activity[] }) {
  const columns: Column<Activity>[] = [
    {
      key: 'date',
      label: 'Date / time',
      value: (a) => a.createdAt,
      render: (a) => (
        <span className="nowrap">
          {formatDate(a.createdAt)}
          <small className="cell-subtitle">
            {new Date(a.createdAt).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </small>
        </span>
      ),
    },
    { key: 'actor', label: 'Actor', value: (a) => a.actorName, render: (a) => a.actorName },
    {
      key: 'action',
      label: 'Action',
      value: (a) => a.action,
      render: (a) => <Badge tone="blue">{a.action}</Badge>,
    },
    { key: 'detail', label: 'Details', render: (a) => a.detail },
  ];
  return (
    <DataTable
      title="Audit history"
      description="Latest 200 visible events · application-level log, not tamper-proof archival"
      columns={columns}
      rows={activities}
      rowKey={(a) => a.id}
      pageSize={12}
    />
  );
}
export function SettingsView({ boot }: { boot: Boot }) {
  const sections: { title: string; content: ReactNode }[] = [
    {
      title: 'Workspace',
      content: (
        <dl className="settings-list">
          <div>
            <dt>Organization model</dt>
            <dd>Single business group, multiple entities</dd>
          </div>
          <div>
            <dt>Region / currency</dt>
            <dd>India · INR</dd>
          </div>
          <div>
            <dt>Financial year</dt>
            <dd>April – March</dd>
          </div>
          <div>
            <dt>Environment</dt>
            <dd>
              <Badge tone="amber">Demonstration only</Badge>
            </dd>
          </div>
        </dl>
      ),
    },
    {
      title: 'Authentication & storage',
      content: (
        <dl className="settings-list">
          <div>
            <dt>Current profile</dt>
            <dd>
              {boot.user.name} · {boot.user.role}
            </dd>
          </div>
          <div>
            <dt>Authentication</dt>
            <dd>Public demo profiles · HTTP-only session cookies</dd>
          </div>
          <div>
            <dt>Mobile OTP</dt>
            <dd>
              <Badge tone="amber">Provider not connected</Badge>
            </dd>
          </div>
          <div>
            <dt>Storage</dt>
            <dd>
              {boot.storage === 'mongodb' ? 'MongoDB · persistent' : 'Memory · resets on restart'}
            </dd>
          </div>
        </dl>
      ),
    },
    {
      title: 'Before using real data',
      content: (
        <div className="settings-checklist">
          <p>
            This demo deliberately refuses to start with <code>DEMO_MODE=false</code>. That flag is
            not a production authentication switch.
          </p>
          <ul>
            <li>
              Replace demo sign-in with verified SMS OTP, anti-abuse controls, and secure admin
              provisioning.
            </li>
            <li>
              Review accounting, cash-flow mappings, tax treatment, period closing, and
              consolidation with a qualified accountant.
            </li>
            <li>
              Configure TLS, database authentication, secrets, backups, restore testing, monitoring,
              and a security review.
            </li>
            <li>Review the deployment and production-readiness guides included in the project.</li>
          </ul>
        </div>
      ),
    },
  ];
  return (
    <div className="settings-grid">
      {sections.map((s) => (
        <section className="panel" key={s.title}>
          <div className="panel-header">
            <h3>{s.title}</h3>
          </div>
          <div className="settings-content">{s.content}</div>
        </section>
      ))}
    </div>
  );
}
