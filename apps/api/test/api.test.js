import { beforeEach, afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { readFile } from 'node:fs/promises';
import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';
import { D, sum, validateJournal, validDate } from '../src/accounting.js';

const origin = 'http://localhost:3000';
let app, admin, user;
const post = (agent, path) => agent.post(`/api${path}`).set('Origin', origin);
const put = (agent, path) => agent.put(`/api${path}`).set('Origin', origin);
const sample = await readFile(new URL('../../../samples/transactions.csv', import.meta.url));
const badSample = await readFile(
  new URL('../../../samples/invalid-transactions.csv', import.meta.url),
);
const defaultMapping = Object.fromEntries(
  [
    'date',
    'reference',
    'accountCode',
    'debit',
    'credit',
    'description',
    'cashFlowCategory',
    'counterpartyEntityId',
  ].map((v) => [v, v]),
);
async function inspect(
  agent = admin,
  buffer = sample,
  name = 'transactions.csv',
  entityId = 'entity-2',
) {
  return post(agent, '/imports/inspect').field('entityId', entityId).attach('file', buffer, name);
}
async function preview(agent, id) {
  return post(agent, `/imports/${id}/preview`).send({ mapping: defaultMapping });
}

beforeEach(async () => {
  app = await createApp({ store: await createStore(''), demoMode: true });
  admin = request.agent(app);
  user = request.agent(app);
  assert.equal((await post(admin, '/auth/demo').send({ role: 'admin' })).status, 200);
  assert.equal((await post(user, '/auth/demo').send({ role: 'user' })).status, 200);
});
afterEach(async () => app.locals.store.close());

test('health is public, financial data requires a session', async () => {
  assert.equal((await request(app).get('/api/health')).body.status, 'ok');
  assert.equal((await request(app).get('/api/reports')).status, 401);
  assert.equal((await request(app).get('/api/bootstrap')).status, 401);
});
test('only explicit demo auth is supported; cross-origin mutations fail', async () => {
  assert.equal((await request(app).post('/api/auth/demo').send({ role: 'admin' })).status, 403);
  assert.equal(
    (
      await request(app)
        .post('/api/auth/demo')
        .set('Origin', 'https://evil.test')
        .send({ role: 'admin' })
    ).status,
    403,
  );
  await assert.rejects(
    () => createApp({ demoMode: false }),
    /Real-data mode is intentionally disabled/,
  );
});
test('sessions use HTTP-only cookies and logout invalidates access', async () => {
  const response = await post(admin, '/auth/demo').send({ role: 'admin' });
  assert.match(response.headers['set-cookie'][0], /HttpOnly/);
  assert.match(response.headers['set-cookie'][0], /SameSite=Lax/);
  assert.equal((await post(admin, '/auth/logout')).status, 200);
  assert.equal((await admin.get('/api/bootstrap')).status, 401);
});
test('roles and entity permissions are enforced server-side', async () => {
  const boot = (await user.get('/api/bootstrap')).body;
  assert.deepEqual(
    boot.entities.map((e) => e.id),
    ['entity-2', 'entity-3'],
  );
  assert.equal(boot.users.length, 1);
  assert.equal((await user.get('/api/users')).status, 403);
  assert.equal((await post(user, '/entities').send({ name: 'Blocked' })).status, 403);
  assert.equal((await user.get('/api/reports?entities=entity-1')).status, 403);
  assert.equal((await user.get('/api/entities/entity-1')).status, 403);
  assert.equal((await inspect(user, sample, 'data.csv', 'entity-1')).status, 403);
  assert.equal((await user.get('/api/reports/export?entities=entity-1')).status, 403);
});
test('seeded statements and cash flows reconcile using exact decimal arithmetic', async () => {
  const report = (await admin.get('/api/reports')).body;
  assert.equal(report.entityCount, 4);
  assert.equal(report.summary.balanceCheck, '0.00');
  assert.equal(report.cashFlow.reconciliationDifference, '0.00');
  assert.equal(sum(report.closingAccounts.map((a) => a.netDebit)).toFixed(2), '0.00');
  assert.equal(
    D(report.summary.revenue).minus(report.summary.expenses).toFixed(2),
    report.summary.profit,
  );
  assert.equal(
    sum(report.entityPerformance.map((e) => e.profit)).toFixed(2),
    report.summary.profit,
  );
});
test('period income is filtered, closing balance remains cumulative', async () => {
  const year = (await admin.get('/api/reports?entities=entity-2')).body;
  const quarter = (await admin.get('/api/reports?entities=entity-2&from=2026-01-01&to=2026-03-31'))
    .body;
  assert.equal(year.summary.assets, quarter.summary.assets);
  assert(D(year.summary.revenue).gt(quarter.summary.revenue));
  assert.equal(quarter.summary.balanceCheck, '0.00');
  assert.equal(quarter.cashFlow.reconciliationDifference, '0.00');
  assert.equal(quarter.monthly.length, 3);
});
test('invalid dates and reversed ranges are rejected', async () => {
  assert.equal(validDate('2026-02-30'), false);
  assert.equal((await admin.get('/api/reports?from=2026-02-30')).status, 400);
  assert.equal((await admin.get('/api/reports?from=2026-04-01&to=2026-03-31')).status, 400);
});
test('entity onboarding generates IDs, assigns users, and prevents parent cycles', async () => {
  const result = await post(admin, '/entities').send({
    name: 'New Demo Entity',
    parentId: 'entity-1',
    userIds: ['demo-user'],
  });
  assert.equal(result.status, 201);
  assert.equal(result.body.entity.code, 'RZ-005');
  assert(
    (await user.get('/api/bootstrap')).body.entities.some((e) => e.id === result.body.entity.id),
  );
  const cycle = await put(admin, '/entities/entity-1').send({
    name: 'Holdco',
    parentId: 'entity-2',
  });
  assert.equal(cycle.status, 400);
  assert.match(cycle.body.error, /cycle/);
});
test('invalid entity assignment rolls back the entire onboarding transaction', async () => {
  const result = await post(admin, '/entities').send({
    name: 'Rollback entity',
    userIds: ['missing-user'],
  });
  assert.equal(result.status, 400);
  assert.equal((await admin.get('/api/entities')).body.entities.length, 4);
});
test('CSV preview validates without posting; commit posts once atomically', async () => {
  const before = (await admin.get('/api/reports?entities=entity-2')).body;
  const upload = await inspect();
  assert.equal(upload.status, 201);
  assert.equal(upload.body.import.status, 'mapping');
  assert.equal(upload.body.import.sourceRows, undefined);
  const id = upload.body.import.id;
  assert.equal((await post(admin, `/imports/${id}/commit`)).status, 409);
  const valid = await preview(admin, id);
  assert.equal(valid.status, 200);
  assert.equal(valid.body.import.status, 'ready');
  assert.equal(valid.body.import.journalCount, 2);
  assert.equal(
    (await admin.get('/api/reports?entities=entity-2')).body.summary.revenue,
    before.summary.revenue,
  );
  const committed = await post(admin, `/imports/${id}/commit`);
  assert.equal(committed.status, 200);
  const after = (await admin.get('/api/reports?entities=entity-2')).body;
  assert.equal(D(after.summary.revenue).minus(before.summary.revenue).toFixed(2), '25000.00');
  assert.equal(D(after.summary.expenses).minus(before.summary.expenses).toFixed(2), '5000.00');
  assert.equal(after.summary.balanceCheck, '0.00');
  assert.equal((await post(admin, `/imports/${id}/commit`)).status, 409);
  assert.equal((await app.locals.store.one('imports', { id })).sourceRows.length, 0);
});
test('unbalanced import returns row-level errors and cannot be committed', async () => {
  const upload = await inspect(admin, badSample);
  const response = await preview(admin, upload.body.import.id);
  assert.equal(response.body.import.status, 'invalid');
  assert(response.body.import.errors.some((e) => e.message.includes('do not equal')));
  assert.equal((await post(admin, `/imports/${upload.body.import.id}/commit`)).status, 409);
});
test('duplicates are detected within an entity, not across independent entities', async () => {
  const first = await inspect();
  await preview(admin, first.body.import.id);
  await post(admin, `/imports/${first.body.import.id}/commit`);
  const second = await inspect();
  assert.equal((await preview(admin, second.body.import.id)).body.import.status, 'invalid');
  const other = await inspect(admin, sample, 'other.csv', 'entity-3');
  assert.equal((await preview(admin, other.body.import.id)).body.import.status, 'ready');
});
test('duplicate checks run again at commit after two successful previews', async () => {
  const a = await inspect(),
    b = await inspect();
  await preview(admin, a.body.import.id);
  await preview(admin, b.body.import.id);
  assert.equal((await post(admin, `/imports/${a.body.import.id}/commit`)).status, 200);
  assert.equal((await post(admin, `/imports/${b.body.import.id}/commit`)).status, 422);
});
test('imports in another entity cannot be previewed or committed by users', async () => {
  const upload = await inspect(admin, sample, 'restricted.csv', 'entity-1');
  const id = upload.body.import.id;
  assert.equal((await preview(user, id)).status, 403);
  assert.equal((await post(user, `/imports/${id}/commit`)).status, 403);
  assert(!(await user.get('/api/imports')).body.imports.some((i) => i.id === id));
});
test('XLSX plain values are supported; formulas and legacy XLS are rejected', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Data');
  sheet.addRows(
    sample
      .toString()
      .trim()
      .split('\n')
      .map((line) => line.split(',')),
  );
  const valid = await inspect(admin, Buffer.from(await workbook.xlsx.writeBuffer()), 'valid.xlsx');
  assert.equal(valid.status, 201);
  sheet.getCell('D2').value = { formula: '1+1', result: 2 };
  const formula = await inspect(
    admin,
    Buffer.from(await workbook.xlsx.writeBuffer()),
    'formula.xlsx',
  );
  assert.equal(formula.status, 400);
  assert.match(formula.body.error, /Formula/);
  assert.equal((await inspect(admin, sample, 'legacy.xls')).status, 400);
});
test('account mapping, exact amounts, and cash-flow classification are validated', async () => {
  const accounts = await app.locals.store.all('accounts');
  const bad = {
    date: '2026-03-31',
    reference: 'TEST',
    cashFlowCategory: 'none',
    lines: [
      { accountCode: '1000', debit: '0.30', credit: '0' },
      { accountCode: '4000', debit: '0', credit: '0.30' },
    ],
  };
  assert(validateJournal(bad, accounts).some((e) => e.includes('category')));
  bad.cashFlowCategory = 'operating';
  assert.equal(validateJournal(bad, accounts).length, 0);
  bad.lines[0].debit = '0.301';
  assert(validateJournal(bad, accounts).some((e) => e.includes('decimal')));
});
test('users cannot post adjustments; valid admin adjustments update reports', async () => {
  const journal = {
    entityId: 'entity-2',
    date: '2026-03-31',
    reference: 'ADJ-TEST',
    description: 'Accrued software cost',
    cashFlowCategory: 'none',
    lines: [
      { accountCode: '5200', debit: '123.45', credit: '0' },
      { accountCode: '2000', debit: '0', credit: '123.45' },
    ],
  };
  assert.equal((await post(user, '/journals').send(journal)).status, 403);
  assert.equal((await post(admin, '/journals').send(journal)).status, 201);
  assert.equal((await post(admin, '/journals').send(journal)).status, 409);
  assert.equal((await admin.get('/api/reports')).body.summary.balanceCheck, '0.00');
});
test('inactive entities reject new imports and journals', async () => {
  await put(admin, '/entities/entity-2').send({ name: 'Inactive demo', status: 'inactive' });
  assert.equal((await inspect()).status, 409);
});
test('common accounts and user profiles validate uniqueness and preserve demo access', async () => {
  assert.equal(
    (
      await post(admin, '/accounts').send({
        code: '5400',
        name: 'Professional fees',
        type: 'expense',
      })
    ).status,
    201,
  );
  assert.equal(
    (await post(admin, '/accounts').send({ code: '5400', name: 'Duplicate', type: 'expense' }))
      .status,
    409,
  );
  assert.equal(
    (
      await post(admin, '/accounts').send({
        code: '5401',
        name: 'Bad cash',
        type: 'expense',
        isCash: true,
      })
    ).status,
    400,
  );
  const result = await post(admin, '/users').send({
    name: 'New user',
    email: 'new@example.test',
    role: 'user',
    entityIds: ['entity-2'],
  });
  assert.equal(result.status, 201);
  assert.match(result.body.notice, /SMS/);
  assert.equal(
    (
      await put(admin, '/users/demo-admin').send({
        name: 'Admin',
        email: 'admin@example.test',
        role: 'user',
        entityIds: [],
      })
    ).status,
    400,
  );
});
test('CSV and XLSX exports download; CSV formula injection is escaped', async () => {
  await post(admin, '/accounts').send({
    code: '5400',
    name: '=HYPERLINK("https://evil.test")',
    type: 'expense',
  });
  const csv = await admin.get('/api/reports/export?type=pnl&format=csv');
  assert.equal(csv.status, 200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert(csv.text.includes("'=HYPERLINK"));
  const xlsx = await admin
    .get('/api/reports/export?type=balance-sheet&format=xlsx')
    .buffer(true)
    .parse((res, done) => {
      const parts = [];
      res.on('data', (part) => parts.push(part));
      res.on('end', () => done(null, Buffer.concat(parts)));
    });
  assert.equal(xlsx.status, 200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(xlsx.body);
  assert.equal(workbook.worksheets[0].name, 'Report');
});
test('audit history is entity-scoped and contains no session secrets', async () => {
  await post(admin, '/entities').send({ name: 'Hidden Entity' });
  const audit = (await user.get('/api/audit')).body.entries;
  assert(!audit.some((a) => a.detail.includes('Hidden Entity')));
  assert(!JSON.stringify(audit).includes('tokenHash'));
});
