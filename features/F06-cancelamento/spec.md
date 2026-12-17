# Spec F06 — Cancelamento de evento

PRD: [F06](../../docs/PRD.md#f06--cancelamento-de-evento)

## Decisões técnicas
- `POST /org/events/:id/cancel` (dono, evento publicado). Uma transação (`src/cancel.js`):
  1. `UPDATE events SET status='cancelled', occupied=0 WHERE id=$1 AND organizer_id=$2 AND status='published'` (pega o lock do evento; compras concorrentes esperam e depois falham por `status`);
  2. `UPDATE tickets SET status='refunded' WHERE event_id=$1 AND status='confirmed'`;
  3. `UPDATE tickets SET status='cancelled' WHERE event_id=$1 AND status='pending'`.
  Tudo acontece na resposta do cancelamento (bem antes dos 10 s de R11).
- Resposta tardia do gateway: o entregador de F03 só altera `status='pending'`, então ingresso cancelado/estornado nunca volta (a resposta fica registrada com `applied=false`).
- Irreversível: `status='cancelled'` não tem transição de saída; a edição de F02 já exige `status <> 'cancelled'` e a publicação exige `status='draft'`; as rotas respondem 409 com a mensagem. A gestão de evento cancelado não mostra formulário de edição, publicação nem cancelamento; mostra "Evento cancelado".
- Sai da vitrine, da página pública e da API porque todas usam `status='published'`; a compra falha com `event_not_available`.
