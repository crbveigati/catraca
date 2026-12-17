import { tx } from './db.js';

// Entrega assíncrona das respostas do gateway que já venceram (due_at <= now()).
// Regra de ouro: a resposta só altera ingresso ainda pendente (R08/R11). Resposta tardia
// para ingresso cancelado ou estornado fica registrada com applied=false e não muda nada.
// Ordem de locks: resposta -> evento -> ingresso (a compra e o cancelamento travam evento -> ingresso).
export async function deliverOne(pool, ticketId) {
  return tx(pool, async (c) => {
    const { rows } = await c.query(
      'SELECT g.outcome, t.event_id FROM gateway_responses g JOIN tickets t ON t.id = g.ticket_id WHERE g.ticket_id = $1 AND g.delivered_at IS NULL FOR UPDATE OF g SKIP LOCKED',
      [ticketId],
    );
    if (!rows.length) return null;
    const { outcome, event_id: eventId } = rows[0];
    await c.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [eventId]);
    let applied;
    if (outcome === 'approved') {
      applied = (await c.query("UPDATE tickets SET status = 'confirmed' WHERE id = $1 AND status = 'pending'", [ticketId])).rowCount > 0;
    } else {
      applied = (await c.query("UPDATE tickets SET status = 'declined' WHERE id = $1 AND status = 'pending'", [ticketId])).rowCount > 0;
      // Recusa libera a vaga (R08), na mesma transação.
      if (applied) await c.query("UPDATE events SET occupied = occupied - 1 WHERE id = $1 AND status <> 'cancelled'", [eventId]);
    }
    await c.query('UPDATE gateway_responses SET delivered_at = now(), applied = $2 WHERE ticket_id = $1', [ticketId, applied]);
    return applied;
  });
}

export async function deliverDue(pool, limit = 100) {
  const { rows } = await pool.query(
    'SELECT ticket_id FROM gateway_responses WHERE delivered_at IS NULL AND due_at <= now() ORDER BY due_at LIMIT $1',
    [limit],
  );
  for (const { ticket_id: id } of rows) await deliverOne(pool, id);
  return rows.length;
}

export function startGatewayWorker(pool, config, log = console) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await deliverDue(pool); } catch (err) { log.error('entregador do gateway:', err.message); } finally { running = false; }
  }, config.gatewayPollMs);
  return { stop: () => clearInterval(timer) };
}
