import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, waitFor, ORG_A, ORG_B } from './helpers.js';
import { createEventVia, editForm } from './events-helpers.js';

let srv; let a; let b;
const result = (html) => (html.match(/id="checkin-result"><strong>([^<]*)</) || [])[1];
const painel = (html) => Object.fromEntries([...html.split('id="painel"')[1].split('</table>')[0].matchAll(/<th>([^<]+)<\/th><td>([^<]+)<\/td>/g)].map((m) => [m[1], m[2]]));
const codeOf = async (eventId, status) => waitFor(async () => (await srv.pool.query('SELECT code FROM tickets WHERE event_id = $1 AND status = $2 ORDER BY created_at DESC LIMIT 1', [eventId, status])).rows[0]?.code);
let n = 0;
async function buy(eventId, card) {
  const c = new Client(srv.base);
  await c.post('/signup', { form: { name: 'P', email: 'f05.' + (++n) + '@example.com', password: 'segredo1' } });
  const r = await c.post('/events/' + eventId + '/buy', { form: { cardNumber: card } });
  assert.equal(r.status, 303);
}
const checkin = async (client, id, code) => client.post('/org/events/' + id + '/checkin', { form: { code } });

before(async () => { srv = await startTestServer(); a = await new Client(srv.base).login(ORG_A); b = await new Client(srv.base).login(ORG_B); });
after(async () => { await srv.close(); });

test('R10/R12: mensagens de check-in na ordem e painel', async () => {
  const e = await createEventVia(a, { name: 'Check-in', capacity: 3, publish: true });
  await buy(e, '4000000000000001');
  const c1 = await codeOf(e, 'confirmed');
  await buy(e, '4000000000000003');
  const c2 = await codeOf(e, 'pending');
  const eb = await createEventVia(b, { name: 'Do B', capacity: 1, publish: true });
  await buy(eb, '4000000000000001');
  const cb = await codeOf(eb, 'confirmed');
  assert.equal(result((await checkin(a, e, c1)).text), 'Entrada liberada');
  assert.equal(result((await checkin(a, e, c1.toLowerCase())).text), 'Ingresso já utilizado');
  assert.equal(result((await checkin(a, e, c2)).text), 'Ingresso não confirmado');
  assert.equal(result((await checkin(a, e, 'ZZZZZZZZ')).text), 'Ingresso inválido para este evento');
  assert.equal(result((await checkin(a, e, cb)).text), 'Ingresso inválido para este evento');
  const p = painel((await a.get('/org/events/' + e)).text);
  assert.deepEqual(p, { Confirmados: '1', Pendentes: '1', 'Check-ins': '1', 'Vagas disponíveis': '1', Receita: 'R$ 100,00', Estornados: '0' });
  await srv.pool.query("UPDATE events SET status = 'cancelled' WHERE id = $1", [e]);
  assert.equal(result((await checkin(a, e, c1)).text), 'Evento cancelado');
  assert.equal(result((await checkin(a, e, 'ZZZZZZZZ')).text), 'Ingresso inválido para este evento');
});

test('R03/R12: receita usa o preço vigente em cada compra', async () => {
  const e = await createEventVia(a, { name: 'Receita', capacity: 3, publish: true });
  await buy(e, '4000000000000001');
  await codeOf(e, 'confirmed');
  assert.equal((await a.post('/org/events/' + e + '/edit', { form: editForm({ name: 'Receita', capacity: '3', price: '150,00' }) })).status, 303);
  await buy(e, '4000000000000001');
  await waitFor(async () => painel((await a.get('/org/events/' + e)).text).Confirmados === '2');
  assert.equal(painel((await a.get('/org/events/' + e)).text).Receita, 'R$ 250,00');
});

test('X-F05-F02: check-in e painel só na gestão do dono', async () => {
  const e = await createEventVia(a, { name: 'Só do A', capacity: 2, publish: true });
  await buy(e, '4000000000000001');
  const c = await codeOf(e, 'confirmed');
  const g = await b.get('/org/events/' + e);
  assert.equal(g.status, 404);
  assert.doesNotMatch(g.text, /painel|Só do A/);
  const r = await checkin(b, e, c);
  assert.equal(r.status, 404);
  assert.equal((await srv.pool.query('SELECT checked_in FROM tickets WHERE code = $1', [c])).rows[0].checked_in, false);
});

test('X-F05-F03: compras da vitrine aparecem no painel conforme o gateway', async () => {
  const e = await createEventVia(a, { name: 'Gateway no painel', capacity: 3, publish: true });
  await buy(e, '4000000000000003');
  const code = await codeOf(e, 'pending');
  assert.equal(painel((await a.get('/org/events/' + e)).text).Pendentes, '1');
  assert.equal(result((await checkin(a, e, code)).text), 'Ingresso não confirmado');
  await waitFor(async () => painel((await a.get('/org/events/' + e)).text).Confirmados === '1', { timeout: 3000 });
  assert.equal(painel((await a.get('/org/events/' + e)).text).Pendentes, '0');
  assert.equal(result((await checkin(a, e, code)).text), 'Entrada liberada');
  await buy(e, '4000000000000002');
  await waitFor(async () => (await srv.pool.query("SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status = 'declined'", [e])).rows[0].n === 1);
  const p = painel((await a.get('/org/events/' + e)).text);
  assert.equal(p.Pendentes, '0');
  assert.equal(p.Confirmados, '1');
  assert.equal(p.Receita, 'R$ 100,00');
});
