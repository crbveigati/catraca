import { tx } from './db.js';

// R11: cancelamento irreversível de evento publicado, numa transação só:
// trava o evento (compras concorrentes esperam e depois falham por status), estorna os
// confirmados e cancela os pendentes. O entregador do gateway só mexe em ingresso pendente,
// então resposta que chegue depois não muda nenhum deles.
export async function cancelEvent(pool, organizerId, eventId) {
  return tx(pool, async (c) => {
    const up = await c.query(
      "UPDATE events SET status = 'cancelled', occupied = 0 WHERE id = $1 AND organizer_id = $2 AND status = 'published' RETURNING id",
      [eventId, organizerId],
    );
    if (!up.rowCount) return { ok: false };
    const refunded = await c.query("UPDATE tickets SET status = 'refunded' WHERE event_id = $1 AND status = 'confirmed'", [eventId]);
    const cancelled = await c.query("UPDATE tickets SET status = 'cancelled' WHERE event_id = $1 AND status = 'pending'", [eventId]);
    return { ok: true, refunded: refunded.rowCount, cancelled: cancelled.rowCount };
  });
}
