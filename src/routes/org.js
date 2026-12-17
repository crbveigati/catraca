import { Router } from 'express';
import { page, esc, errorsBlock, brl, formatDateTime, toLocalInput, EVENT_STATUS_LABEL, STATUS_LABEL } from '../html.js';
import { requireRole } from '../auth.js';
import { checkIn, CHECKIN_MESSAGES } from '../checkin.js';
import { eventDashboard } from '../dashboard.js';
import { cancelEvent } from '../cancel.js';
import { validateEventInput, createEvent, updateEvent, publishEvent, loadOwnEvent, listOwnEvents } from '../events.js';

const FLASH = { created: 'Evento criado como rascunho.', updated: 'Evento atualizado.', published: 'Evento publicado.', cancelled: 'Evento cancelado. Ingressos confirmados foram estornados e pendentes, cancelados.' };

// Evento de outro organizador (ou inexistente): 404 sem nenhum dado do evento (R13).
const notFound = (req, res) => res.status(404).send(page(req.user, 'Evento não encontrado', '<p>Evento não encontrado.</p>'));

function eventForm(action, form, submitLabel) {
  return '<form method="post" action="' + action + '" id="event-form">'
    + '<label>Nome <input name="name" value="' + esc(form.name) + '" required></label>'
    + '<label>Início (horário de Brasília) <input name="startsAt" type="datetime-local" value="' + esc(form.startsAt) + '" required></label>'
    + '<label>Local <input name="venue" value="' + esc(form.venue) + '" required></label>'
    + '<label>Lotação <input name="capacity" type="number" min="1" step="1" value="' + esc(form.capacity) + '" required></label>'
    + '<label>Preço (R$) <input name="price" value="' + esc(form.price) + '" placeholder="100,00" required></label>'
    + '<button type="submit">' + submitLabel + '</button></form>';
}

const formFromEvent = (ev) => ({ name: ev.name, startsAt: toLocalInput(ev.starts_at), venue: ev.venue, capacity: ev.capacity, price: (ev.price_cents / 100).toFixed(2).replace('.', ',') });

// Página de gestão do evento (R04): editar, publicar e, nas features seguintes, check-in, painel e cancelamento.
async function renderManagement(pool, req, ev, { errors = [], msg = '', form = null, checkinResult = '' } = {}) {
  const base = '/org/events/' + ev.id;
  let body = errorsBlock(errors) + (msg ? '<p class="msg" id="flash">' + esc(msg) + '</p>' : '');
  body += '<p>Status: <strong id="event-status">' + EVENT_STATUS_LABEL[ev.status] + '</strong></p>';
  body += '<p>Início: ' + formatDateTime(ev.starts_at) + ' · Local: ' + esc(ev.venue) + ' · Lotação: ' + ev.capacity + ' · Preço: ' + brl(ev.price_cents) + '</p>';
  body += '<p>Endereço desta página de gestão: <code>' + base + '</code></p>';
  if (ev.status === 'cancelled') {
    // F06 (R11): cancelamento é irreversível; sem edição, publicação ou novo cancelamento.
    body += '<p class="error" id="cancelled-notice"><strong>Evento cancelado</strong>. Não pode mais ser editado nem publicado.</p>';
  } else {
    if (ev.status === 'draft') body += '<form method="post" action="' + base + '/publish"><button type="submit">Publicar evento</button></form>';
    if (ev.status === 'published') body += '<form method="post" action="' + base + '/cancel" id="cancel-form" onsubmit="return confirm(\'Cancelar o evento? Isso estorna os ingressos confirmados e não pode ser desfeito.\')"><button type="submit">Cancelar evento</button></form>';
    body += '<h2>Editar evento</h2>' + eventForm(base + '/edit', form || formFromEvent(ev), 'Salvar alterações');
  }
  body += await operationSections(pool, ev, checkinResult);
  return page(req.user, ev.name, body);
}

// F05: check-in (R10), painel (R12) e ingressos do evento, na página de gestão.
async function operationSections(pool, ev, checkinResult) {
  const base = '/org/events/' + ev.id;
  let html = '<h2>Check-in</h2>';
  if (checkinResult) html += '<p class="msg" id="checkin-result"><strong>' + esc(checkinResult) + '</strong></p>';
  html += '<form method="post" action="' + base + '/checkin" id="checkin-form"><label>Código do ingresso <input name="code" maxlength="16" required autofocus></label><button type="submit">Validar entrada</button></form>';
  const d = await eventDashboard(pool, ev.id);
  html += '<h2>Painel</h2><table id="painel">'
    + [['Confirmados', d.confirmed], ['Pendentes', d.pending], ['Check-ins', d.checkins], ['Vagas disponíveis', d.available], ['Receita', brl(d.revenue)], ['Estornados', d.refunded]]
      .map(([k, v]) => '<tr><th>' + k + '</th><td>' + v + '</td></tr>').join('')
    + '</table>';
  const { rows } = await pool.query('SELECT code, channel, buyer_email, status, checked_in, price_cents FROM tickets WHERE event_id = $1 ORDER BY created_at', [ev.id]);
  html += '<h2>Ingressos</h2>' + (rows.length
    ? '<table id="event-tickets"><tr><th>Código</th><th>Canal</th><th>Comprador</th><th>Status</th><th>Check-in</th><th>Preço pago</th></tr>'
      + rows.map((t) => '<tr><td>' + esc(t.code) + '</td><td>' + (t.channel === 'web' ? 'vitrine' : 'API') + '</td><td>' + esc(t.buyer_email) + '</td><td>' + STATUS_LABEL[t.status] + '</td><td>' + (t.checked_in ? 'sim' : 'não') + '</td><td>' + brl(t.price_cents) + '</td></tr>').join('')
      + '</table>'
    : '<p>Nenhum ingresso vendido.</p>');
  return html;
}

