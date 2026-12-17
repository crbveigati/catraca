import { newId } from './ids.js';
import { parseLocalInput, parseMoney } from './html.js';

// R01: campos obrigatórios, data no futuro (ao criar e ao editar), lotação inteira >= 1, preço > 0.
export function validateEventInput(body, now = new Date()) {
  const errors = [];
  const name = String(body.name ?? '').trim();
  const venue = String(body.venue ?? '').trim();
  const startsAt = parseLocalInput(body.startsAt);
  const capRaw = String(body.capacity ?? '').trim();
  const capacity = /^\d+$/.test(capRaw) ? Number(capRaw) : NaN;
  const priceCents = parseMoney(body.price);
  if (!name) errors.push('Informe o nome do evento.');
  if (!venue) errors.push('Informe o local.');
  if (!startsAt) errors.push('Informe a data e a hora de início (AAAA-MM-DDTHH:MM).');
  else if (startsAt.getTime() <= now.getTime()) errors.push('A data de início precisa estar no futuro.');
  if (!Number.isInteger(capacity) || capacity < 1) errors.push('A lotação precisa ser um número inteiro maior ou igual a 1.');
  if (priceCents === null || !(priceCents > 0)) errors.push('O preço precisa ser maior que zero.');
  return { errors, value: { name, venue, startsAt, capacity, priceCents } };
}

export async function createEvent(db, organizerId, v) {
  const id = newId('evt');
  await db.query(
    'INSERT INTO events (id, organizer_id, name, starts_at, venue, capacity, price_cents) VALUES ($1, $2, $3, $4, $5, $6, $7)',
    [id, organizerId, v.name, v.startsAt, v.venue, v.capacity, v.priceCents],
  );
  return { id };
}

// R03: a lotação nova só é gravada se não ficar menor que as vagas ocupadas, no mesmo UPDATE
// (sem janela entre ler e gravar). Mudança de preço vale só para compras futuras porque cada
// ingresso guarda o preço pago.
export async function updateEvent(db, organizerId, id, v) {
  const r = await db.query(
    "UPDATE events SET name = $3, starts_at = $4, venue = $5, capacity = $6, price_cents = $7 WHERE id = $1 AND organizer_id = $2 AND status <> 'cancelled' AND occupied <= $6 RETURNING *",
    [id, organizerId, v.name, v.startsAt, v.venue, v.capacity, v.priceCents],
  );
  if (r.rowCount) return { ok: true, event: r.rows[0] };
  const ev = await loadOwnEvent(db, organizerId, id);
  if (!ev) return { ok: false, reason: 'not_found' };
  if (ev.status === 'cancelled') return { ok: false, reason: 'cancelled', event: ev, message: 'Evento cancelado não pode ser editado.' };
  return { ok: false, reason: 'capacity', event: ev, message: 'A lotação não pode ficar menor que as vagas ocupadas (' + ev.occupied + ').' };
}

// R02: só rascunho vira publicado.
export async function publishEvent(db, organizerId, id) {
  const r = await db.query("UPDATE events SET status = 'published' WHERE id = $1 AND organizer_id = $2 AND status = 'draft'", [id, organizerId]);
  return r.rowCount > 0;
}

// R13: toda leitura da área do organizador passa por aqui ou por listOwnEvents.
export async function loadOwnEvent(db, organizerId, id) {
  const { rows } = await db.query('SELECT * FROM events WHERE id = $1 AND organizer_id = $2', [id, organizerId]);
  return rows[0] || null;
}

export async function listOwnEvents(db, organizerId) {
  const { rows } = await db.query('SELECT * FROM events WHERE organizer_id = $1 ORDER BY starts_at, id', [organizerId]);
  return rows;
}

export function availableSeats(ev) {
  return ev.status === 'cancelled' ? 0 : Math.max(ev.capacity - ev.occupied, 0);
}

// R02/R05: eventos à venda (publicados e não cancelados) com as vagas disponíveis.
export async function listOnSale(db) {
  const { rows } = await db.query("SELECT * FROM events WHERE status = 'published' ORDER BY starts_at, id");
  return rows.map((ev) => ({ ...ev, available: availableSeats(ev) }));
}

export async function loadPublishedEvent(db, id) {
  const { rows } = await db.query("SELECT * FROM events WHERE id = $1 AND status = 'published'", [id]);
  return rows[0] ? { ...rows[0], available: availableSeats(rows[0]) } : null;
}
