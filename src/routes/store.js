import { Router } from 'express';
import { page, esc, brl, formatDateTime, errorsBlock, STATUS_LABEL } from '../html.js';
import { requireRole } from '../auth.js';
import { listOnSale, loadPublishedEvent } from '../events.js';
import { purchaseTicket, PurchaseError } from '../purchase.js';

const SOLD_OUT = '<p class="soldout" id="sold-out">Ingressos esgotados</p>';

const unavailable = (req, res) => res.status(404).send(page(req.user, 'Evento não disponível', '<p>Este evento não está à venda.</p>'));

function eventPage(user, ev, { errors = [], soldOut = false } = {}) {
  let body = errorsBlock(errors);
  body += '<p>' + formatDateTime(ev.starts_at) + ' · ' + esc(ev.venue) + ' · ' + brl(ev.price_cents) + '</p>';
  body += '<p>Vagas disponíveis: <span id="available">' + ev.available + '</span></p>';
  if (soldOut || ev.available <= 0) body += SOLD_OUT;
  else if (user?.role === 'participant') {
    body += '<form method="post" action="/events/' + esc(ev.id) + '/buy" id="buy-form">'
      + '<label>Número do cartão (16 dígitos) <input name="cardNumber" inputmode="numeric" maxlength="19" required></label>'
      + '<button type="submit">Comprar ingresso</button></form>';
  } else if (user?.role === 'organizer') body += '<p>Compras são feitas por contas de participante.</p>';
  else body += '<p><a href="/login?next=/events/' + esc(ev.id) + '">Entre para comprar</a> ou <a href="/signup">crie sua conta</a>.</p>';
  return page(user, ev.name, body);
}

export function storeRoutes(pool, config) {
  const r = Router();

  // Vitrine: só eventos publicados e não cancelados (R02); sem vaga, "Ingressos esgotados" (R07).
  r.get('/', async (req, res, next) => {
    try {
      const events = await listOnSale(pool);
      const body = events.length
        ? events.map((ev) => '<div class="card event" data-event-id="' + esc(ev.id) + '">'
          + '<h2><a href="/events/' + esc(ev.id) + '">' + esc(ev.name) + '</a></h2>'
          + '<p>' + formatDateTime(ev.starts_at) + ' · ' + esc(ev.venue) + ' · ' + brl(ev.price_cents) + '</p>'
          + '<p>Vagas disponíveis: <span class="available">' + ev.available + '</span></p>'
          + (ev.available <= 0 ? '<p class="soldout">Ingressos esgotados</p>' : '<p><a href="/events/' + esc(ev.id) + '">Comprar ingresso</a></p>')
          + '</div>').join('')
        : '<p>Nenhum evento à venda no momento.</p>';
      res.send(page(req.user, 'Vitrine', body));
    } catch (err) { next(err); }
  });

  r.get('/events/:id', async (req, res, next) => {
    try {
      const ev = await loadPublishedEvent(pool, req.params.id);
      if (!ev) return unavailable(req, res);
      res.send(eventPage(req.user, ev));
    } catch (err) { next(err); }
  });

  // Compra pela vitrine (R06): nasce pendente e é respondida sem esperar o gateway.
  r.post('/events/:id/buy', requireRole('participant'), async (req, res, next) => {
    try {
      const cardNumber = String(req.body.cardNumber || '').replace(/[\s-]/g, '');
      try {
        await purchaseTicket(pool, config, { eventId: req.params.id, userId: req.user.id, buyerEmail: req.user.email, cardNumber, channel: 'web' });
        return res.redirect(303, '/my-tickets');
      } catch (err) {
        if (!(err instanceof PurchaseError)) throw err;
        const ev = await loadPublishedEvent(pool, req.params.id);
        if (!ev || err.code === 'event_not_available') return unavailable(req, res);
        if (err.code === 'sold_out') return res.status(409).send(eventPage(req.user, ev, { soldOut: true }));
        return res.status(422).send(eventPage(req.user, ev, { errors: ['O número do cartão precisa ter 16 dígitos.'] }));
      }
    } catch (err) { next(err); }
  });

  // Meus ingressos (R09): evento, status e código de cada ingresso comprado.
  r.get('/my-tickets', requireRole('participant'), async (req, res, next) => {
    try {
      const { rows } = await pool.query(
        'SELECT t.code, t.status, t.checked_in, e.name, e.starts_at FROM tickets t JOIN events e ON e.id = t.event_id WHERE t.user_id = $1 ORDER BY t.created_at DESC',
        [req.user.id],
      );
      const body = rows.length
        ? '<p>Recarregue a página para ver o status atualizado.</p><table id="tickets"><tr><th>Evento</th><th>Data</th><th>Status</th><th>Código</th></tr>'
          + rows.map((t) => '<tr class="ticket"><td>' + esc(t.name) + '</td><td>' + formatDateTime(t.starts_at) + '</td><td class="status">' + STATUS_LABEL[t.status] + '</td><td class="code">' + esc(t.code) + '</td></tr>').join('')
          + '</table>'
        : '<p>Você ainda não comprou ingressos.</p>';
      res.send(page(req.user, 'Meus ingressos', body));
    } catch (err) { next(err); }
  });

  return r;
}
