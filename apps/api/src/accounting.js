import Decimal from 'decimal.js';
import { createHash, randomUUID } from 'node:crypto';

Decimal.set({ precision: 30, rounding: Decimal.ROUND_HALF_UP });
export const D = (value = 0) => new Decimal(value);
export const money = (value) => D(value).toFixed(2);
export const sum = (values) => values.reduce((total, value) => total.plus(value), D(0));
export const now = () => new Date().toISOString();
export const record = (data) => ({ id: randomUUID(), createdAt: now(), ...data });
export class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export function assert(condition, status, message, details) {
  if (!condition) throw new AppError(status, message, details);
}
export function validDate(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function fingerprint(journal) {
  const lines = journal.lines
    .map(
      (line) =>
        `${line.accountCode}:${money(line.debit)}:${money(line.credit)}:${line.counterpartyEntityId || ''}`,
    )
    .sort();
  return createHash('sha256')
    .update(JSON.stringify([journal.date, journal.cashFlowCategory, lines]))
    .digest('hex');
}
export function validateJournal(journal, accounts, entities = []) {
  const errors = [];
  if (!validDate(journal.date))
    errors.push('Date must be a real calendar date in YYYY-MM-DD format.');
  if (!journal.reference?.trim()) errors.push('Reference is required.');
  if (journal.lines.length < 2) errors.push('A journal needs at least two lines.');
  let debit = D(0),
    credit = D(0),
    cash = D(0);
  for (const [index, line] of journal.lines.entries()) {
    const account = accounts.find((a) => a.code === line.accountCode);
    if (!account) errors.push(`Line ${index + 1}: unknown common account ${line.accountCode}.`);
    const amount = /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/;
    if (!amount.test(String(line.debit)) || !amount.test(String(line.credit))) {
      errors.push(
        `Line ${index + 1}: use non-negative amounts with up to 12 integer digits and 2 decimal places.`,
      );
      continue;
    }
    const dr = D(line.debit),
      cr = D(line.credit);
    if ((dr.gt(0) && cr.gt(0)) || (dr.isZero() && cr.isZero()))
      errors.push(`Line ${index + 1}: enter a debit OR a credit, not both or neither.`);
    debit = debit.plus(dr);
    credit = credit.plus(cr);
    if (account?.isCash) cash = cash.plus(dr).minus(cr);
    if (
      line.counterpartyEntityId &&
      (!entities.some((e) => e.id === line.counterpartyEntityId) ||
        line.counterpartyEntityId === journal.entityId)
    )
      errors.push(`Line ${index + 1}: invalid counterparty entity.`);
  }
  if (!debit.eq(credit))
    errors.push(`Debits ₹${money(debit)} do not equal credits ₹${money(credit)}.`);
  if (debit.isZero()) errors.push('Journal total must be greater than zero.');
  if (!['operating', 'investing', 'financing', 'none'].includes(journal.cashFlowCategory))
    errors.push('Cash-flow category must be operating, investing, financing, or none.');
  if (!cash.isZero() && journal.cashFlowCategory === 'none')
    errors.push('A journal changing cash requires an operating, investing, or financing category.');
  return errors;
}

export function buildReport({ journals, accounts, entities, from, to }) {
  const inPeriod = journals.filter((j) => j.date >= from && j.date <= to);
  const throughEnd = journals.filter((j) => j.date <= to);
  function accountRows(list) {
    return accounts.map((account) => {
      const lines = list.flatMap((j) =>
        j.lines.filter((line) => line.accountCode === account.code),
      );
      const debit = sum(lines.map((line) => line.debit));
      const credit = sum(lines.map((line) => line.credit));
      const signed = ['asset', 'expense'].includes(account.type)
        ? debit.minus(credit)
        : credit.minus(debit);
      return {
        ...account,
        debit: money(debit),
        credit: money(credit),
        balance: money(signed),
        netDebit: money(debit.minus(credit)),
      };
    });
  }
  const periodAccounts = accountRows(inPeriod);
  const closingAccounts = accountRows(throughEnd);
  const total = (rows, type) => sum(rows.filter((a) => a.type === type).map((a) => a.balance));
  const revenue = total(periodAccounts, 'revenue');
  const expenses = total(periodAccounts, 'expense');
  const assets = total(closingAccounts, 'asset');
  const liabilities = total(closingAccounts, 'liability');
  const retainedEarnings = total(closingAccounts, 'revenue').minus(
    total(closingAccounts, 'expense'),
  );
  const equity = total(closingAccounts, 'equity').plus(retainedEarnings);
  const cashMovement = (list) =>
    sum(
      list.flatMap((j) =>
        j.lines
          .filter((l) => accounts.some((a) => a.code === l.accountCode && a.isCash))
          .map((l) => D(l.debit).minus(l.credit)),
      ),
    );
  const openingCash = cashMovement(journals.filter((j) => j.date < from));
  const closingCash = cashMovement(throughEnd);
  const cashFlow = Object.fromEntries(
    ['operating', 'investing', 'financing'].map((category) => [
      category,
      money(cashMovement(inPeriod.filter((j) => j.cashFlowCategory === category))),
    ]),
  );
  const monthly = new Map();
  for (const journal of inPeriod) {
    const month = journal.date.slice(0, 7);
    if (!monthly.has(month)) monthly.set(month, { month, revenue: D(0), expenses: D(0) });
    const point = monthly.get(month);
    for (const line of journal.lines) {
      const account = accounts.find((a) => a.code === line.accountCode);
      if (account?.type === 'revenue')
        point.revenue = point.revenue.plus(line.credit).minus(line.debit);
      if (account?.type === 'expense')
        point.expenses = point.expenses.plus(line.debit).minus(line.credit);
    }
  }
  const entityPerformance = entities.map((entity) => {
    const list = inPeriod.filter((j) => j.entityId === entity.id);
    const rows = accountRows(list);
    const rev = total(rows, 'revenue'),
      exp = total(rows, 'expense');
    return {
      id: entity.id,
      name: entity.name,
      code: entity.code,
      status: entity.status,
      revenue: money(rev),
      expenses: money(exp),
      profit: money(rev.minus(exp)),
      journalCount: list.length,
    };
  });
  return {
    from,
    to,
    currency: 'INR',
    entityCount: entities.length,
    activeEntities: entities.filter((e) => e.status === 'active').length,
    summary: {
      assets: money(assets),
      liabilities: money(liabilities),
      equity: money(equity),
      revenue: money(revenue),
      expenses: money(expenses),
      profit: money(revenue.minus(expenses)),
      cash: money(closingCash),
      balanceCheck: money(assets.minus(liabilities).minus(equity)),
    },
    periodAccounts,
    closingAccounts,
    retainedEarnings: money(retainedEarnings),
    monthly: [...monthly.values()]
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((p) => ({ month: p.month, revenue: money(p.revenue), expenses: money(p.expenses) })),
    cashFlow: {
      ...cashFlow,
      opening: money(openingCash),
      closing: money(closingCash),
      netChange: money(closingCash.minus(openingCash)),
      reconciliationDifference: money(
        closingCash.minus(openingCash).minus(sum(Object.values(cashFlow))),
      ),
    },
    entityPerformance,
    ledger: inPeriod
      .sort((a, b) => b.date.localeCompare(a.date))
      .flatMap((j) =>
        j.lines.map((line, index) => ({
          id: `${j.id}-${index}`,
          journalId: j.id,
          entityId: j.entityId,
          entity: entities.find((e) => e.id === j.entityId)?.name || '',
          date: j.date,
          reference: j.reference,
          description: j.description,
          source: j.source,
          ...line,
          accountName: accounts.find((a) => a.code === line.accountCode)?.name || '',
        })),
      ),
    notes: [
      'Demonstration reports, not statutory financial statements. INR only.',
      'Balance sheet uses all posted entries through the end date, including current and prior earnings in equity. No period-closing workflow is implemented.',
      'Multi-entity reports are an arithmetic combination. Ownership accounting and intercompany eliminations are NOT applied.',
      'Cash flow follows the category assigned to each journal; it is not automatically inferred from bank statements.',
    ],
  };
}
