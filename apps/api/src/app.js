import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import ExcelJS from 'exceljs';
import { randomBytes, createHash } from 'node:crypto';
import { z, ZodError } from 'zod';
import { createStore } from './store.js';
import { seed } from './seed.js';
import {
  AppError,
  assert,
  record,
  now,
  validDate,
  validateJournal,
  fingerprint,
  money,
  buildReport,
  D,
} from './accounting.js';
import { IMPORT_FIELDS, readUpload, validateImport } from './imports.js';

const hash = (token) => createHash('sha256').update(token).digest('hex');
const text = (max = 120) => z.string().trim().min(1).max(max);
const entitySchema = z
  .object({
    name: text(),
    parentId: z.string().max(80).nullable().default(null),
    currency: z.literal('INR').default('INR'),
    financialYearStartMonth: z.literal(4).default(4),
    status: z.enum(['active', 'inactive']).default('active'),
    industry: z.string().trim().max(100).default(''),
    email: z.union([z.email(), z.literal('')]).default(''),
    address: z.string().trim().max(500).default(''),
    registrationNumber: z.string().trim().max(80).default(''),
    userIds: z.array(z.string().max(80)).max(100).optional(),
  })
  .strict();
const userSchema = z
  .object({
    name: text(),
    email: z.email().transform((v) => v.toLowerCase()),
    role: z.enum(['admin', 'user']),
    entityIds: z.array(z.string().max(80)).max(100),
    status: z.enum(['active', 'inactive']).default('active'),
  })
  .strict();
const accountSchema = z
  .object({
    code: z.string().regex(/^\d{4,8}$/),
    name: text(),
    type: z.enum(['asset', 'liability', 'equity', 'revenue', 'expense']),
    isCash: z.boolean().default(false),
  })
  .strict()
  .refine((a) => !a.isCash || a.type === 'asset', 'Cash accounts must be assets.');
const journalSchema = z
  .object({
    entityId: text(80),
    date: text(10),
    reference: text(80),
    description: text(500),
    cashFlowCategory: z.enum(['operating', 'investing', 'financing', 'none']),
    lines: z
      .array(
        z
          .object({
            accountCode: text(8),
            debit: z.string().max(20),
            credit: z.string().max(20),
            counterpartyEntityId: z.string().max(80).nullable().optional(),
          })
          .strict(),
      )
      .min(2)
      .max(100),
  })
  .strict();

