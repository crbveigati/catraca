import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, waitFor, ORG_A } from './helpers.js';
import { createEventVia } from './events-helpers.js';

const KEY = 'catraca-parceiro-2026';
let srv; let a; let api;
const call = (method, path, json, key = KEY) => api.req(method, '/api/partner' + path, { json, headers: key ? { 'x-api-key': key } : {} });
const seatsOf = async (id) => (await call('GET', '/events')).json().find((e) => e.id === id)?.availableSeats;

before(async () => { srv = await startTestServer(); a = await new Client(srv.base).login(ORG_A); api = new Client(srv.base); });
after(async () => { await srv.close(); });

test('F04: sem chave ou com chave errada, 401 unauthorized nas três rotas', async () => {
  for (const key of [null, 'errada']) {
    for (const [m, p, body] of [['GET', '/events'], ['POST', '/events/x/purchases', { buyerEmail: 'a@b.com', cardNumber: '4000000000000001' }], ['GET', '/tickets/x']]) {
      const r = await call(m, p, body, key);
      assert.equal(r.status, 401);
      assert.equal(r.text, '{"error":"unauthorized"}');
    }
  }
});

test('R02/R05: listagem só com publicados, contrato de campos e vagas', async () => {
  const id = await createEventVia(a, { name: 'Jazz no Porão', capacity: 2 });
  assert.equal(await seatsOf(id), undefined);
  await a.post('/org/events/' + id + '/publish');
  const ev = (await call('GET', '/events')).json().find((e) => e.id === id);
  assert.deepEqual(Object.keys(ev).sort(), ['availableSeats', 'id', 'name', 'priceCents', 'startsAt']);
  assert.equal(ev.priceCents, 10000);
  assert.equal(ev.availableSeats, 2);
  assert.match(ev.startsAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/);
});

test('F04: compra 202 pending e ordem de erros 422 -> 404 -> 409', async () => {
  const id = await createEventVia(a, { name: 'Ordem', capacity: 1, publish: true });
  for (const bad of [{ buyerEmail: 'x@y.com', cardNumber: '123' }, { buyerEmail: 'sem-arroba', cardNumber: '4000000000000001' }, { cardNumber: '4000000000000001' }, { buyerEmail: 'x@y.com', cardNumber: 4000000000000001 }]) {
    const r = await call('POST', '/events/nao-existe/purchases', bad);
    assert.equal(r.status, 422);
    assert.equal(r.text, '{"error":"invalid_request"}');
  }
  const broken = await api.req('POST', '/api/partner/events/nao-existe/purchases', { raw: '{quebrado', headers: { 'x-api-key': KEY } });
  assert.equal(broken.status, 422);
  const ok = { buyerEmail: 'ana@example.com', cardNumber: '4000000000000001' };
  assert.equal((await call('POST', '/events/nao-existe/purchases', ok)).text, '{"error":"event_not_available"}');
  const draft = await createEventVia(a, { name: 'Rascunho API', capacity: 1 });
  const d = await call('POST', '/events/' + draft + '/purchases', ok);
  assert.equal(d.status, 404);
  const r = await call('POST', '/events/' + id + '/purchases', ok);
  assert.equal(r.status, 202);
  const body = r.json();
  assert.deepEqual(Object.keys(body).sort(), ['code', 'status', 'ticketId']);
  assert.equal(body.status, 'pending');
  const so = await call('POST', '/events/' + id + '/purchases', ok);
  assert.equal(so.status, 409);
  assert.equal(so.text, '{"error":"sold_out"}');
});

test('R07: duas rodadas de 30 compras simultâneas pela API em lotação 5', async () => {
  for (let round = 1; round <= 2; round++) {
    const id = await createEventVia(a, { name: 'Carga API ' + round, capacity: 5, publish: true });
    const codes = await Promise.all(Array.from({ length: 30 }, (_, k) => call('POST', '/events/' + id + '/purchases', { buyerEmail: 'carga' + k + '@example.com', cardNumber: '4000000000000001' }).then((r) => r.status)));
    assert.equal(codes.filter((c) => c === 202).length, 5);
    assert.equal(codes.filter((c) => c === 409).length, 25);
    assert.equal(await seatsOf(id), 0);
  }
});

test('F04: consulta de ingresso e 404 ticket_not_found', async () => {
  const id = await createEventVia(a, { name: 'Consulta', capacity: 2, publish: true });
  const t = (await call('POST', '/events/' + id + '/purchases', { buyerEmail: 'q@example.com', cardNumber: '4000000000000001' })).json();
  const got = await waitFor(async () => { const j = (await call('GET', '/tickets/' + t.ticketId)).json(); return j.status === 'confirmed' && j; });
  assert.deepEqual(got, { ticketId: t.ticketId, code: t.code, eventId: id, status: 'confirmed', checkedIn: false });
  const nf = await call('GET', '/tickets/tkt_inexistente');
  assert.equal(nf.status, 404);
  assert.equal(nf.text, '{"error":"ticket_not_found"}');
});

test('X-F04-F02: rascunho recusa compra; publicado pela gestão aceita', async () => {
  const id = await createEventVia(a, { name: 'Cross F02', capacity: 2 });
  const ok = { buyerEmail: 'c@example.com', cardNumber: '4000000000000001' };
  assert.equal((await call('POST', '/events/' + id + '/purchases', ok)).status, 404);
  await a.post('/org/events/' + id + '/publish');
  assert.equal((await call('POST', '/events/' + id + '/purchases', ok)).status, 202);
});

test('X-F04-F03: compra pela API ocupa vaga, recusa devolve; ingresso da vitrine é consultável', async () => {
  const id = await createEventVia(a, { name: 'Cross F03', capacity: 3, publish: true });
  const t = (await call('POST', '/events/' + id + '/purchases', { buyerEmail: 'd@example.com', cardNumber: '4000000000000004' })).json();
  assert.equal(await seatsOf(id), 2);
  await waitFor(async () => (await call('GET', '/tickets/' + t.ticketId)).json().status === 'declined');
  assert.equal(await seatsOf(id), 3);
  const p = new Client(srv.base);
  await p.post('/signup', { form: { name: 'Web', email: 'web.f04@example.com', password: 'segredo1' } });
  await p.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000001' } });
  const row = (await srv.pool.query("SELECT id, code FROM tickets WHERE event_id = $1 AND channel = 'web'", [id])).rows[0];
  const j = (await call('GET', '/tickets/' + row.id)).json();
  assert.equal(j.code, row.code);
  assert.equal(j.eventId, id);
});
