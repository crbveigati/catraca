import { toLocalInput } from '../src/html.js';

export const futureLocal = (days = 30) => toLocalInput(new Date(Date.now() + days * 86400000));
export const pastLocal = () => toLocalInput(new Date(Date.now() - 86400000));

// Cria um evento pela interface do organizador e devolve o id (da URL da página de gestão).
export async function createEventVia(client, { name, capacity = 2, price = '100,00', startsAt = futureLocal(), venue = 'Bar do Teste', publish = false } = {}) {
  const r = await client.post('/org/events', { form: { name, startsAt, venue, capacity: String(capacity), price } });
  if (r.status !== 303) throw new Error('criação falhou: ' + r.status + ' ' + r.text.slice(0, 300));
  const id = r.location.split('/').pop().split('?')[0];
  if (publish) {
    const p = await client.post('/org/events/' + id + '/publish');
    if (p.status !== 303) throw new Error('publicação falhou: ' + p.status);
  }
  return id;
}

export const editForm = (overrides = {}) => ({ name: 'Evento', startsAt: futureLocal(), venue: 'Bar do Teste', capacity: '2', price: '100,00', ...overrides });