export async function createApp(options = {}) {
  const demoMode = options.demoMode ?? process.env.DEMO_MODE !== 'false';
  assert(
    demoMode,
    503,
    'Only demo authentication is implemented. Real-data mode is intentionally disabled.',
  );
  const store = options.store || (await createStore(process.env.MONGODB_URI || ''));
  await seed(store);
  const origin = options.origin || process.env.WEB_ORIGIN || 'http://localhost:3000';
  const secure = options.secure ?? process.env.COOKIE_SECURE === 'true';
  const app = express();
  app.locals.store = store;
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 1000,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too many requests. Please try again later.' },
    }),
  );
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin !== origin)
      return next(
        new AppError(403, 'Request origin is not allowed. Set WEB_ORIGIN to your frontend URL.'),
      );
    next();
  });
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/api',
    maxAge: 8 * 60 * 60 * 1000,
  };
  const audit = async (db, user, action, entityId, detail) =>
    db.add(
      'audit',
      record({
        actorId: user.id,
        actorName: user.name,
        action,
        entityId: entityId || null,
        detail,
      }),
    );
  const admin = (req, res, next) =>
    req.user.role === 'admin' ? next() : next(new AppError(403, 'Administrator access required.'));
  const allowed = (user, entityId) => user.role === 'admin' || user.entityIds.includes(entityId);
  async function requireEntity(db, user, id, writable = false) {
    assert(allowed(user, id), 403, 'You do not have access to this entity.');
    const entity = await db.one('entities', { id });
    assert(entity, 404, 'Entity not found.');
    if (writable)
      assert(
        entity.status === 'active',
        409,
        'Activate this entity before adding financial records.',
      );
    return entity;
  }
  const cleanUser = (user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    entityIds: user.entityIds,
    demoIdentity: user.demoIdentity,
    createdAt: user.createdAt,
  });
  const safeImport = ({ sourceRows, ...value }) => value;
  async function findImport(req) {
    const draft = await store.one('imports', { id: req.params.id });
    assert(draft, 404, 'Import not found.');
    await requireEntity(store, req.user, draft.entityId);
    return draft;
  }

  app.get('/api/health', (req, res) =>
    res.json({ status: 'ok', mode: 'demo', storage: store.mode }),
  );
  app.get('/api/meta', (req, res) =>
    res.json({
      mode: 'demo',
      storage: store.mode,
      smsConfigured: false,
      warning:
        'Public demonstration workspace. Use fictional data only. Mobile OTP is not connected.',
    }),
  );
  app.post(
    '/api/auth/demo',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 30,
      message: { error: 'Too many sign-ins. Try again in 15 minutes.' },
    }),
    async (req, res) => {
      const { role } = z
        .object({ role: z.enum(['admin', 'user']) })
        .strict()
        .parse(req.body);
      const user = await store.one('users', { id: role === 'admin' ? 'demo-admin' : 'demo-user' });
      assert(user?.status === 'active', 403, 'This demo profile is inactive.');
      const token = randomBytes(32).toString('hex');
      await store.transaction(async (db) => {
        if (req.cookies.ricoz_session)
          await db.remove('sessions', { tokenHash: hash(req.cookies.ricoz_session) });
        await db.add(
          'sessions',
          record({
            tokenHash: hash(token),
            userId: user.id,
            expiresAt: new Date(Date.now() + cookieOptions.maxAge),
          }),
        );
        await audit(
          db,
          user,
          'Demo sign-in',
          null,
          `Signed in as ${user.role}; not SMS authentication.`,
        );
      });
      res.cookie('ricoz_session', token, cookieOptions).json({ user: cleanUser(user) });
    },
  );
  app.use('/api', async (req, res, next) => {
    const token = req.cookies.ricoz_session;
    assert(token && /^[a-f0-9]{64}$/.test(token), 401, 'Sign in to the demo workspace.');
    const session = await store.one('sessions', { tokenHash: hash(token) });
    assert(
      session && new Date(session.expiresAt).getTime() > Date.now(),
      401,
      'Your session has expired. Sign in again.',
    );
    const user = await store.one('users', { id: session.userId });
    assert(user?.status === 'active', 401, 'Your profile is inactive.');
    req.user = user;
    next();
  });
  app.post('/api/auth/logout', async (req, res) => {
    await store.transaction((db) =>
      db.remove('sessions', { tokenHash: hash(req.cookies.ricoz_session) }),
    );
    res
      .clearCookie('ricoz_session', { httpOnly: true, sameSite: 'lax', secure, path: '/api' })
      .json({ ok: true });
  });
  app.get('/api/bootstrap', async (req, res) => {
    const entities = (await store.all('entities')).filter((e) => allowed(req.user, e.id));
    res.json({
      user: cleanUser(req.user),
      entities,
      accounts: (await store.all('accounts')).sort((a, b) => a.code.localeCompare(b.code)),
      users:
        req.user.role === 'admin'
          ? (await store.all('users')).map(cleanUser)
          : [cleanUser(req.user)],
      mode: 'demo',
      storage: store.mode,
      defaultPeriod: { from: '2025-04-01', to: '2026-03-31' },
    });
  });
  app.get('/api/entities', async (req, res) =>
    res.json({ entities: (await store.all('entities')).filter((e) => allowed(req.user, e.id)) }),
  );
  app.get('/api/entities/:id', async (req, res) =>
    res.json({ entity: await requireEntity(store, req.user, req.params.id) }),
  );
  async function saveEntity(req, res) {
    const { userIds, ...value } = entitySchema.parse(req.body);
    const result = await store.transaction(async (db) => {
      const all = await db.all('entities');
      const existing = req.params.id ? all.find((e) => e.id === req.params.id) : null;
      assert(!req.params.id || existing, 404, 'Entity not found.');
      let parent = value.parentId;
      const visited = new Set();
      while (parent) {
        assert(
          parent !== req.params.id && !visited.has(parent),
          400,
          'Parent relationship would create a cycle.',
        );
        visited.add(parent);
        const found = all.find((e) => e.id === parent);
        assert(found, 400, 'Parent company not found.');
        parent = found.parentId;
      }
      const entity = existing
        ? await db.update('entities', existing.id, value)
        : await db.add(
            'entities',
            record({ ...value, code: `RZ-${String(all.length + 1).padStart(3, '0')}` }),
          );
      if (userIds) {
        const users = await db.all('users');
        assert(
          userIds.every((id) => users.some((u) => u.id === id)),
          400,
          'An assigned user does not exist.',
        );
        for (const user of users) {
          const ids = user.entityIds.filter((id) => id !== entity.id);
          if (userIds.includes(user.id)) ids.push(entity.id);
          await db.update('users', user.id, { entityIds: ids });
        }
      }
      await audit(
        db,
        req.user,
        existing ? 'Entity updated' : 'Entity onboarded',
        entity.id,
        `${entity.name} · ${entity.code}`,
      );
      return entity;
    });
    res.status(req.params.id ? 200 : 201).json({ entity: result });
  }
  app.post('/api/entities', admin, saveEntity);
  app.put('/api/entities/:id', admin, saveEntity);
  app.get('/api/users', admin, async (req, res) =>
    res.json({ users: (await store.all('users')).map(cleanUser) }),
  );
  async function saveUser(req, res) {
    const value = userSchema.parse(req.body);
    const user = await store.transaction(async (db) => {
      const entities = await db.all('entities');
      assert(
        value.entityIds.every((id) => entities.some((e) => e.id === id)),
        400,
        'An assigned entity does not exist.',
      );
      const existing = req.params.id ? await db.one('users', { id: req.params.id }) : null;
      assert(!req.params.id || existing, 404, 'User not found.');
      assert(
        !existing?.demoIdentity || (value.role === existing.role && value.status === 'active'),
        400,
        'Built-in demo identities must keep their role and remain active.',
      );
      const duplicate = (await db.all('users')).some(
        (u) => u.email === value.email && u.id !== existing?.id,
      );
      assert(!duplicate, 409, 'A user with this email already exists.');
      const result = existing
        ? await db.update('users', existing.id, value)
        : await db.add('users', record({ ...value, demoIdentity: false }));
      await audit(
        db,
        req.user,
        existing ? 'User updated' : 'User profile created',
        null,
        `${result.name} · ${result.role}. No SMS invitation sent.`,
      );
      return result;
    });
    res.status(req.params.id ? 200 : 201).json({
      user: cleanUser(user),
      notice: 'Demo profile saved. SMS onboarding is not connected.',
    });
  }
  app.post('/api/users', admin, saveUser);
  app.put('/api/users/:id', admin, saveUser);
  app.get('/api/accounts', async (req, res) => res.json({ accounts: await store.all('accounts') }));
  app.post('/api/accounts', admin, async (req, res) => {
    const value = accountSchema.parse(req.body);
    const account = await store.transaction(async (db) => {
      assert(
        !(await db.one('accounts', { code: value.code })),
        409,
        'Account code already exists.',
      );
      const result = await db.add('accounts', record(value));
      await audit(db, req.user, 'Common account created', null, `${value.code} · ${value.name}`);
      return result;
    });
    res.status(201).json({ account });
  });
  app.post('/api/journals', admin, async (req, res) => {
    const value = journalSchema.parse(req.body);
    const journal = await store.transaction(async (db) => {
      await requireEntity(db, req.user, value.entityId, true);
      const entities = await db.all('entities');
      const errors = validateJournal(value, await db.all('accounts'), entities);
      assert(!errors.length, 422, 'Journal validation failed.', errors);
      const item = record({
        ...value,
        source: 'adjustment',
        createdBy: req.user.id,
        lines: value.lines.map((l) => ({
          ...l,
          counterpartyEntityId: l.counterpartyEntityId || null,
          debit: money(l.debit),
          credit: money(l.credit),
        })),
      });
      item.fingerprint = fingerprint(item);
      const existing = await db.all('journals', { entityId: value.entityId });
      assert(
        !existing.some(
          (j) =>
            j.fingerprint === item.fingerprint ||
            (j.reference === item.reference && j.date === item.date),
        ),
        409,
        'Duplicate journal reference or content.',
      );
      await db.add('journals', item);
      await audit(
        db,
        req.user,
        'Adjustment posted',
        value.entityId,
        `${item.reference} · ${item.description}`,
      );
      return item;
    });
    res.status(201).json({ journal });
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 1, fieldSize: 100 },
  });
  app.get('/api/imports', async (req, res) => {
    const imports = (await store.all('imports'))
      .filter((i) => allowed(req.user, i.entityId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(safeImport);
    res.json({ imports });
  });
  app.post('/api/imports/inspect', upload.single('file'), async (req, res) => {
    const entityId = text(80).parse(req.body.entityId);
    await requireEntity(store, req.user, entityId, true);
    const parsed = await readUpload(req.file);
    const draft = record({
      ...parsed,
      entityId,
      fileName: req.file.originalname.replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 120),
      createdBy: req.user.id,
      status: 'mapping',
      preview: [],
      errors: [],
      rowCount: parsed.sourceRows.length,
      journalCount: 0,
    });
    await store.transaction((db) => db.add('imports', draft));
    res.status(201).json({
      import: safeImport(draft),
      sample: parsed.sourceRows.slice(0, 5),
      fields: IMPORT_FIELDS,
    });
  });
  app.post('/api/imports/:id/preview', async (req, res) => {
    const draft = await findImport(req);
    assert(draft.status !== 'completed', 409, 'This import has already been committed.');
    const mapping = z.record(z.enum(IMPORT_FIELDS), z.string().max(80)).parse(req.body.mapping);
    const validation = validateImport(
      draft,
      mapping,
      await store.all('accounts'),
      await store.all('journals', { entityId: draft.entityId }),
      await store.all('entities'),
    );
    const patch = {
      mapping,
      preview: validation.preview.slice(0, 100),
      errors: validation.errors.slice(0, 200),
      journalCount: validation.journals.length,
      status: validation.errors.length ? 'invalid' : 'ready',
    };
    await store.transaction(async (db) => {
      const current = await db.one('imports', { id: draft.id });
      assert(current.status !== 'completed', 409, 'This import has already been committed.');
      await db.update('imports', draft.id, patch);
    });
    res.json({ import: safeImport({ ...draft, ...patch }), errorCount: validation.errors.length });
  });
  app.post('/api/imports/:id/commit', async (req, res) => {
    const result = await store.transaction(async (db) => {
      const draft = await db.one('imports', { id: req.params.id });
      assert(draft, 404, 'Import not found.');
      await requireEntity(db, req.user, draft.entityId, true);
      assert(
        draft.status === 'ready',
        409,
        'Validate this import successfully before committing. It may already be completed.',
      );
      const validation = validateImport(
        draft,
        draft.mapping,
        await db.all('accounts'),
        await db.all('journals', { entityId: draft.entityId }),
        await db.all('entities'),
      );
      assert(
        !validation.errors.length,
        422,
        'Data changed after preview. Revalidate the import.',
        validation.errors.slice(0, 200),
      );
      for (const journal of validation.journals) await db.add('journals', journal);
      const updated = await db.update('imports', draft.id, {
        status: 'completed',
        sourceRows: [],
        completedAt: now(),
        journalCount: validation.journals.length,
      });
      await audit(
        db,
        req.user,
        'Import completed',
        draft.entityId,
        `${draft.fileName} · ${draft.rowCount} lines · ${validation.journals.length} journals`,
      );
      return updated;
    });
    res.json({ import: safeImport(result) });
  });

  async function getReport(req) {
    const from = String(req.query.from || '2025-04-01'),
      to = String(req.query.to || '2026-03-31');
    assert(
      validDate(from) && validDate(to) && from <= to,
      400,
      'Select valid start and end dates in chronological order.',
    );
    const all = await store.all('entities');
    const accessible = all.filter((e) => allowed(req.user, e.id));
    const ids = req.query.entities
      ? String(req.query.entities).split(',').filter(Boolean)
      : accessible.map((e) => e.id);
    assert(
      ids.every((id) => accessible.some((e) => e.id === id)),
      403,
      'One or more selected entities are unavailable to your account.',
    );
    const entities = accessible.filter((e) => ids.includes(e.id));
    return buildReport({
      from,
      to,
      entities,
      accounts: await store.all('accounts'),
      journals: (await store.all('journals')).filter((j) => ids.includes(j.entityId)),
    });
  }
  app.get('/api/reports', async (req, res) => res.json(await getReport(req)));
  app.get('/api/reports/export', async (req, res) => {
    const type = z
      .enum(['pnl', 'balance-sheet', 'cash-flow', 'trial-balance', 'ledger', 'consolidated'])
      .parse(req.query.type || 'pnl');
    const format = z.enum(['csv', 'xlsx']).parse(req.query.format || 'csv');
    const report = await getReport(req);
    let rows;
    if (type === 'ledger')
      rows = [
        ['Date', 'Entity', 'Reference', 'Account', 'Description', 'Debit INR', 'Credit INR'],
        ...report.ledger.map((l) => [
          l.date,
          l.entity,
          l.reference,
          l.accountCode,
          l.description,
          l.debit,
          l.credit,
        ]),
      ];
    else if (type === 'cash-flow')
      rows = [['Cash flow', 'INR'], ...Object.entries(report.cashFlow).map(([k, v]) => [k, v])];
    else if (type === 'consolidated')
      rows = [
        ['Combined entity (no eliminations)', 'Revenue INR', 'Expenses INR', 'Profit INR'],
        ...report.entityPerformance.map((e) => [e.name, e.revenue, e.expenses, e.profit]),
      ];
    else if (type === 'trial-balance')
      rows = [
        ['Account code', 'Account name', 'Closing debit INR', 'Closing credit INR'],
        ...report.closingAccounts.map((a) => [
          a.code,
          a.name,
          D(a.netDebit).gt(0) ? a.netDebit : '0.00',
          D(a.netDebit).lt(0) ? money(D(a.netDebit).negated()) : '0.00',
        ]),
      ];
    else if (type === 'balance-sheet')
      rows = [
        ['Account code', 'Account name', 'Type', 'Closing INR'],
        ...report.closingAccounts
          .filter((a) => ['asset', 'liability', 'equity'].includes(a.type))
          .map((a) => [a.code, a.name, a.type, a.balance]),
        ['', 'Accumulated earnings (unclosed)', 'equity', report.retainedEarnings],
      ];
    else
      rows = [
        ['Account code', 'Account name', 'Type', 'Period INR'],
        ...report.periodAccounts
          .filter((a) => ['revenue', 'expense'].includes(a.type))
          .map((a) => [a.code, a.name, a.type, a.balance]),
        ['', 'Net profit', '', report.summary.profit],
      ];
    const safeCell = (v) => (/^[=+\-@\t\r]/.test(String(v)) ? `'${v}` : String(v ?? ''));
    rows = rows.map((row) => row.map(safeCell));
    rows.unshift(
      ['Ricoz demonstration report; INR; no statutory assurance or intercompany eliminations'],
      [
        `Period ${report.from} to ${report.to}; balance-sheet and trial-balance values are cumulative through ${report.to}`,
      ],
      [`Entities: ${report.entityPerformance.map((e) => e.name).join('; ')}`],
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ricoz-${type}-${report.to}.${format}"`,
    );
    if (format === 'xlsx') {
      const book = new ExcelJS.Workbook();
      const sheet = book.addWorksheet('Report');
      sheet.addRows(rows);
      sheet.columns.forEach((column) => {
        column.width = 28;
      });
      res
        .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        .send(Buffer.from(await book.xlsx.writeBuffer()));
    } else {
      res
        .type('text/csv')
        .send(
          '\uFEFF' +
            rows
              .map((row) => row.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(','))
              .join('\r\n'),
        );
    }
  });
  app.get('/api/audit', async (req, res) => {
    const entries = (await store.all('audit')).filter(
      (a) =>
        req.user.role === 'admin' ||
        (a.entityId ? allowed(req.user, a.entityId) : a.actorId === req.user.id),
    );
    res.json({
      entries: entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 200),
    });
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  app.use((error, req, res, next) => {
    if (error instanceof ZodError)
      return res.status(400).json({
        error: 'Check the submitted fields.',
        details: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      });
    if (error instanceof multer.MulterError)
      return res.status(400).json({
        error:
          error.code === 'LIMIT_FILE_SIZE'
            ? 'File must be 2 MB or smaller.'
            : 'Invalid multipart upload.',
      });
    if (error.code === 11000)
      return res
        .status(409)
        .json({ error: 'A matching record already exists. Refresh and try again.' });
    const status = error.status || 500;
    if (status === 500) console.error('API error:', error.message);
    res.status(status).json({
      error: status === 500 ? 'An unexpected error occurred. Please try again.' : error.message,
      ...(error.details ? { details: error.details } : {}),
    });
  });
  return app;
}
