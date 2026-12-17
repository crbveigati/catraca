export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function page(user, title, body) {
  const nav = ['<a href="/">Vitrine</a>'];
  if (user?.role === 'participant') nav.push('<a href="/my-tickets">Meus ingressos</a>');
  if (user?.role === 'organizer') nav.push('<a href="/org">Área do organizador</a>');
  if (user) nav.push('<span class="who">' + esc(user.name) + '</span><form method="post" action="/logout" class="inline"><button type="submit">Sair</button></form>');
  else nav.push('<a href="/login">Entrar</a>', '<a href="/signup">Criar conta</a>');
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<title>' + esc(title) + ' · Catraca</title><style>'
    + 'body{font-family:system-ui,sans-serif;max-width:900px;margin:1.5rem auto;padding:0 1rem;line-height:1.4}'
    + 'nav{display:flex;gap:1rem;align-items:center;border-bottom:1px solid #ccc;padding-bottom:.5rem;margin-bottom:1rem;flex-wrap:wrap}'
    + '.inline{display:inline}.msg{padding:.5rem;background:#eef6ee;border:1px solid #8b8}.error{padding:.5rem;background:#fdeeee;border:1px solid #c88}'
    + '.soldout{color:#a00;font-weight:bold}table{border-collapse:collapse;margin:.5rem 0}td,th{border:1px solid #ccc;padding:.25rem .6rem;text-align:left}'
    + 'label{display:block;margin:.4rem 0}input{padding:.25rem}.card{border:1px solid #ddd;padding:.6rem;margin:.6rem 0;border-radius:6px}'
    + '</style></head><body><nav><strong>Catraca</strong>' + nav.join(' ') + '</nav><main><h1>' + esc(title) + '</h1>' + body + '</main></body></html>';
}

export function errorsBlock(errors) {
  if (!errors || !errors.length) return '';
  return '<div class="error" id="errors"><ul>' + errors.map((e) => '<li>' + esc(e) + '</li>').join('') + '</ul></div>';
}

export function brl(cents) {
  const [int, dec] = (Number(cents) / 100).toFixed(2).split('.');
  return 'R$ ' + int.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + dec;
}

// Datas: interpretadas e exibidas no horário de Brasília (UTC-03:00, sem horário de verão).
const OFFSET_MS = -3 * 3600 * 1000;
export function toLocalInput(date) {
  return new Date(new Date(date).getTime() + OFFSET_MS).toISOString().slice(0, 16);
}
export function toIsoOffset(date) {
  return new Date(new Date(date).getTime() + OFFSET_MS).toISOString().slice(0, 19) + '-03:00';
}
export function formatDateTime(date) {
  const s = toLocalInput(date);
  return s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) + ' ' + s.slice(11, 16);
}
export function parseLocalInput(value) {
  const s = String(value ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return null;
  const d = new Date((s.length === 16 ? s + ':00' : s) + '-03:00');
  return Number.isNaN(d.getTime()) ? null : d;
}

// Preço em reais: aceita "100,00", "1.500,00", "100.50" e "100". Devolve centavos ou null.
export function parseMoney(value) {
  const t = String(value ?? '').trim().replace(/^R\$\s*/, '');
  let n;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t) || /^\d+,\d{1,2}$/.test(t)) n = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d+(\.\d{1,2})?$/.test(t)) n = t;
  else return null;
  return Math.round(Number(n) * 100);
}

export const STATUS_LABEL = { pending: 'pendente', confirmed: 'confirmado', declined: 'recusado', cancelled: 'cancelado', refunded: 'estornado' };
export const EVENT_STATUS_LABEL = { draft: 'Rascunho', published: 'Publicado', cancelled: 'Cancelado' };
