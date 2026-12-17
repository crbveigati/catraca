import { tx } from './db.js';
import { newId, newTicketCode } from './ids.js';
import { decideCharge } from './gateway.js';
import { CARD_RE } from './validate.js';

export class PurchaseError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// Compra de um ingresso (R05, R06, R07), usada pela vitrine e pela API de parceiros.
// R07 é garantida no banco: o UPDATE condicional reserva a vaga e trava a linha do evento;
// compras simultâneas esperam e reavaliam "occupied < capacity" sobre o valor já gravado.
// O CHECK occupied_within_capacity é a segunda barreira. Não há leitura de contagem seguida de escrita.
export async function purchaseTicket(pool, config, { eventId, userId = null, buyerEmail, cardNumber, channel }) {
  if (!CARD_RE.test(String(cardNumber ?? ''))) throw new PurchaseError('invalid_request');
  const decision = decideCharge(cardNumber, config.gatewayDelayScale);
  for (let attempt = 0; ; attempt++) {
    try {
      return await tx(pool, async (c) => {
        const up = await c.query(
          "UPDATE events SET occupied = occupied + 1 WHERE id = $1 AND status = 'published' AND occupied < capacity RETURNING price_cents",
          [String(eventId)],
        );
        if (!up.rowCount) {
          const { rows } = await c.query('SELECT status FROM events WHERE id = $1', [String(eventId)]);
          throw new PurchaseError(rows[0]?.status === 'published' ? 'sold_out' : 'event_not_available');
        }
        const id = newId('tkt');
        const code = newTicketCode();
        const priceCents = up.rows[0].price_cents; // preço vigente no momento da compra (R03)
        await c.query(
          'INSERT INTO tickets (id, code, event_id, user_id, buyer_email, channel, price_cents) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [id, code, String(eventId), userId, buyerEmail, channel, priceCents],
        );
        // A compra é respondida sem esperar o gateway (R06): a resposta fica agendada.
        await c.query(
          'INSERT INTO gateway_responses (ticket_id, outcome, due_at) VALUES ($1, $2, now() + make_interval(secs => $3))',
          [id, decision.outcome, decision.delayMs / 1000],
        );
        return { id, code, eventId: String(eventId), status: 'pending', priceCents };
      });
    } catch (err) {
      // Colisão de código (UNIQUE): refaz a transação inteira com outro código.
      if (err.code === '23505' && attempt < 3) continue;
      throw err;
    }
  }
}
