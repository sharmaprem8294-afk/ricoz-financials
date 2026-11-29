import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import request from 'supertest';
import { readFile } from 'node:fs/promises';
import { createStore } from '../../apps/api/src/store.js';
import { createApp } from '../../apps/api/src/app.js';

const replica = await MongoMemoryReplSet.create({
  binary: { version: '8.0.16' },
  replSet: { count: 1 },
});
const uri = replica.getUri('ricoz_integration');
let store = await createStore(uri);
let app = await createApp({ store, demoMode: true });
let agent = request.agent(app);
const origin = 'http://localhost:3000';
const post = (path) => agent.post(`/api${path}`).set('Origin', origin);
await post('/auth/demo').send({ role: 'admin' });
after(async () => {
  await store.close();
  await replica.stop();
});

test('MongoDB stores entities and rolls back a failed onboarding transaction', async () => {
  assert.equal(store.mode, 'mongodb');
  assert.equal((await post('/entities').send({ name: 'Persistent demo entity' })).status, 201);
  assert.equal(
    (await post('/entities').send({ name: 'Must roll back', userIds: ['unknown'] })).status,
    400,
  );
  const entities = await store.all('entities');
  assert.equal(entities.length, 5);
  assert(!entities.some((e) => e.name === 'Must roll back'));
});
test('MongoDB journal imports commit transactionally and report balances reconcile', async () => {
  const sample = await readFile(new URL('../../samples/transactions.csv', import.meta.url));
  const upload = await post('/imports/inspect')
    .field('entityId', 'entity-2')
    .attach('file', sample, 'sample.csv');
  assert.equal(upload.status, 201);
  const id = upload.body.import.id;
  const mapping = Object.fromEntries(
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
  assert.equal(
    (await post(`/imports/${id}/preview`).send({ mapping })).body.import.status,
    'ready',
  );
  assert.equal((await post(`/imports/${id}/commit`)).status, 200);
  assert.equal((await post(`/imports/${id}/commit`)).status, 409);
  assert.equal((await agent.get('/api/reports')).body.summary.balanceCheck, '0.00');
});
test('MongoDB persistence and cookie sessions survive application reconnection', async () => {
  const cookies = (await post('/auth/demo').send({ role: 'admin' })).headers['set-cookie'];
  await store.close();
  store = await createStore(uri);
  app = await createApp({ store, demoMode: true });
  const response = await request(app)
    .get('/api/bootstrap')
    .set(
      'Cookie',
      cookies.map((v) => v.split(';')[0]),
    );
  assert.equal(response.status, 200);
  assert.equal(response.body.entities.length, 5);
  assert.equal(response.body.storage, 'mongodb');
  agent = request.agent(app);
});
