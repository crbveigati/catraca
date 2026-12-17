// Rajadas de compras simultâneas contra o serviço de compra (prova manual de R07).
// Uso (com o produto no ar): docker compose exec -T app node scripts/burst.js [rodadas=3] [--keep]
// Cada rodada cria um evento novo publicado (lotação 5) do organizador A e dispara 30 compras ao mesmo tempo.
// Sem --keep, os eventos de teste são apagados no fim para não poluir a vitrine.
import { config } from '../src/config.js';
import { createPool, tx } from '../src/db.js';
import { newId } from '../src/ids.js';
import { purchaseTicket, PurchaseError } from '../src/purchase.js';

const rounds = Number(process.argv.find((a) => /^\d+$/.test(a)) || 3);
const keep = process.argv.includes('--keep');
const pool = createPool(config.databaseUrl);
let ok = true;
const created = [];
for (let i = 1; i <= rounds; i++) {
  const id = newId('evt');
  created.push(id);
  await pool.query(
    "INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents, status) VALUES ($1, 'usr_org_a', $2, now() + interval '30 days', 'Teste de carga', 5, 1000, 'published')",
    [id, 'Rajada ' + i],
  );
  const results = await Promise.all(Array.from({ length: 30 }, (_, k) => purchaseTicket(pool, config, {
    eventId: id, buyerEmail: 'carga' + k + '@example.com', cardNumber: '4000000000000001', channel: 'partner',
  }).then(() => 'aceita', (e) => (e instanceof PurchaseError ? e.code : 'erro:' + e.message))));
  const count = (k) => results.filter((x) => x === k).length;
  const { rows } = await pool.query("SELECT occupied, (SELECT count(*)::int FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')) AS ocupadas FROM events WHERE id = $1", [id]);
  const line = 'rodada ' + i + ' evento=' + id + ' aceitas=' + count('aceita') + ' sold_out=' + count('sold_out') + ' outros=' + (30 - count('aceita') - count('sold_out')) + ' occupied=' + rows[0].occupied + ' ingressos_ocupando=' + rows[0].ocupadas;
  console.log(line);
  if (count('aceita') !== 5 || count('sold_out') !== 25 || rows[0].occupied !== 5 || rows[0].ocupadas !== 5) ok = false;
}
if (!keep) {
  for (const id of created) {
    await tx(pool, async (c) => {
      await c.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [id]);
      await c.query('DELETE FROM gateway_responses WHERE ticket_id IN (SELECT id FROM tickets WHERE event_id = $1)', [id]);
      await c.query('DELETE FROM tickets WHERE event_id = $1', [id]);
      await c.query('DELETE FROM events WHERE id = $1', [id]);
    });
  }
}
console.log(ok ? 'R07 OK em todas as rodadas' : 'R07 FALHOU');
await pool.end();
process.exit(ok ? 0 : 1);
