import { record, money, fingerprint, validateJournal } from './accounting.js';

export const DEFAULT_ACCOUNTS = [
  ['1000', 'Cash & bank', 'asset', true],
  ['1100', 'Trade receivables', 'asset'],
  ['1200', 'Inventory', 'asset'],
  ['1500', 'Property & equipment', 'asset'],
  ['2000', 'Trade payables', 'liability'],
  ['2100', 'Borrowings', 'liability'],
  ['3000', 'Share capital', 'equity'],
  ['4000', 'Operating revenue', 'revenue'],
  ['4100', 'Other income', 'revenue'],
  ['5000', 'Cost of goods & delivery', 'expense'],
  ['5100', 'People & payroll', 'expense'],
  ['5200', 'Operations & technology', 'expense'],
  ['5300', 'Sales & marketing', 'expense'],
].map(([code, name, type, isCash = false]) => record({ code, name, type, isCash }));

export async function seed(store) {
  if ((await store.all('users')).length) return;
  await store.transaction(async (db) => {
    const names = ['Ricoz Holdings', 'Vertex Digital', 'Northstar Commerce', 'Meridian Labs'];
    const entities = names.map((name, i) =>
      record({
        id: `entity-${i + 1}`,
        code: `RZ-00${i + 1}`,
        name: `${name} (Demo)`,
        parentId: i ? 'entity-1' : null,
        currency: 'INR',
        financialYearStartMonth: 4,
        status: 'active',
        industry: ['Holding company', 'Technology', 'Commerce', 'Research'][i],
        email: `finance${i + 1}@example.test`,
        address: 'Bengaluru, India — fictional demo entity',
        registrationNumber: '',
      }),
    );
    for (const entity of entities) await db.add('entities', entity);
    await db.add(
      'users',
      record({
        id: 'demo-admin',
        name: 'Aarav Sharma',
        email: 'admin@example.test',
        role: 'admin',
        entityIds: entities.map((e) => e.id),
        status: 'active',
        demoIdentity: true,
      }),
    );
    await db.add(
      'users',
      record({
        id: 'demo-user',
        name: 'Priya Mehta',
        email: 'analyst@example.test',
        role: 'user',
        entityIds: ['entity-2', 'entity-3'],
        status: 'active',
        demoIdentity: true,
      }),
    );
    for (const account of DEFAULT_ACCOUNTS) await db.add('accounts', account);
    for (const [index, entity] of entities.entries()) {
      let seq = 0;
      const post = async (
        date,
        debitCode,
        creditCode,
        amount,
        description,
        cashFlowCategory = 'operating',
      ) => {
        const journal = record({
          entityId: entity.id,
          date,
          reference: `DEMO-${index + 1}-${String(++seq).padStart(3, '0')}`,
          description,
          source: 'seed',
          cashFlowCategory,
          createdBy: 'demo-admin',
          lines: [
            {
              accountCode: debitCode,
              debit: money(amount),
              credit: '0.00',
              counterpartyEntityId: null,
            },
            {
              accountCode: creditCode,
              debit: '0.00',
              credit: money(amount),
              counterpartyEntityId: null,
            },
          ],
        });
        const errors = validateJournal(journal, DEFAULT_ACCOUNTS, entities);
        if (errors.length) throw new Error(errors.join(' '));
        journal.fingerprint = fingerprint(journal);
        await db.add('journals', journal);
      };
      const scale = [1.4, 1, 0.8, 0.6][index];
      await post(
        '2025-04-01',
        '1000',
        '3000',
        4500000 * scale,
        'Opening share capital',
        'financing',
      );
      await post(
        '2025-04-02',
        '1000',
        '2100',
        1200000 * scale,
        'Working capital funding',
        'financing',
      );
      await post('2025-04-03', '1500', '1000', 900000 * scale, 'Equipment purchase', 'investing');
      for (let m = 0; m < 12; m++) {
        const month = String(((m + 3) % 12) + 1).padStart(2, '0');
        const year = m < 9 ? 2025 : 2026;
        const date = `${year}-${month}`;
        const revenue = Math.round((510000 + m * 45000 + [0, 40000, -15000, 65000][m % 4]) * scale);
        await post(`${date}-05`, '1000', '4000', revenue, 'Monthly service collections');
        await post(
          `${date}-10`,
          '5000',
          '1000',
          Math.round(revenue * 0.26),
          'Delivery & supplier costs',
        );
        await post(
          `${date}-15`,
          '5100',
          '1000',
          Math.round((165000 + m * 4500) * scale),
          'Team payroll',
        );
        await post(
          `${date}-20`,
          '5200',
          '1000',
          Math.round(42000 * scale),
          'Operations & software',
        );
        await post(
          `${date}-24`,
          '5300',
          '1000',
          Math.round((25000 + m * 1200) * scale),
          'Growth campaigns',
        );
        await post(
          `${date}-26`,
          '1100',
          '4000',
          Math.round(35000 * scale),
          'Outstanding customer invoices',
          'none',
        );
        await post(
          `${date}-27`,
          '1200',
          '2000',
          Math.round(12000 * scale),
          'Inventory purchased on credit',
          'none',
        );
      }
    }
    await db.add(
      'audit',
      record({
        actorId: 'system',
        actorName: 'Demo system',
        action: 'Workspace initialized',
        entityId: null,
        detail: 'Four fictional entities and balanced sample journals created for FY 2025–26.',
      }),
    );
  });
}
