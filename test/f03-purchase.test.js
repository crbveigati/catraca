import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, waitFor, ORG_A } from './helpers.js';
import { createEventVia, editForm } from './events-helpers.js';
import { purchaseTicket, PurchaseError } from '../src/purchase.js';
import { decideCharge } from '../src/gateway.js';

let srv; let a;
const ticketsOf = async (eventId) => (await srv.pool.query('SELECT * FROM tickets WHERE event_id = $1 ORDER BY created_at', [eventId])).rows;
const occupiedOf = async (eventId) => (await srv.pool.query('SELECT occupied FROM events WHERE id = $1', [eventId])).rows[0].occupied;
async function participant(tag) {
  const c = new Client(srv.base);
  const r = await c.post('/signup', { form: { name: 'Part ' + tag, email: tag + '@example.com', password: 'segredo1' } });
  assert.equal(r.status, 303);
  return c;
}

before(async () => { srv = await startTestServer(); a = await new Client(srv.base).login(ORG_A); });
after(async () => { await srv.close(); });

test('gateway: finais e faixas de atraso do brief no modo padrão', () => {
  const at = (card, x) => decideCharge(card, 1, () => x);
  assert.deepEqual([at('4000000000000001', 0), at('4000000000000001', 1)], [{ outcome: 'approved', delayMs: 2000 }, { outcome: 'approved', delayMs: 4500 }]);
  assert.equal(at('4000000000000002', 0.5).outcome, 'declined');
  assert.deepEqual([at('4000000000000003', 0).delayMs, at('4000000000000003', 1).delayMs], [30000, 39000]);
  assert.equal(at('4000000000000004', 0.5).outcome, 'declined');
  assert.ok(at('4000000000000004', 0).delayMs >= 30000);
  assert.equal(at('4000000000009999', 0.5).outcome, 'declined');
  assert.ok(at('4000000000009999', 1).delayMs <= 5000);
});

test('R06/R08/R09: compra na vitrine nasce pendente, confirma e aparece em Meus ingressos', async () => {
  const id = await createEventVia(a, { name: 'Show Vitrine', capacity: 2, publish: true });
  const p = await participant('vitrine1');
  const r = await p.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000003' } });
  assert.equal(r.status, 303);
  assert.equal(r.location, '/my-tickets');
  const pend = await p.get('/my-tickets');
  assert.match(pend.text, /Show Vitrine/);
  assert.match(pend.text, /pendente/);
  const code = pend.text.match(/class="code">([A-Z2-9]{8})</)[1];
  await waitFor(async () => /confirmado/.test((await p.get('/my-tickets')).text), { timeout: 3000 });
  assert.match((await p.get('/my-tickets')).text, new RegExp(code));
  const r2 = await p.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000001' } });
  assert.equal(r2.status, 303);
  await waitFor(async () => (await ticketsOf(id)).every((t) => t.status === 'confirmed'));
});

test('R05/R08: pendente ocupa vaga; recusa libera', async () => {
  const id = await createEventVia(a, { name: 'Recusa', capacity: 2, publish: true });
  const p = await participant('recusa1');
  await p.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000004' } });
  assert.equal(await occupiedOf(id), 1);
  assert.match((await p.get('/events/' + id)).text, /Vagas disponíveis: <span id="available">1</);
  assert.equal((await ticketsOf(id))[0].status, 'pending');
  await waitFor(async () => (await ticketsOf(id))[0].status === 'declined', { timeout: 3000 });
  assert.equal(await occupiedOf(id), 0);
  assert.match((await p.get('/my-tickets')).text, /recusado/);
});

