import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, waitFor, sleep, ORG_A, ORG_B } from './helpers.js';
import { createEventVia, editForm } from './events-helpers.js';

const KEY = 'catraca-parceiro-2026';
let srv; let a; let b; let api;
const call = (method, path, json) => api.req(method, '/api/partner' + path, { json, headers: { 'x-api-key': KEY } });
const status = async (t) => (await call('GET', '/tickets/' + t)).json().status;
const result = (html) => (html.match(/id="checkin-result"><strong>([^<]*)</) || [])[1];
const painel = (html) => Object.fromEntries([...html.split('id="painel"')[1].split('</table>')[0].matchAll(/<th>([^<]+)<\/th><td>([^<]+)<\/td>/g)].map((m) => [m[1], m[2]]));

before(async () => { srv = await startTestServer(); a = await new Client(srv.base).login(ORG_A); b = await new Client(srv.base).login(ORG_B); api = new Client(srv.base); });
after(async () => { await srv.close(); });

test('R11: cancelamento estorna confirmados, cancela pendentes e resiste à resposta tardia', async () => {
  const e3 = await createEventVia(a, { name: 'Show Cancelado', capacity: 5, price: '50,00', publish: true });
  const t5 = (await call('POST', '/events/' + e3 + '/purchases', { buyerEmail: 't5@example.com', cardNumber: '4000000000000003' })).json();
  const t6 = (await call('POST', '/events/' + e3 + '/purchases', { buyerEmail: 't6@example.com', cardNumber: '4000000000000001' })).json();
  await waitFor(async () => (await status(t6.ticketId)) === 'confirmed', { timeout: 250 });
  assert.equal(await status(t5.ticketId), 'pending');
  const c = await a.post('/org/events/' + e3 + '/cancel');
  assert.equal(c.status, 303);
  assert.equal(await status(t6.ticketId), 'refunded');
  assert.equal(await status(t5.ticketId), 'cancelled');
  await sleep(600); // a resposta "aprovado" de T5 chega (300-390 ms na escala de teste)
  assert.equal(await status(t5.ticketId), 'cancelled');
  const g = (await srv.pool.query('SELECT delivered_at IS NOT NULL AS delivered, applied FROM gateway_responses WHERE ticket_id = $1', [t5.ticketId])).rows[0];
  assert.deepEqual(g, { delivered: true, applied: false });

  // X-F06-F02 / X-F06-F03: fora da vitrine e da página pública; sem compra pela vitrine
  assert.doesNotMatch((await new Client(srv.base).get('/')).text, /Show Cancelado/);
  assert.equal((await new Client(srv.base).get('/events/' + e3)).status, 404);
  const p = new Client(srv.base);
  await p.post('/signup', { form: { name: 'P', email: 'p.f06@example.com', password: 'segredo1' } });
  assert.equal((await p.post('/events/' + e3 + '/buy', { form: { cardNumber: '4000000000000001' } })).status, 404);
  // X-F06-F04: fora da API, compra 404
  assert.equal((await call('GET', '/events')).json().some((x) => x.id === e3), false);
  const buy = await call('POST', '/events/' + e3 + '/purchases', { buyerEmail: 'x@example.com', cardNumber: '4000000000000001' });
  assert.equal(buy.status, 404);
  assert.equal(buy.text, '{"error":"event_not_available"}');
  // X-F06-F05: check-in e painel
  assert.equal(result((await a.post('/org/events/' + e3 + '/checkin', { form: { code: t6.code } })).text), 'Evento cancelado');
  const page = (await a.get('/org/events/' + e3)).text;
  assert.deepEqual(painel(page), { Confirmados: '0', Pendentes: '0', 'Check-ins': '0', 'Vagas disponíveis': '0', Receita: 'R$ 0,00', Estornados: '1' });
  // F06-C1: irreversível
  assert.match(page, /Evento cancelado/);
  assert.doesNotMatch(page, new RegExp('action="/org/events/' + e3 + '/(edit|publish|cancel)"'));
  assert.equal((await a.post('/org/events/' + e3 + '/edit', { form: editForm({ name: 'Volta' }) })).status, 409);
  assert.equal((await a.post('/org/events/' + e3 + '/publish')).status, 409);
  assert.equal((await a.post('/org/events/' + e3 + '/cancel')).status, 409);
  assert.equal((await srv.pool.query('SELECT status, name FROM events WHERE id = $1', [e3])).rows[0].status, 'cancelled');
});

test('R11: só evento publicado pode ser cancelado, e só pelo dono', async () => {
  const draft = await createEventVia(a, { name: 'Rascunho' });
  assert.equal((await a.post('/org/events/' + draft + '/cancel')).status, 409);
  const pub = await createEventVia(a, { name: 'Do A', publish: true });
  assert.equal((await b.post('/org/events/' + pub + '/cancel')).status, 404);
  assert.equal((await srv.pool.query('SELECT status FROM events WHERE id = $1', [pub])).rows[0].status, 'published');
});
