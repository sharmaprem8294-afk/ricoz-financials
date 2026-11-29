'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Command,
  FileBarChart2,
  FileCheck2,
  FileSpreadsheet,
  Fingerprint,
  GitMerge,
  LayoutDashboard,
  Layers3,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings2,
  Shield,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  UploadCloud,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import clsx from 'clsx';
import {
  api,
  ApiError,
  formatDate,
  initials,
  type Activity as AuditActivity,
  type Boot,
  type Entity,
  type ImportDraft,
  type Report,
  type User,
} from '@/lib/api';
import { Badge, CheckList, Empty, Modal, Skeleton } from './ui';
import { AccountForm, EntityForm, JournalForm, UserForm } from './forms';
import {
  AccountsView,
  AuditView,
  EntitiesView,
  EntityProfile,
  LedgerView,
  Overview,
  ReportView,
  SettingsView,
  UsersView,
} from './views';
import { ImportCenter } from './import-center';
import { useWorkspaceFilters } from './workspace-context';

type NavItem = { path: string; label: string; icon: LucideIcon; admin?: boolean };
const groups: { label: string; items: NavItem[] }[] = [
  {
    label: 'WORKSPACE',
    items: [
      { path: '/', label: 'Overview', icon: LayoutDashboard },
      { path: '/entities', label: 'Companies & entities', icon: Building2 },
    ],
  },
  {
    label: 'FINANCIAL DATA',
    items: [
      { path: '/data/imports', label: 'Import center', icon: UploadCloud },
      { path: '/data/accounts', label: 'Chart of accounts', icon: Layers3 },
      { path: '/data/ledger', label: 'General ledger', icon: BookOpen },
      { path: '/data/trial-balance', label: 'Trial balance', icon: FileCheck2 },
      { path: '/data/adjustments', label: 'Adjustments', icon: SlidersHorizontal },
    ],
  },
  {
    label: 'REPORTING',
    items: [
      { path: '/reports/pnl', label: 'Profit & loss', icon: TrendingUp },
      { path: '/reports/balance-sheet', label: 'Balance sheet', icon: Wallet },
      { path: '/reports/cash-flow', label: 'Cash flow', icon: Activity },
      { path: '/reports/consolidated', label: 'Combined reports', icon: GitMerge },
    ],
  },
  {
    label: 'ADMINISTRATION',
    items: [
      { path: '/users', label: 'People & access', icon: Users, admin: true },
      { path: '/audit', label: 'Audit history', icon: Fingerprint },
      { path: '/settings', label: 'Workspace settings', icon: Settings2 },
    ],
  },
];
const items = groups.flatMap((g) => g.items);
const descriptions: Record<string, string> = {
  '/': 'A connected view of your business, at a glance.',
  '/entities': 'One workspace for every company in your group.',
  '/data/imports': 'Turn your financial files into reliable, connected records.',
  '/data/accounts': 'A consistent accounting foundation for all your entities.',
  '/data/ledger': 'Every journal. Every line. Fully traceable.',
  '/data/trial-balance': 'Review cumulative debit and credit balances.',
  '/data/adjustments': 'Post balanced corrections with a clear audit trail.',
  '/reports/pnl': 'Understand the revenue, costs, and results behind your business.',
  '/reports/balance-sheet': 'Your financial position at the selected closing date.',
  '/reports/cash-flow': 'Follow the movement of cash through your business.',
  '/reports/consolidated': 'Bring permitted entities into one combined financial view.',
  '/users': 'The right people, with the right level of access.',
  '/audit': 'A clear record of what changed, and who changed it.',
  '/settings': 'Your workspace configuration and demo limitations.',
};
type DialogState =
  | { kind: 'entity'; entity?: Entity }
  | { kind: 'profile'; entity: Entity }
  | { kind: 'user'; user?: User }
  | { kind: 'account' | 'journal' | 'search' | 'notifications' }
  | null;