test('R07: sem vaga, a vitrine exibe Ingressos esgotados e a compra é recusada', async () => {
  const id = await createEventVia(a, { name: 'Lotado', capacity: 1, publish: true });
  const p1 = await participant('lotado1');
  const p2 = await participant('lotado2');
  await p1.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000003' } });
  const pg = await p2.get('/events/' + id);
  assert.match(pg.text, /Ingressos esgotados/);
  assert.doesNotMatch(pg.text, /id="buy-form"/);
  assert.match((await p2.get('/')).text, /Ingressos esgotados/);
  const r = await p2.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000001' } });
  assert.equal(r.status, 409);
  assert.match(r.text, /Ingressos esgotados/);
  assert.equal((await ticketsOf(id)).length, 1);
});

test('R07: rajadas de 30 compras simultâneas em eventos de lotação 5 (5 rodadas)', async () => {
  for (let round = 1; round <= 5; round++) {
    const id = await createEventVia(a, { name: 'Rajada ' + round, capacity: 5, publish: true });
    const results = await Promise.all(Array.from({ length: 30 }, (_, k) => purchaseTicket(srv.pool, srv.config, {
      eventId: id, buyerEmail: 'carga' + k + '@example.com', cardNumber: '4000000000000001', channel: 'partner',
    }).then(() => 'ok', (e) => (e instanceof PurchaseError ? e.code : 'erro'))));
    assert.equal(results.filter((x) => x === 'ok').length, 5, 'rodada ' + round);
    assert.equal(results.filter((x) => x === 'sold_out').length, 25, 'rodada ' + round);
    assert.equal(await occupiedOf(id), 5);
    assert.equal((await ticketsOf(id)).length, 5);
    await waitFor(async () => (await ticketsOf(id)).every((t) => t.status === 'confirmed'));
  }
});

test('gateway: cartão sem 16 dígitos é rejeitado antes de criar o ingresso', async () => {
  const id = await createEventVia(a, { name: 'Cartão', capacity: 2, publish: true });
  const p = await participant('cartao1');
  const r = await p.post('/events/' + id + '/buy', { form: { cardNumber: '123' } });
  assert.equal(r.status, 422);
  assert.match(r.text, /O número do cartão precisa ter 16 dígitos\./);
  assert.equal((await ticketsOf(id)).length, 0);
  assert.equal(await occupiedOf(id), 0);
});

test('R09: código de ingresso é único no banco', async () => {
  const { rows } = await srv.pool.query("SELECT conname FROM pg_constraint WHERE conname = 'tickets_code_key'");
  assert.equal(rows.length, 1);
  const dup = await srv.pool.query('SELECT count(*) - count(DISTINCT code) AS d FROM tickets');
  assert.equal(Number(dup.rows[0].d), 0);
});

test('X-F03-F01: visitante é levado ao login para comprar', async () => {
  const id = await createEventVia(a, { name: 'Visitante', capacity: 2, publish: true });
  const v = new Client(srv.base);
  assert.match((await v.get('/events/' + id)).text, /Entre para comprar/);
  const r = await v.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000001' } });
  assert.equal(r.status, 303);
  assert.match(r.location, /^\/login/);
});

test('X-F03-F02: rascunho não vende; preço vale por compra; lotação respeita compras', async () => {
  const draft = await createEventVia(a, { name: 'Rascunho', capacity: 2 });
  const p = await participant('cross2');
  assert.equal((await p.get('/events/' + draft)).status, 404);
  assert.equal((await p.post('/events/' + draft + '/buy', { form: { cardNumber: '4000000000000001' } })).status, 404);
  const id = await createEventVia(a, { name: 'Preço', capacity: 2, publish: true });
  await p.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000001' } });
  assert.equal((await a.post('/org/events/' + id + '/edit', { form: editForm({ name: 'Preço', price: '150,00' }) })).status, 303);
  await p.post('/events/' + id + '/buy', { form: { cardNumber: '4000000000000001' } });
  assert.deepEqual((await ticketsOf(id)).map((t) => t.price_cents), [10000, 15000]);
  const down = await a.post('/org/events/' + id + '/edit', { form: editForm({ name: 'Preço', price: '150,00', capacity: '1' }) });
  assert.equal(down.status, 422);
});
