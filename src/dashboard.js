// R12: painel do evento, contando vendas da vitrine e da API.
// Receita = soma do preço pago (preço vigente em cada compra) dos ingressos confirmados.
export async function eventDashboard(db, eventId) {
  const { rows } = await db.query(
    "SELECT e.status, e.capacity,"
    + " count(t.id) FILTER (WHERE t.status = 'confirmed')::int AS confirmed,"
    + " count(t.id) FILTER (WHERE t.status = 'pending')::int AS pending,"
    + " count(t.id) FILTER (WHERE t.status = 'confirmed' AND t.checked_in)::int AS checkins,"
    + " COALESCE(sum(t.price_cents) FILTER (WHERE t.status = 'confirmed'), 0)::bigint AS revenue,"
    + " count(t.id) FILTER (WHERE t.status = 'refunded')::int AS refunded"
    + " FROM events e LEFT JOIN tickets t ON t.event_id = e.id WHERE e.id = $1 GROUP BY e.id",
    [eventId],
  );
  const d = rows[0];
  const available = d.status === 'cancelled' ? 0 : Math.max(d.capacity - d.confirmed - d.pending, 0);
  return { confirmed: d.confirmed, pending: d.pending, checkins: d.checkins, available, revenue: Number(d.revenue), refunded: d.refunded };
}