function Brand({ inverse = false }: { inverse?: boolean }) {
  return (
    <div className={clsx('brand', inverse && 'brand-inverse')}>
      <span className="brand-symbol">
        r<span />
      </span>
      <span className="brand-word">
        ricoz<span>.</span>
        <small>FINANCE</small>
      </span>
    </div>
  );
}
function Login({
  onLogin,
  busy,
  error,
}: {
  onLogin: (role: 'admin' | 'user') => void;
  busy: boolean;
  error: string;
}) {
  return (
    <main className="login-page">
      <section className="login-story">
        <Brand inverse />
        <div className="login-copy">
          <span className="eyebrow">CLARITY. CONFIDENCE. CONTROL.</span>
          <h1>
            Big picture.
            <br />
            Every detail.
            <br />
            <em>All connected.</em>
          </h1>
          <p>
            A better way to understand your companies, manage financial data, and see what comes
            next.
          </p>
          <div className="login-features">
            <span>
              <CheckCircle2 size={16} /> Multi-entity workspace
            </span>
            <span>
              <CheckCircle2 size={16} /> Connected financial reports
            </span>
          </div>
        </div>
        <div className="login-art" aria-hidden="true">
          <div className="login-art-grid" />
          <div className="login-art-line line-one" />
          <div className="login-art-line line-two" />
          <div className="floating-tag">
            <span className="status-dot green" /> ONE CONNECTED VIEW <Layers3 size={18} />
          </div>
        </div>
        <small className="login-story-footer">Ricoz Finance · Built around your business.</small>
      </section>
      <section className="login-form-section">
        <div className="login-mobile-brand">
          <Brand />
        </div>
        <div className="login-form-card">
          <Badge tone="red">
            <span className="status-dot red" /> INTERACTIVE DEMO
          </Badge>
          <h2>
            Welcome to your
            <br />
            financial workspace.
          </h2>
          <p>Choose a demo profile to explore the dashboard.</p>
          <div className="notice notice-amber">
            <Shield size={19} />
            <span>
              This is public demo access, <strong>not mobile OTP authentication</strong>. Use
              fictional data only. SMS is not connected.
            </span>
          </div>
          {error && (
            <div className="notice notice-red" role="alert">
              {error}
            </div>
          )}
          <button className="demo-role-button" disabled={busy} onClick={() => onLogin('admin')}>
            <span className="role-icon">
              <Shield size={22} />
            </span>
            <span>
              <strong>Explore as Admin</strong>
              <small>All entities, users, imports, and adjustments</small>
            </span>
            <ArrowRight size={19} />
          </button>
          <button className="demo-role-button" disabled={busy} onClick={() => onLogin('user')}>
            <span className="role-icon user">
              <Users size={22} />
            </span>
            <span>
              <strong>Explore as User</strong>
              <small>Assigned entities, imports, and reports</small>
            </span>
            <ArrowRight size={19} />
          </button>
          <p className="login-footnote">
            {busy
              ? 'Opening your workspace…'
              : 'No password, mobile number, or real financial data required.'}
          </p>
          <div className="login-divider" />
          <div className="login-bottom">
            <span>
              <Shield size={14} /> Entity-scoped access
            </span>
            <span>
              <FileCheck2 size={14} /> Balanced journals
            </span>
          </div>
        </div>
        <footer>Demo project · Next.js + Express + MongoDB support</footer>
      </section>
    </main>
  );
}

