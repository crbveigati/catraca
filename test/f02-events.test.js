import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, ORG_A, ORG_B, PARTICIPANT } from './helpers.js';
import { createEventVia, futureLocal, pastLocal, editForm } from './events-helpers.js';
import { validateEventInput } from '../src/events.js';

let srv; let a; let b;
before(async () => {
  srv = await startTestServer();
  a = await new Client(srv.base).login(ORG_A);
  b = await new Client(srv.base).login(ORG_B);
});
after(async () => { await srv.close(); });

test('R01: validação de evento', async () => {
  const base = { name: 'X', venue: 'Y', startsAt: futureLocal(), capacity: '2', price: '100,00' };
  assert.deepEqual(validateEventInput(base).errors, []);
  assert.match(validateEventInput({ ...base, startsAt: pastLocal() }).errors.join(), /precisa estar no futuro/);
  assert.match(validateEventInput({ ...base, capacity: '0' }).errors.join(), /lotação/);
  assert.match(validateEventInput({ ...base, capacity: '2.5' }).errors.join(), /lotação/);
  assert.match(validateEventInput({ ...base, price: '0' }).errors.join(), /maior que zero/);
  const r = await a.post('/org/events', { form: { ...base, name: 'Passado', startsAt: pastLocal() } });
  assert.equal(r.status, 422);
  assert.match(r.text, /A data de início precisa estar no futuro\./);
  const ok = await a.post('/org/events', { form: { ...base, name: 'Válido' } });
  assert.equal(ok.status, 303);
  assert.match(ok.location, /^\/org\/events\/evt_/);
});

test('R01: editar com data no passado é rejeitado', async () => {
  const id = await createEventVia(a, { name: 'Edição de data' });
  const r = await a.post('/org/events/' + id + '/edit', { form: editForm({ name: 'Edição de data', startsAt: pastLocal() }) });
  assert.equal(r.status, 422);
  assert.match(r.text, /A data de início precisa estar no futuro\./);
});

test('R02/R04: nasce rascunho fora da vitrine; publicado aparece; gestão com URL própria', async () => {
  const id = await createEventVia(a, { name: 'Jazz Rascunho' });
  const g = await a.get('/org/events/' + id);
  assert.equal(g.status, 200);
  assert.match(g.text, /Rascunho/);
  assert.match(g.text, new RegExp('action="/org/events/' + id + '/edit"'));
  assert.match(g.text, new RegExp('action="/org/events/' + id + '/publish"'));
  assert.doesNotMatch((await new Client(srv.base).get('/')).text, /Jazz Rascunho/);
  assert.equal((await a.post('/org/events/' + id + '/publish')).status, 303);
  assert.match((await a.get('/org/events/' + id)).text, /Publicado/);
  assert.match((await new Client(srv.base).get('/')).text, /Jazz Rascunho/);
  assert.match((await a.get('/org')).text, new RegExp('/org/events/' + id));
});

test('R03: lotação não fica menor que as vagas ocupadas; aumentar é aceito', async () => {
  const id = await createEventVia(a, { name: 'Lotação', capacity: 2, publish: true });
  await srv.pool.query('UPDATE events SET occupied = 2 WHERE id = $1', [id]);
  const down = await a.post('/org/events/' + id + '/edit', { form: editForm({ name: 'Lotação', capacity: '1' }) });
  assert.equal(down.status, 422);
  assert.match(down.text, /A lotação não pode ficar menor que as vagas ocupadas \(2\)\./);
  assert.equal((await srv.pool.query('SELECT capacity FROM events WHERE id = $1', [id])).rows[0].capacity, 2);
  const up = await a.post('/org/events/' + id + '/edit', { form: editForm({ name: 'Lotação', capacity: '3' }) });
  assert.equal(up.status, 303);
  assert.equal((await srv.pool.query('SELECT capacity FROM events WHERE id = $1', [id])).rows[0].capacity, 3);
  await assert.rejects(srv.pool.query('UPDATE events SET capacity = 1 WHERE id = $1', [id]), /occupied_within_capacity/);
});

test('R13: organizador B não vê nem opera evento de A; participante e visitante fora da área', async () => {
  const id = await createEventVia(a, { name: 'Segredo do A', venue: 'Porão Secreto', capacity: 7 });
  assert.doesNotMatch((await b.get('/org')).text, /Segredo do A/);
  const g = await b.get('/org/events/' + id);
  assert.equal(g.status, 404);
  assert.doesNotMatch(g.text, /Segredo do A|Porão Secreto/);
  assert.equal((await b.post('/org/events/' + id + '/edit', { form: editForm({ name: 'Hackeado' }) })).status, 404);
  assert.equal((await b.post('/org/events/' + id + '/publish')).status, 404);
  const row = (await srv.pool.query('SELECT name, status FROM events WHERE id = $1', [id])).rows[0];
  assert.deepEqual(row, { name: 'Segredo do A', status: 'draft' });
  const p = await new Client(srv.base).login(PARTICIPANT);
  for (const path of ['/org', '/org/events/' + id]) {
    const r = await p.get(path);
    assert.equal(r.status, 403);
    assert.doesNotMatch(r.text, /Segredo do A/);
    const v = await new Client(srv.base).get(path);
    assert.equal(v.status, 303);
    assert.match(v.location, /^\/login/);
  }
});

test('X-F02-F01: participante criado pelo cadastro recebe 403; sessão de organizador entra', async () => {
  const id = await createEventVia(a, { name: 'Cross F01' });
  const c = new Client(srv.base);
  await c.post('/signup', { form: { name: 'Novo', email: 'novo.f02@example.com', password: 'segredo1' } });
  assert.equal((await c.get('/org')).status, 403);
  assert.equal((await c.get('/org/events/' + id)).status, 403);
  assert.equal((await a.get('/org')).status, 200);
  assert.equal((await a.get('/org/events/' + id)).status, 200);
});
