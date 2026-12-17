# Spec F05 — Check-in e painel do evento

PRD: [F05](../../docs/PRD.md#f05--check-in-e-painel-do-evento)

## Decisões técnicas
- **Check-in** (`src/checkin.js`): `POST /org/events/:id/checkin` com `code` (normalizado: trim + maiúsculas), só para o dono (posse de F02; outro organizador → 404). Numa transação: `SELECT ... FROM tickets WHERE code=$1 AND event_id=$2 FOR UPDATE`; a primeira situação verdadeira define a mensagem: não achou (inexistente ou de outro evento) → "Ingresso inválido para este evento"; evento cancelado → "Evento cancelado"; status ≠ confirmed → "Ingresso não confirmado"; `checked_in` → "Ingresso já utilizado"; senão marca `checked_in=true` → "Entrada liberada". O lock na linha do ingresso impede duas entradas simultâneas com o mesmo código. A mensagem aparece em `<p id="checkin-result">` na própria página de gestão. O campo de check-in continua disponível em evento cancelado, então vale a lista.
- **Painel** (`src/dashboard.js`): uma consulta agregada em `tickets` por evento: Confirmados = status confirmed (com ou sem check-in); Pendentes = pending; Check-ins = confirmed com check-in; Receita = soma de `price_cents` (preço pago em cada compra) dos confirmados; Estornados = refunded; Vagas disponíveis = 0 se cancelado, senão lotação − (confirmados + pendentes). Exibido em `<table id="painel">` com os rótulos exatos e moeda `R$ 1.234,56`.
- A gestão passa a listar os ingressos do evento (código, canal, status, check-in).