export function orgRoutes(pool) {
  const r = Router();
  r.use('/org', requireRole('organizer'));

  r.get('/org', async (req, res, next) => {
    try {
      const events = await listOwnEvents(pool, req.user.id);
      const rows = events.map((ev) => '<tr><td><a href="/org/events/' + esc(ev.id) + '">' + esc(ev.name) + '</a></td><td>' + EVENT_STATUS_LABEL[ev.status] + '</td><td>' + formatDateTime(ev.starts_at) + '</td><td>' + ev.occupied + '/' + ev.capacity + '</td></tr>').join('');
      const body = '<p><a href="/org/events/new">Criar evento</a></p>'
        + (events.length ? '<table id="my-events"><tr><th>Evento</th><th>Status</th><th>Início</th><th>Ocupação</th></tr>' + rows + '</table>' : '<p>Você ainda não tem eventos.</p>');
      res.send(page(req.user, 'Área do organizador', body));
    } catch (err) { next(err); }
  });

  r.get('/org/events/new', (req, res) => res.send(page(req.user, 'Novo evento', eventForm('/org/events', {}, 'Criar evento (rascunho)'))));

  r.post('/org/events', async (req, res, next) => {
    try {
      const { errors, value } = validateEventInput(req.body);
      if (errors.length) return res.status(422).send(page(req.user, 'Novo evento', errorsBlock(errors) + eventForm('/org/events', req.body, 'Criar evento (rascunho)')));
      const ev = await createEvent(pool, req.user.id, value);
      res.redirect(303, '/org/events/' + ev.id + '?ok=created');
    } catch (err) { next(err); }
  });

  r.get('/org/events/:id', async (req, res, next) => {
    try {
      const ev = await loadOwnEvent(pool, req.user.id, req.params.id);
      if (!ev) return notFound(req, res);
      res.send(await renderManagement(pool, req, ev, { msg: FLASH[req.query.ok] || '' }));
    } catch (err) { next(err); }
  });

  r.post('/org/events/:id/edit', async (req, res, next) => {
    try {
      const ev = await loadOwnEvent(pool, req.user.id, req.params.id);
      if (!ev) return notFound(req, res);
      if (ev.status === 'cancelled') return res.status(409).send(await renderManagement(pool, req, ev, { errors: ['Evento cancelado não pode ser editado.'] }));
      const { errors, value } = validateEventInput(req.body);
      if (errors.length) return res.status(422).send(await renderManagement(pool, req, ev, { errors, form: req.body }));
      const result = await updateEvent(pool, req.user.id, ev.id, value);
      if (!result.ok) {
        if (result.reason === 'not_found') return notFound(req, res);
        return res.status(result.reason === 'cancelled' ? 409 : 422).send(await renderManagement(pool, req, result.event, { errors: [result.message], form: req.body }));
      }
      res.redirect(303, '/org/events/' + ev.id + '?ok=updated');
    } catch (err) { next(err); }
  });

  r.post('/org/events/:id/publish', async (req, res, next) => {
    try {
      const ev = await loadOwnEvent(pool, req.user.id, req.params.id);
      if (!ev) return notFound(req, res);
      if (!(await publishEvent(pool, req.user.id, ev.id))) {
        return res.status(409).send(await renderManagement(pool, req, ev, { errors: ['Só um evento em rascunho pode ser publicado.'] }));
      }
      res.redirect(303, '/org/events/' + ev.id + '?ok=published');
    } catch (err) { next(err); }
  });

  // F06 (R11): cancelar evento publicado (rascunho ou já cancelado: 409; de outro organizador: 404).
  r.post('/org/events/:id/cancel', async (req, res, next) => {
    try {
      const ev = await loadOwnEvent(pool, req.user.id, req.params.id);
      if (!ev) return notFound(req, res);
      const result = await cancelEvent(pool, req.user.id, ev.id);
      if (!result.ok) {
        const fresh = await loadOwnEvent(pool, req.user.id, ev.id);
        return res.status(409).send(await renderManagement(pool, req, fresh, { errors: ['Só um evento publicado pode ser cancelado.'] }));
      }
      res.redirect(303, '/org/events/' + ev.id + '?ok=cancelled');
    } catch (err) { next(err); }
  });

  r.post('/org/events/:id/checkin', async (req, res, next) => {
    try {
      const ev = await loadOwnEvent(pool, req.user.id, req.params.id);
      if (!ev) return notFound(req, res);
      const key = await checkIn(pool, ev.id, req.body.code);
      const fresh = await loadOwnEvent(pool, req.user.id, ev.id);
      res.send(await renderManagement(pool, req, fresh, { checkinResult: CHECKIN_MESSAGES[key] }));
    } catch (err) { next(err); }
  });

  return r;
}
