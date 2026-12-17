import { Router } from 'express';
import { page, esc, brl, formatDateTime } from '../html.js';
import { listOnSale } from '../events.js';

// Vitrine pública: só eventos publicados e não cancelados (R02).
export function storeRoutes(pool) {
  const r = Router();

  r.get('/', async (req, res, next) => {
    try {
      const events = await listOnSale(pool);
      const body = events.length
        ? events.map((ev) => '<div class="card event" data-event-id="' + esc(ev.id) + '">'
          + '<h2>' + esc(ev.name) + '</h2>'
          + '<p>' + formatDateTime(ev.starts_at) + ' · ' + esc(ev.venue) + ' · ' + brl(ev.price_cents) + '</p>'
          + '<p>Vagas disponíveis: <span class="available">' + ev.available + '</span></p>'
          + '</div>').join('')
        : '<p>Nenhum evento à venda no momento.</p>';
      res.send(page(req.user, 'Vitrine', body));
    } catch (err) { next(err); }
  });

  return r;
}
