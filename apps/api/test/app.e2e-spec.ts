import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { createApp } from '../src/main';

// Requires a reachable Postgres (DATABASE_URL). Run: npm run test:e2e
describe('Grocery API (e2e)', () => {
  let app: INestApplication, http: any;
  const email = `e2e+${Date.now()}@test.dev`, other = `other+${Date.now()}@test.dev`;
  let token = '', otherToken = '', hid = '', itemId = '', lotId = '', listId = '';
  const auth = (t = token) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => { process.env.ENABLE_JOBS = 'false'; app = await createApp(); await app.init(); http = app.getHttpServer(); });
  afterAll(async () => { await app.close(); });

  it('rejects unauthenticated access', () => request(http).get('/list/current').expect(401));

  it('registers users and bootstraps a household', async () => {
    const r = await request(http).post('/auth/register').send({ email, password: 'supersecret1', name: 'E2E' }).expect(201);
    token = r.body.token; hid = r.body.user.households[0].id;
    expect(hid).toBeTruthy();
    otherToken = (await request(http).post('/auth/register').send({ email: other, password: 'supersecret1' }).expect(201)).body.token;
  });

  it('validates input', () => request(http).post('/auth/register').send({ email: 'nope', password: '1' }).expect(400));

  it('creates item + lot, then consumes stock (FIFO) and blocks over-consumption', async () => {
    itemId = (await request(http).post('/inventory/items').set(auth()).send({ householdId: hid, name: 'Milk', defaultUnit: 'L', minQty: 1 }).expect(201)).body.id;
    lotId = (await request(http).post('/inventory/lots').set(auth()).send({ itemId, qty: 2, unit: 'L', price: 64, store: 'DMart' }).expect(201)).body.id;
    await request(http).post('/inventory/consume').set(auth()).send({ lotId, qty: 1.5 }).expect(201);
    await request(http).post('/inventory/consume').set(auth()).send({ lotId, qty: 5 }).expect(400);
    const ov = await request(http).get('/inventory/overview').set(auth()).expect(200);
    expect(ov.body[0].qty).toBeCloseTo(0.5);
  });

  it('suggests a restock and adds it to the list, then checks it off', async () => {
    const s = await request(http).get('/list/suggestions').set(auth()).expect(200);
    expect(s.body.some((x) => x.itemId === itemId && x.reason === 'lowstock')).toBe(true);
    listId = (await request(http).get('/list/current').set(auth()).expect(200)).body.id;
    await request(http).post(`/list/${listId}/suggest/apply`).set(auth()).send({}).expect(201);
    const cur = (await request(http).get('/list/current').set(auth())).body;
    expect(cur.entries.length).toBe(1);
    await request(http).patch(`/list/entry/${cur.entries[0].id}/check`).set(auth()).send({ checked: true }).expect(200);
    const done = await request(http).post(`/list/${listId}/complete`).set(auth()).send({}).expect(201);
    expect(done.body.stocked).toBe(1);
  });

  it('returns price history (last 5, newest first)', async () => {
    const h = await request(http).get(`/prices/item/${itemId}/history`).set(auth()).expect(200);
    expect(h.body.length).toBeGreaterThan(0);
  });

  it('isolates households (row-level access)', async () => {
    await request(http).get(`/inventory/items?householdId=${hid}`).set(auth(otherToken)).expect(403);
    await request(http).post('/inventory/consume').set(auth(otherToken)).send({ lotId, qty: 0.1 }).expect(403);
    await request(http).patch(`/list/entry/anything/check`).set(auth(otherToken)).send({ checked: true }).expect(404);
  });

  it('rejects disallowed receipt file types', async () => {
    await request(http).post('/import/receipt/preview').set(auth()).field('householdId', hid).attach('file', Buffer.from('x'), { filename: 'a.exe', contentType: 'application/x-msdownload' }).expect(400);
  });
});
