import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, Client, ORG_A, ORG_B, PARTICIPANT } from './helpers.js';
import { seed } from '../src/seed.js';

let srv;
before(async () => { srv = await startTestServer(); });
after(async () => { await srv.close(); });

test('F01: as três contas da seed entram e o papel vale na área do organizador', async () => {
  for (const email of [ORG_A, ORG_B]) {
    const c = await new Client(srv.base).login(email);
    assert.equal((await c.get('/org')).status, 200);
  }
  const p = await new Client(srv.base).login(PARTICIPANT);
  assert.equal((await p.get('/org')).status, 403);
  assert.match((await p.get('/')).text, /Participante Seed/);
});

test('F01: visitante é levado ao login na área do organizador', async () => {
  const r = await new Client(srv.base).get('/org');
  assert.equal(r.status, 303);
  assert.match(r.location, /^\/login/);
});

test('F01: participante cria conta, sai e entra; e-mail repetido é rejeitado', async () => {
  const c = new Client(srv.base);
  const r = await c.post('/signup', { form: { name: 'Ana Teste', email: 'ana.f01@example.com', password: 'segredo1' } });
  assert.equal(r.status, 303);
  assert.match((await c.get('/')).text, /Ana Teste/);
  assert.equal((await c.post('/logout')).status, 303);
  assert.match((await c.get('/')).text, /Entrar/);
  await c.login('ana.f01@example.com', 'segredo1');
  const dup = await new Client(srv.base).post('/signup', { form: { name: 'Outra', email: 'ana.f01@example.com', password: 'segredo2' } });
  assert.equal(dup.status, 422);
  assert.match(dup.text, /Já existe uma conta com este e-mail\./);
});

test('F01: cadastro sempre cria participante, mesmo com role=organizer', async () => {
  const c = new Client(srv.base);
  await c.post('/signup', { form: { name: 'Esperto', email: 'esperto@example.com', password: 'segredo1', role: 'organizer' } });
  assert.equal((await c.get('/org')).status, 403);
  const { rows } = await srv.pool.query("SELECT count(*)::int AS n FROM users WHERE role = 'organizer'");
  assert.equal(rows[0].n, 2);
});

test('F01: a seed pode rodar de novo sem erro nem duplicação', async () => {
  assert.equal(await seed(srv.pool), 0);
  assert.equal(await seed(srv.pool), 0);
  const { rows } = await srv.pool.query('SELECT count(*)::int AS n FROM users WHERE email LIKE $1', ['%@catraca.test']);
  assert.equal(rows[0].n, 3);
});
