import express, { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { listOnSale } from '../events.js';
import { toIsoOffset } from '../html.js';
import { purchaseTicket, PurchaseError } from '../purchase.js';
import { EMAIL_RE, CARD_RE } from '../validate.js';

const ERROR_STATUS = { invalid_request: 422, event_not_available: 404, sold_out: 409 };

function sameKey(given, expected) {
  const a = Buffer.from(String(given)); const b = Buffer.from(String(expected));
  return a.length === b.length && timingSafeEqual(a, b);
}

// API de parceiros (contrato fixo). Ordem de verificação: chave (401) -> corpo (422) -> evento (404) -> vaga (409).
export function partnerRoutes(pool, config) {
  const r = Router();

  r.use((req, res, next) => {
    const key = req.get('X-Api-Key');
    if (!key || !sameKey(key, config.partnerApiKey)) return res.status(401).json({ error: 'unauthorized' });
    next();
  });
  r.use(express.json({ limit: '16kb' }));

  r.get('/events', async (req, res, next) => {
    try {
      const events = await listOnSale(pool);
      res.json(events.map((ev) => ({ id: ev.id, name: ev.name, startsAt: toIsoOffset(ev.starts_at), priceCents: ev.price_cents, availableSeats: ev.available })));
    } catch (err) { next(err); }
  });

  r.post('/events/:eventId/purchases', async (req, res, next) => {
    try {
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      const valid = typeof b.buyerEmail === 'string' && EMAIL_RE.test(b.buyerEmail.trim())
        && typeof b.cardNumber === 'string' && CARD_RE.test(b.cardNumber);
      if (!valid) return res.status(422).json({ error: 'invalid_request' });
      const t = await purchaseTicket(pool, config, { eventId: req.params.eventId, buyerEmail: b.buyerEmail.trim().toLowerCase(), cardNumber: b.cardNumber, channel: 'partner' });
      res.status(202).json({ ticketId: t.id, code: t.code, status: 'pending' });
    } catch (err) {
      if (err instanceof PurchaseError) return res.status(ERROR_STATUS[err.code]).json({ error: err.code });
      next(err);
    }
  });

  r.get('/tickets/:ticketId', async (req, res, next) => {
    try {
      const { rows } = await pool.query('SELECT id, code, event_id, status, checked_in FROM tickets WHERE id = $1', [req.params.ticketId]);
      if (!rows.length) return res.status(404).json({ error: 'ticket_not_found' });
      const t = rows[0];
      res.json({ ticketId: t.id, code: t.code, eventId: t.event_id, status: t.status, checkedIn: t.checked_in });
    } catch (err) { next(err); }
  });

  r.use((req, res) => res.status(404).json({ error: 'not_found' }));
  // JSON malformado ou corpo grande demais contam como corpo inválido.
  r.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large' || err.status === 400) return res.status(422).json({ error: 'invalid_request' });
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });
  return r;
}
