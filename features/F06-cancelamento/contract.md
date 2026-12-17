# Contrato F06 — Cancelamento de evento

## Pré-requisitos de ambiente

- Linux ou macOS com Docker (Compose v2), Git, curl e Node.js LTS.
- Clone limpo do repositório no commit avaliado; a porta 3300 livre.
- Subida: `./scripts/up.sh` (nenhum outro passo). Derrubar: `./scripts/down.sh`. Gates: `./scripts/gates.sh`.
- Variáveis usadas nos comandos: `WEB=http://localhost:3300`, `API=http://localhost:3300`, `KEY=catraca-parceiro-2026`.
- Contas da seed (senha `catraca123` para todas): organizador A `org.a@catraca.test`, organizador B `org.b@catraca.test`, participante `participante@catraca.test`.
- Login por linha de comando: `curl -s -c a.txt -b a.txt -o /dev/null -w '%{http_code}' -X POST $WEB/login --data-urlencode email=org.a@catraca.test --data-urlencode password=catraca123` (responde 303 e grava o cookie `sid`).
- Acesso ao banco para inspeção: `docker compose exec -T db psql -U catraca -d catraca -c "..."`.
- Campos dos formulários (application/x-www-form-urlencoded): cadastro `POST /signup` → `name, email, password`; login `POST /login` → `email, password`; evento `POST /org/events` e `POST /org/events/{id}/edit` → `name, startsAt, venue, capacity, price` (todos obrigatórios); compra `POST /events/{id}/buy` → `cardNumber`; check-in `POST /org/events/{id}/checkin` → `code`. Publicar e cancelar: `POST /org/events/{id}/publish` e `POST /org/events/{id}/cancel`, sem corpo. A criação responde 303 com `Location: /org/events/{id}?ok=created`.
- Datas dos formulários: `startsAt` no formato `AAAA-MM-DDTHH:MM` (horário de Brasília); preço como `100,00`.

Onde ler os dados na interface: na gestão `/org/events/{id}` (como o dono), evento cancelado mostra `<p class="error" id="cancelled-notice"><strong>Evento cancelado</strong>...` e não tem os formulários `action=".../edit"`, `.../publish` nem `.../cancel`; o resultado do check-in fica em `<p class="msg" id="checkin-result"><strong>MENSAGEM</strong></p>`; o painel é `<table id="painel">` com linhas `<tr><th>Confirmados</th><td>N</td></tr>` (Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita no formato `R$ 0,00`, Estornados). O cancelamento responde 303 com `Location: /org/events/{id}?ok=cancelled`.

Preparação comum: como A, um evento publicado E3 (lotação 5, 50,00). Pela API, compre com `4000000000000003` (T5, fica pendente 30–39 s) e logo depois com `4000000000000001` (T6, código C6). O corpo da compra pela API precisa ter os dois campos, como em F04: `curl -s -X POST "$API/api/partner/events/$E3/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"t5@example.com","cardNumber":"4000000000000003"}'` (responde 202 com `ticketId`, `code` e `status:"pending"`; sem `buyerEmail` a resposta é 422 `invalid_request`, que vem antes do 404). "Corpo válido" nos itens abaixo significa esse formato; espere T6 confirmed e cancele E3 antes de 30 s da compra de T5 com `POST /org/events/{E3}/cancel`.

## Itens verificáveis

- **F06-T1 (R11)** O cancelamento responde 303 para a gestão, que mostra "Evento cancelado" e não tem formulário de edição, de publicação nem de cancelamento (`grep -c 'action="/org/events/{E3}/edit"'` dá 0). `POST /org/events/{E3}/edit` e `POST /org/events/{E3}/publish` são rejeitados (409) e o evento continua cancelado; cancelar um evento em rascunho é rejeitado (409).
- **F06-T2 (R11)** Em até 10 s do cancelamento, `GET /api/partner/tickets/{T6}` mostra `refunded` e `{T5}` mostra `cancelled`; passados 45 s da compra de T5, T5 continua `cancelled` e o banco registra a resposta tardia com `applied=false` (`SELECT applied FROM gateway_responses WHERE ticket_id='{T5}'`).
- **F06-T3 (X-F06-F02)** E3 não aparece em `GET /` e `GET /events/{E3}` responde 404; a edição pela gestão é rejeitada (T1).
- **F06-T4 (X-F06-F03)** As vagas disponíveis de E3 são 0 (painel) e um participante logado recebe 404 em `POST /events/{E3}/buy` sem criar ingresso (conte `SELECT count(*) FROM tickets WHERE event_id='{E3}'` antes e depois da tentativa: continua 2, só T5 e T6); T5 não foi confirmado pela resposta tardia (T2).
- **F06-T5 (X-F06-F04)** E3 não aparece em `GET /api/partner/events`; `POST /api/partner/events/{E3}/purchases` com corpo válido responde 404 `{"error":"event_not_available"}`; as consultas mostram T6 refunded e T5 cancelled.
- **F06-T6 (X-F06-F05)** No check-in de E3, C6 resulta em "Evento cancelado"; o painel de E3 mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e Estornados 1.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F06-C1 | F06-T1 |
| F06-C2 | F06-T2 |
| X-F06-F02 | F06-T3 |
| X-F06-F03 | F06-T4 |
| X-F06-F04 | F06-T5 |
| X-F06-F05 | F06-T6 |
