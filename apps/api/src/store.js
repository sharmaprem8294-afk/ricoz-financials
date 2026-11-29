import mongoose from 'mongoose';

const base = {
  id: { type: String, required: true, unique: true },
  createdAt: { type: String, required: true },
};
const definitions = {
  entities: {
    ...base,
    code: { type: String, unique: true, required: true },
    name: { type: String, required: true },
    parentId: { type: String, default: null },
    currency: { type: String, enum: ['INR'], required: true },
    financialYearStartMonth: { type: Number, enum: [4], required: true },
    status: { type: String, enum: ['active', 'inactive'], required: true },
    industry: String,
    email: String,
    address: String,
    registrationNumber: String,
  },
  users: {
    ...base,
    name: { type: String, required: true },
    email: { type: String, unique: true, required: true },
    role: { type: String, enum: ['admin', 'user'], required: true },
    entityIds: [String],
    status: { type: String, enum: ['active', 'inactive'], required: true },
    demoIdentity: { type: Boolean, default: false },
  },
  accounts: {
    ...base,
    code: { type: String, unique: true, required: true },
    name: { type: String, required: true },
    type: {
      type: String,
      enum: ['asset', 'liability', 'equity', 'revenue', 'expense'],
      required: true,
    },
    isCash: { type: Boolean, default: false },
  },
  journals: {
    ...base,
    entityId: { type: String, required: true, index: true },
    date: { type: String, required: true, index: true },
    reference: { type: String, required: true },
    description: String,
    source: { type: String, enum: ['seed', 'import', 'adjustment'], required: true },
    cashFlowCategory: {
      type: String,
      enum: ['operating', 'investing', 'financing', 'none'],
      required: true,
    },
    fingerprint: { type: String, required: true },
    importId: String,
    createdBy: String,
    lines: [
      {
        _id: false,
        accountCode: { type: String, required: true },
        debit: { type: String, required: true },
        credit: { type: String, required: true },
        counterpartyEntityId: { type: String, default: null },
      },
    ],
  },
  imports: {
    ...base,
    entityId: { type: String, required: true, index: true },
    fileName: String,
    createdBy: String,
    status: { type: String, enum: ['mapping', 'invalid', 'ready', 'completed'], required: true },
    headers: [String],
    sourceRows: [mongoose.Schema.Types.Mixed],
    mapping: mongoose.Schema.Types.Mixed,
    preview: [mongoose.Schema.Types.Mixed],
    validationErrors: [mongoose.Schema.Types.Mixed],
    rowCount: Number,
    journalCount: Number,
    completedAt: String,
  },
  audit: {
    ...base,
    actorId: String,
    actorName: String,
    action: String,
    entityId: { type: String, default: null },
    detail: String,
  },
  sessions: {
    ...base,
    tokenHash: { type: String, unique: true, required: true },
    userId: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
};

// Keep the public `errors` contract without shadowing Mongoose's reserved
// document.errors property in the persisted schema.
function toMongo(name, value) {
  if (name !== 'imports' || !Object.hasOwn(value, 'errors')) return value;
  const { errors, ...rest } = value;
  return { ...rest, validationErrors: errors };
}
function fromMongo(name, value) {
  if (name !== 'imports' || !value) return value;
  const { validationErrors, ...rest } = value;
  return { ...rest, errors: validationErrors || [] };
}

export async function createStore(uri = '') {
  if (!uri) return memoryStore();
  const connection = await mongoose
    .createConnection(uri, { serverSelectionTimeoutMS: 10000 })
    .asPromise();
  const models = {};
  for (const [name, definition] of Object.entries(definitions)) {
    const schema = new mongoose.Schema(definition, {
      versionKey: false,
      id: false,
      strict: 'throw',
    });
    if (name === 'journals') {
      schema.index({ entityId: 1, fingerprint: 1 }, { unique: true });
      schema.index({ entityId: 1, date: 1, reference: 1 }, { unique: true });
    }
    models[name] = connection.model(name, schema);
    await models[name].init();
  }
  const make = (session) => ({
    mode: 'mongodb',
    async all(name, filter = {}) {
      const query = models[name].find(filter).select('-_id').lean();
      if (session) query.session(session);
      return (await query.exec()).map((value) => fromMongo(name, value));
    },
    async one(name, filter) {
      return (await this.all(name, filter))[0] || null;
    },
    async add(name, value) {
      await models[name].create([toMongo(name, value)], { session });
      return value;
    },
    async update(name, id, patch) {
      const result = await models[name]
        .findOneAndUpdate(
          { id },
          { $set: toMongo(name, patch) },
          { returnDocument: 'after', runValidators: true, session },
        )
        .select('-_id')
        .lean();
      return fromMongo(name, result);
    },
    async remove(name, filter) {
      await models[name].deleteMany(filter, { session });
    },
    async transaction(fn) {
      return connection.transaction((s) => fn(make(s)));
    },
    async close() {
      await connection.close();
    },
  });
  return make(null);
}

function memoryStore() {
  let data = Object.fromEntries(Object.keys(definitions).map((name) => [name, []]));
  let queue = Promise.resolve();
  const matches = (row, filter) =>
    Object.entries(filter).every(([key, value]) => row[key] === value);
  const make = (getData) => ({
    mode: 'memory',
    async all(name, filter = {}) {
      return structuredClone(getData()[name].filter((row) => matches(row, filter)));
    },
    async one(name, filter) {
      return (await this.all(name, filter))[0] || null;
    },
    async add(name, value) {
      getData()[name].push(structuredClone(value));
      return structuredClone(value);
    },
    async update(name, id, patch) {
      const row = getData()[name].find((value) => value.id === id);
      if (!row) return null;
      Object.assign(row, structuredClone(patch));
      return structuredClone(row);
    },
    async remove(name, filter) {
      getData()[name] = getData()[name].filter((row) => !matches(row, filter));
    },
    async close() {},
  });
  return {
    ...make(() => data),
    async transaction(fn) {
      const run = queue.then(async () => {
        const snapshot = structuredClone(data);
        const result = await fn(make(() => snapshot));
        data = snapshot;
        return result;
      });
      queue = run.catch(() => {});
      return run;
    },
  };
}
