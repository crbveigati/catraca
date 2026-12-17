import { tx } from './db.js';

// R10: a primeira situação verdadeira, nesta ordem, define a mensagem.
export const CHECKIN_MESSAGES = {
  invalid: 'Ingresso inválido para este evento',
  cancelled: 'Evento cancelado',
  notConfirmed: 'Ingresso não confirmado',
  used: 'Ingresso já utilizado',
  ok: 'Entrada liberada',
};

// O lock na linha do ingresso impede duas entradas simultâneas com o mesmo código.
export async function checkIn(pool, eventId, rawCode) {
  const code = String(rawCode ?? '').trim().toUpperCase();
  return tx(pool, async (c) => {
    const { rows } = await c.query('SELECT id, status, checked_in FROM tickets WHERE code = $1 AND event_id = $2 FOR UPDATE', [code, eventId]);
    if (!rows.length) return 'invalid';
    const ev = (await c.query('SELECT status FROM events WHERE id = $1', [eventId])).rows[0];
    if (ev.status === 'cancelled') return 'cancelled';
    const t = rows[0];
    if (t.status !== 'confirmed') return 'notConfirmed';
    if (t.checked_in) return 'used';
    await c.query('UPDATE tickets SET checked_in = true WHERE id = $1', [t.id]);
    return 'ok';
  });
}