export default function FinanceApp() {
  const pathname = usePathname(),
    router = useRouter();
  const [boot, setBoot] = useState<Boot | null>(null),
    [loading, setLoading] = useState(true);
  const [report, setReport] = useState<Report | null>(null),
    [reportLoading, setReportLoading] = useState(false),
    [reportError, setReportError] = useState('');
  const [imports, setImports] = useState<ImportDraft[]>([]),
    [activities, setActivities] = useState<AuditActivity[]>([]);
  const [refresh, setRefresh] = useState(0),
    [busy, setBusy] = useState(false),
    [loginError, setLoginError] = useState('');
  const { from, to, selectedIds, setFrom, setTo, setSelectedIds } = useWorkspaceFilters();
  const [theme, setTheme] = useState('light'),
    [sidebarOpen, setSidebarOpen] = useState(false);
  const [dialog, setDialog] = useState<DialogState>(null),
    [search, setSearch] = useState(''),
    [toast, setToast] = useState('');
  const notify = useCallback((message: string) => setToast(message), []);
  const navigate = (path: string) => {
    router.push(path);
    setSidebarOpen(false);
    setDialog(null);
  };
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme || 'light');
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(timeout);
  }, [toast]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearch('');
        setDialog({ kind: 'search' });
      }
      if (e.key === 'Escape') setSidebarOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api<Boot>('/bootstrap'),
      api<{ imports: ImportDraft[] }>('/imports'),
      api<{ entries: AuditActivity[] }>('/audit'),
    ])
      .then(([data, uploads, audit]) => {
        if (cancelled) return;
        setBoot(data);
        setImports(uploads.imports);
        setActivities(audit.entries);
        setLoginError('');
        setSelectedIds((ids) => ids.filter((id) => data.entities.some((e) => e.id === id)));
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) setBoot(null);
        else {
          const message = e instanceof Error ? e.message : 'Unable to load workspace.';
          setLoginError(message);
          notify(message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refresh, notify]);
  const query = new URLSearchParams({
    from,
    to,
    ...(selectedIds.length ? { entities: selectedIds.join(',') } : {}),
  }).toString();
  useEffect(() => {
    if (!boot) return;
    const controller = new AbortController();
    setReportLoading(true);
    setReportError('');
    setReport(null);
    api<Report>(`/reports?${query}`, { signal: controller.signal })
      .then(setReport)
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        if (e instanceof ApiError && e.status === 401) setBoot(null);
        else setReportError(e instanceof Error ? e.message : 'Unable to load financial reports.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setReportLoading(false);
      });
    return () => controller.abort();
  }, [boot, query]);
  async function login(role: 'admin' | 'user') {
    setBusy(true);
    setLoginError('');
    try {
      await api('/auth/demo', { method: 'POST', body: JSON.stringify({ role }) });
      setSelectedIds([]);
      setRefresh((v) => v + 1);
      router.replace('/');
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      setBoot(null);
      setReport(null);
      setDialog(null);
      setSelectedIds([]);
      router.replace('/');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Unable to sign out.');
    }
  }
  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    localStorage.setItem('ricoz-theme', next);
  }
  function saved(message: string) {
    setDialog(null);
    setRefresh((v) => v + 1);
    notify(message);
  }
  const currentItem = items.find((i) => i.path === pathname);
  const financialPage =
    pathname === '/' ||
    pathname.startsWith('/reports/') ||
    ['/data/ledger', '/data/trial-balance', '/data/adjustments'].includes(pathname);
  const pending = imports.filter((i) => i.status !== 'completed');
  if (loading)
    return (
      <div className="boot-screen">
        <Brand />
        <span className="loader" />
        <p>Connecting your financial workspace…</p>
      </div>
    );
  if (!boot) return <Login onLogin={(role) => void login(role)} busy={busy} error={loginError} />;
  const permittedItems = items.filter((i) => !i.admin || boot.user.role === 'admin');
  const effectiveIds = selectedIds.length ? selectedIds : boot.entities.map((e) => e.id);
  function selectEntities(ids: string[]) {
    if (!ids.length) {
      notify('Keep at least one entity selected.');
      return;
    }
    setSelectedIds(ids.length === boot!.entities.length ? [] : ids);
  }
  function applyPeriod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const start = String(data.get('from')),
      end = String(data.get('to'));
    if (start > end) {
      notify('Start date must not be after the end date.');
      return;
    }
    setFrom(start);
    setTo(end);
    event.currentTarget.closest('details')?.removeAttribute('open');
  }
  const renderFinancial = () => {
    if (reportLoading || (!report && !reportError)) return <Skeleton rows={6} />;
    if (reportError)
      return (
        <div className="notice notice-red" role="alert">
          {reportError}
          <button className="button button-secondary" onClick={() => setRefresh((v) => v + 1)}>
            Retry
          </button>
        </div>
      );
    if (!report) return null;
    if (pathname === '/')
      return (
        <Overview
          boot={boot}
          report={report}
          imports={imports}
          activities={activities}
          navigate={navigate}
        />
      );
    if (pathname === '/data/ledger' || pathname === '/data/adjustments')
      return (
        <LedgerView
          report={report}
          adjustments={pathname.endsWith('adjustments')}
          admin={boot.user.role === 'admin'}
          onAdd={() => setDialog({ kind: 'journal' })}
          query={query}
        />
      );
    return (
      <ReportView
        key={pathname}
        kind={pathname === '/data/trial-balance' ? 'trial-balance' : pathname.split('/').at(-1)!}
        report={report}
        query={query}
      />
    );
  };
  return (
    <div className="app-shell">
      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <aside className={clsx('sidebar', sidebarOpen && 'sidebar-open')}>
        <Link href="/" className="brand-link" aria-label="Ricoz Finance overview">
          <Brand />
        </Link>
        <div className="workspace-switcher">
          <span className="workspace-icon">
            <Building2 size={18} />
          </span>
          <span>
            <strong>Ricoz workspace</strong>
            <small>Financial management</small>
          </span>
          <Badge>DEMO</Badge>
        </div>
        <nav aria-label="Main navigation">
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-group-label">{group.label}</span>
              {group.items
                .filter((i) => !i.admin || boot.user.role === 'admin')
                .map((item) => (
                  <Link
                    key={item.path}
                    href={item.path}
                    className={clsx('nav-item', pathname === item.path && 'nav-active')}
                    aria-current={pathname === item.path ? 'page' : undefined}
                  >
                    <item.icon size={17} />
                    <span>{item.label}</span>
                    {pathname === item.path && <span className="nav-active-dot" />}
                    {item.path === '/data/imports' && pending.length > 0 && (
                      <span className="nav-count">{pending.length}</span>
                    )}
                  </Link>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <span className="help-icon">
              <CircleHelp size={19} />
            </span>
            <div>
              <strong>A little clarity goes a long way.</strong>
              <p>Explore with fictional data only.</p>
              <button className="text-button" onClick={() => navigate('/settings')}>
                About this demo <ArrowUpRightIcon />
              </button>
            </div>
          </div>
          <button className="sidebar-profile" onClick={() => void logout()} title="Sign out">
            <span className="user-avatar">{initials(boot.user.name)}</span>
            <span>
              <strong>{boot.user.name}</strong>
              <small>{boot.user.role === 'admin' ? 'Workspace admin' : 'Workspace user'}</small>
            </span>
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <span className="breadcrumb-root">Workspace</span>
            <ChevronRight size={13} />
            <strong>{currentItem?.label || 'Page not found'}</strong>
          </div>
          <div className="topbar-actions">
            <button
              className="global-search"
              onClick={() => {
                setDialog({ kind: 'search' });
                setSearch('');
              }}
            >
              <Search size={16} />
              <span>Search workspace…</span>
              <kbd>⌘ K</kbd>
            </button>
            <span className="topbar-divider" />
            <button
              className="icon-button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <button
              className="icon-button notification-button"
              aria-label="View workspace notifications"
              onClick={() => setDialog({ kind: 'notifications' })}
            >
              <Bell size={18} />
              {!!pending.length && <i />}
            </button>
            <span className="user-avatar small-avatar" title={boot.user.name}>
              {initials(boot.user.name)}
            </span>
          </div>
        </header>
        <div className="demo-banner">
          <span>
            <span className="status-dot" />
            <strong>DEMO WORKSPACE</strong>
            <span className="demo-banner-detail">
              Fictional data only · Public demo sign-in ·{' '}
              {boot.storage === 'memory' ? 'Changes reset on server restart' : 'MongoDB connected'}
            </span>
          </span>
          <Link href="/settings">
            View limitations <ArrowRight size={13} />
          </Link>
        </div>
        <main className="main-content" id="main-content">
          <div className="page-heading">
            <div>
              <div className="page-eyebrow">RICOZ FINANCIAL WORKSPACE</div>
              <h1>
                {pathname === '/' ? 'Financial overview' : currentItem?.label || 'Page not found'}
                <span className="heading-dot">.</span>
              </h1>
              <p>{descriptions[pathname] || 'This page does not exist in the workspace.'}</p>
            </div>
            <div className="heading-actions no-print">
              {pathname === '/' && (
                <button className="button button-primary" onClick={() => navigate('/data/imports')}>
                  <Plus size={16} /> Import financial data
                </button>
              )}
            </div>
          </div>
          {financialPage && (
            <div className="filter-bar no-print">
              <div className="filter-label">
                <SlidersHorizontal size={15} />
                <span>Reporting view</span>
              </div>
              <div className="filter-controls">
                <details className="filter-dropdown">
                  <summary className="button button-secondary">
                    <Building2 size={15} />
                    {selectedIds.length === 1
                      ? boot.entities
                          .find((e) => e.id === selectedIds[0])
                          ?.name.replace(' (Demo)', '')
                      : selectedIds.length
                        ? `${selectedIds.length} entities selected`
                        : 'All permitted entities'}
                    <ChevronDown size={14} />
                  </summary>
                  <div className="dropdown-menu entity-dropdown">
                    <div className="dropdown-heading">
                      <strong>Select entities</strong>
                      <button className="text-button" onClick={() => setSelectedIds([])}>
                        Select all
                      </button>
                    </div>
                    <CheckList
                      items={boot.entities}
                      selected={effectiveIds}
                      onChange={selectEntities}
                    />
                    <small>Only entities you can access are shown.</small>
                  </div>
                </details>
                <details className="filter-dropdown">
                  <summary className="button button-secondary">
                    <FileBarChart2 size={15} />
                    <span>
                      {formatDate(from)} – {formatDate(to)}
                    </span>
                    <ChevronDown size={14} />
                  </summary>
                  <div className="dropdown-menu date-dropdown">
                    <div className="period-presets">
                      <button
                        onClick={(e) => {
                          setFrom('2025-04-01');
                          setTo('2026-03-31');
                          e.currentTarget.closest('details')?.removeAttribute('open');
                        }}
                      >
                        FY 2025–26
                      </button>
                      <button
                        onClick={(e) => {
                          setFrom('2026-01-01');
                          setTo('2026-03-31');
                          e.currentTarget.closest('details')?.removeAttribute('open');
                        }}
                      >
                        Q4 · Jan – Mar 2026
                      </button>
                    </div>
                    <form onSubmit={applyPeriod}>
                      <label className="field">
                        <span>From</span>
                        <input key={from} type="date" name="from" defaultValue={from} required />
                      </label>
                      <label className="field">
                        <span>To</span>
                        <input key={to} type="date" name="to" defaultValue={to} required />
                      </label>
                      <button className="button button-primary full-width">Apply dates</button>
                    </form>
                  </div>
                </details>
                <Badge>
                  <span className="status-dot" /> INR
                </Badge>
              </div>
            </div>
          )}
          <div className="page-content" key={pathname}>
            {!currentItem ? (
              <Empty
                title="Page not found"
                action={
                  <button className="button button-primary" onClick={() => navigate('/')}>
                    Back to overview
                  </button>
                }
              />
            ) : currentItem.admin && boot.user.role !== 'admin' ? (
              <Empty
                title="Administrator access required"
                description="Your current profile cannot manage workspace users."
              />
            ) : financialPage ? (
              renderFinancial()
            ) : pathname === '/entities' ? (
              <EntitiesView
                boot={boot}
                onAdd={() => setDialog({ kind: 'entity' })}
                onEdit={(entity) => setDialog({ kind: 'entity', entity })}
                onView={(entity) => setDialog({ kind: 'profile', entity })}
                onExplore={(entity) => {
                  setSelectedIds([entity.id]);
                  navigate('/');
                }}
              />
            ) : pathname === '/data/imports' ? (
              <ImportCenter
                boot={boot}
                imports={imports}
                onChanged={() => setRefresh((v) => v + 1)}
                notify={notify}
              />
            ) : pathname === '/data/accounts' ? (
              <AccountsView boot={boot} onAdd={() => setDialog({ kind: 'account' })} />
            ) : pathname === '/users' ? (
              <UsersView
                boot={boot}
                onAdd={() => setDialog({ kind: 'user' })}
                onEdit={(user) => setDialog({ kind: 'user', user })}
              />
            ) : pathname === '/audit' ? (
              <AuditView activities={activities} />
            ) : (
              <SettingsView boot={boot} />
            )}
          </div>
          <footer className="app-footer">
            <span>© {new Date().getFullYear()} Ricoz Finance · Demo project</span>
            <span>
              <Shield size={12} /> Financial clarity, thoughtfully connected.
            </span>
          </footer>
        </main>
      </div>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={18} />
          <span>{toast}</span>
          <button
            className="icon-button"
            onClick={() => setToast('')}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {dialog?.kind === 'entity' && (
        <Modal
          title={dialog.entity ? 'Edit company profile' : 'Add a new company'}
          description="Connect an entity to your financial workspace."
          onClose={() => setDialog(null)}
          wide
        >
          <EntityForm
            boot={boot}
            entity={dialog.entity}
            onClose={() => setDialog(null)}
            onSaved={() => saved('Company profile saved.')}
          />
        </Modal>
      )}
      {dialog?.kind === 'profile' && (
        <Modal title="Company profile" onClose={() => setDialog(null)}>
          <EntityProfile
            boot={boot}
            entity={dialog.entity}
            onEdit={() => setDialog({ kind: 'entity', entity: dialog.entity })}
          />
        </Modal>
      )}
      {dialog?.kind === 'user' && (
        <Modal
          title={dialog.user ? 'Edit user & permissions' : 'Add a user profile'}
          onClose={() => setDialog(null)}
          wide
        >
          <UserForm
            boot={boot}
            user={dialog.user}
            onClose={() => setDialog(null)}
            onSaved={() => saved('User permissions saved. No SMS invitation was sent.')}
          />
        </Modal>
      )}
      {dialog?.kind === 'account' && (
        <Modal title="Add a common account" onClose={() => setDialog(null)}>
          <AccountForm
            onClose={() => setDialog(null)}
            onSaved={() => saved('Common account created.')}
          />
        </Modal>
      )}
      {dialog?.kind === 'journal' && (
        <Modal title="Post a financial adjustment" onClose={() => setDialog(null)} wide>
          <JournalForm
            boot={boot}
            onClose={() => setDialog(null)}
            onSaved={() => saved('Balanced adjustment posted. Reports updated.')}
          />
        </Modal>
      )}
      {dialog?.kind === 'search' && (
        <Modal
          title="Search your workspace"
          description="Find a page or company."
          onClose={() => setDialog(null)}
        >
          <div className="form-body">
            <div className="search-input command-search">
              <Search size={19} />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search pages and companies…"
                aria-label="Search pages and companies"
              />
            </div>
            <div className="command-results">
              {permittedItems
                .filter((i) => i.label.toLowerCase().includes(search.toLowerCase()))
                .map((item) => (
                  <button key={item.path} onClick={() => navigate(item.path)}>
                    <item.icon size={17} />
                    <span>{item.label}</span>
                    <ArrowRight size={15} />
                  </button>
                ))}
              {boot.entities
                .filter((e) => e.name.toLowerCase().includes(search.toLowerCase()))
                .map((entity) => (
                  <button key={entity.id} onClick={() => setDialog({ kind: 'profile', entity })}>
                    <Building2 size={17} />
                    <span>{entity.name}</span>
                    <Badge>{entity.code}</Badge>
                  </button>
                ))}
            </div>
          </div>
        </Modal>
      )}
      {dialog?.kind === 'notifications' && (
        <Modal title="Workspace notifications" onClose={() => setDialog(null)}>
          <div className="form-body">
            <div className="notice notice-amber">
              You’re using a public demo profile. Do not upload real company data.
            </div>
            {pending.length ? (
              pending.map((i) => (
                <button
                  className="notification-row"
                  key={i.id}
                  onClick={() => navigate('/data/imports')}
                >
                  <FileSpreadsheet size={19} />
                  <span>
                    <strong>{i.fileName}</strong>
                    <small>
                      {i.status} · {i.rowCount} rows
                    </small>
                  </span>
                  <ArrowRight size={16} />
                </button>
              ))
            ) : (
              <Empty
                title="You’re all caught up"
                description="No pending imports in your permitted entities."
              />
            )}
            <p className="muted small">
              {boot.storage === 'memory'
                ? 'Temporary storage is active. Data resets when the API restarts.'
                : 'MongoDB persistence is active.'}{' '}
              Mobile OTP is not connected.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}
function ArrowUpRightIcon() {
  return <ArrowRight size={13} style={{ transform: 'rotate(-35deg)' }} />;
}
