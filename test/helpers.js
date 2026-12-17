import { createPool, migrate } from '../src/db.js';
import { seed } from '../src/seed.js';
import { createApp } from '../src/app.js';
import { config as baseConfig } from '../src/config.js';
import { startGatewayWorker } from '../src/gateway-worker.js';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(fn, { timeout = 4000, interval = 25 } = {}) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeout) throw new Error('waitFor: tempo esgotado');
    await sleep(interval);
  }
}

// Sobe a aplicação numa porta livre, com o banco de testes zerado, migrado e semeado.
export async function startTestServer() {
  const url = process.env.DATABASE_URL || '';
  if (!/_test$/.test(new URL(url).pathname)) throw new Error('os testes só rodam num banco *_test');
  const config = { ...baseConfig, gatewayDelayScale: Number(process.env.GATEWAY_DELAY_SCALE ?? 0.01), gatewayPollMs: Number(process.env.GATEWAY_POLL_MS ?? 20) };
  const pool = createPool(url);
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(pool);
  await seed(pool);
  const app = createApp({ pool, config });
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const stoppers = [];
  const worker = startGatewayWorker(pool, config, { error: () => {} });
  stoppers.push(worker.stop);
  return {
    pool, base, config, stoppers,
    async close() { for (const s of stoppers) s(); await new Promise((r) => server.close(r)); await pool.end(); },
  };
}

export class Client {
  constructor(base) { this.base = base; this.cookie = ''; }
  async req(method, path, { form, json, raw, headers = {} } = {}) {
    const h = { ...headers };
    if (this.cookie) h.cookie = this.cookie;
    let body;
    if (form) { body = new URLSearchParams(form).toString(); h['content-type'] = 'application/x-www-form-urlencoded'; }
    if (json !== undefined) { body = JSON.stringify(json); h['content-type'] = 'application/json'; }
    if (raw !== undefined) { body = raw; h['content-type'] = h['content-type'] || 'application/json'; }
    const res = await fetch(this.base + path, { method, headers: h, body, redirect: 'manual' });
    const sc = res.headers.get('set-cookie');
    if (sc) { const m = sc.match(/sid=([^;]*)/); if (m) this.cookie = m[1] ? 'sid=' + m[1] : ''; }
    const text = await res.text();
    return { status: res.status, text, location: res.headers.get('location'), json: () => JSON.parse(text) };
  }
  get(p, o) { return this.req('GET', p, o); }
  post(p, o) { return this.req('POST', p, o); }
  async login(email, password = 'catraca123') {
    const r = await this.post('/login', { form: { email, password } });
    if (r.status !== 303) throw new Error('login falhou: ' + r.status);
    return this;
  }
}

export const ORG_A = 'org.a@catraca.test';
export const ORG_B = 'org.b@catraca.test';
export const PARTICIPANT = 'participante@catraca.test';
