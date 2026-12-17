# Spec F04 — API de parceiros

PRD: [F04](../../docs/PRD.md#f04--api-de-parceiros-contrato-fixo)

## Decisões técnicas
- Router Express montado em `/api/partner` **antes** do parser de formulário e da sessão; o primeiro middleware é a chave: `X-Api-Key` comparada com `PARTNER_API_KEY` (padrão `catraca-parceiro-2026`) em tempo constante; ausente ou errada → 401 `{"error":"unauthorized"}` em qualquer rota sob o prefixo, antes de ler o corpo.
- Corpo JSON (`express.json`, 16 kB). JSON malformado, campo ausente, campo que não é string, e-mail fora do formato `x@y.z` ou cartão fora de `^\d{16}$` → 422 `invalid_request`. Só depois a compra chama `purchaseTicket()` (F03), que devolve `event_not_available` (404: inexistente, rascunho ou cancelado) ou `sold_out` (409). Ordem: 401 → 422 → 404 → 409, como no contrato fixo.
- Listagem: `listOnSale()` (F02) → `{id, name, startsAt, priceCents, availableSeats}`, com `startsAt` em ISO-8601 com offset -03:00 e `availableSeats = capacity - occupied`.
- Compra: 202 `{ticketId, code, status:"pending"}`; ingresso com `channel='partner'` e sem conta vinculada, mas com o mesmo contador, gateway, painel, check-in e cancelamento.
- Consulta: `{ticketId, code, eventId, status, checkedIn}` de qualquer canal; inexistente → 404 `ticket_not_found`.
- Concorrência: herdada de `purchaseTicket()`; pool de 20 conexões.
