export type Entity = {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  currency: 'INR';
  financialYearStartMonth: number;
  status: 'active' | 'inactive';
  industry: string;
  email: string;
  address: string;
  registrationNumber: string;
  createdAt: string;
};
export type User = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'admin' | 'user';
  status: 'active' | 'inactive';
  entityIds: string[];
  demoIdentity: boolean;
  createdAt: string;
};
export type Account = {
  id: string;
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  isCash: boolean;
};
export type AccountBalance = Account & {
  debit: string;
  credit: string;
  balance: string;
  netDebit: string;
};
export type Boot = {
  user: User;
  users: User[];
  entities: Entity[];
  accounts: Account[];
  mode: 'demo';
  storage: 'memory' | 'mongodb';
  defaultPeriod: { from: string; to: string };
};
export type Activity = {
  id: string;
  actorName: string;
  action: string;
  entityId: string | null;
  detail: string;
  createdAt: string;
};
export type ImportError = { row: number; field: string; message: string };
export type ImportDraft = {
  id: string;
  entityId: string;
  fileName: string;
  status: 'mapping' | 'invalid' | 'ready' | 'completed';
  headers: string[];
  mapping: Record<string, string>;
  preview: Record<string, string>[];
  errors: ImportError[];
  rowCount: number;
  journalCount: number;
  createdAt: string;
};
export type LedgerLine = {
  id: string;
  journalId: string;
  entityId: string;
  entity: string;
  date: string;
  reference: string;
  description: string;
  source: string;
  accountCode: string;
  accountName: string;
  debit: string;
  credit: string;
  counterpartyEntityId?: string;
};
export type EntityPerformance = {
  id: string;
  name: string;
  code: string;
  status: string;
  revenue: string;
  expenses: string;
  profit: string;
  journalCount: number;
};
export type Report = {
  from: string;
  to: string;
  currency: string;
  entityCount: number;
  activeEntities: number;
  summary: {
    assets: string;
    liabilities: string;
    equity: string;
    revenue: string;
    expenses: string;
    profit: string;
    cash: string;
    balanceCheck: string;
  };
  periodAccounts: AccountBalance[];
  closingAccounts: AccountBalance[];
  retainedEarnings: string;
  monthly: { month: string; revenue: string; expenses: string }[];
  cashFlow: {
    operating: string;
    investing: string;
    financing: string;
    opening: string;
    closing: string;
    netChange: string;
    reconciliationDifference: string;
  };
  entityPerformance: EntityPerformance[];
  ledger: LedgerLine[];
  notes: string[];
};
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown[],
  ) {
    super(message);
  }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const form = options.body instanceof FormData;
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      ...(!form && options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });
  const data = await response
    .json()
    .catch(() => ({ error: 'The API is unavailable. Check that the backend is running.' }));
  if (!response.ok)
    throw new ApiError(data.error || 'Request failed.', response.status, data.details);
  return data as T;
}
export const formatMoney = (value: string | number, compact = false) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: compact ? 1 : 0,
    ...(compact ? { notation: 'compact' as const } : {}),
  }).format(Number(value));
export const formatDate = (date: string) =>
  new Date(date.length === 10 ? `${date}T00:00:00Z` : date).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();
