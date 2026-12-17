import { Router } from 'express';
import { page, esc, errorsBlock, brl, formatDateTime, toLocalInput, EVENT_STATUS_LABEL } from '../html.js';
import { requireRole } from '../auth.js';
import { validateEventInput, createEvent, updateEvent, publishEvent, loadOwnEvent, listOwnEvents } from '../events.js';

const FLASH = { created: 'Evento criado como rascunho.', updated: 'Evento atualizado.', published: 'Evento publicado.' };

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
async function renderManagement(pool, req, ev, { errors = [], msg = '', form = null } = {}) {
  const base = '/org/events/' + ev.id;
  let body = errorsBlock(errors) + (msg ? '<p class="msg" id="flash">' + esc(msg) + '</p>' : '');
  body += '<p>Status: <strong id="event-status">' + EVENT_STATUS_LABEL[ev.status] + '</strong></p>';
  body += '<p>Início: ' + formatDateTime(ev.starts_at) + ' · Local: ' + esc(ev.venue) + ' · Lotação: ' + ev.capacity + ' · Preço: ' + brl(ev.price_cents) + '</p>';
  body += '<p>Endereço desta página de gestão: <code>' + base + '</code></p>';
  if (ev.status === 'draft') body += '<form method="post" action="' + base + '/publish"><button type="submit">Publicar evento</button></form>';
  body += '<h2>Editar evento</h2>' + eventForm(base + '/edit', form || formFromEvent(ev), 'Salvar alterações');
  return page(req.user, ev.name, body);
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

  return r;
}
