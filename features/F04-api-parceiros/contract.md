# Contrato F04 — API de parceiros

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

## Itens verificáveis

- **F04-T1** Nas três rotas (`GET $API/api/partner/events`, `POST $API/api/partner/events/x/purchases`, `GET $API/api/partner/tickets/x`), sem o cabeçalho e com `X-Api-Key: errada`, a resposta é 401 com corpo exatamente `{"error":"unauthorized"}` (6 chamadas).
- **F04-T2 (R02, R05)** Como A, crie um evento (lotação 2, 100,00) sem publicar: ele não está em `GET /api/partner/events`. Publique: ele aparece com `id` string, `name`, `startsAt` ISO com offset, `priceCents: 10000` e `availableSeats: 2`, e cada objeto tem exatamente essas 5 chaves.
- **F04-T3 (R06)** `POST /api/partner/events/{id}/purchases` com `{"buyerEmail":"p1@example.com","cardNumber":"4000000000000001"}` responde 202 com `ticketId`, `code` e `status:"pending"`. Ordem de erros: corpo inválido (`cardNumber:"123"`, e-mail mal formado, campo faltando, JSON quebrado) num evento inexistente → 422 `invalid_request`; corpo válido em evento inexistente e em rascunho → 404 `event_not_available`; corpo válido em evento sem vaga → 409 `sold_out`.
- **F04-T4 (R07)** Duas rodadas, cada uma num evento novo publicado com lotação 5: `seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/api/partner/events/$E/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c` mostra exatamente `5 202` e `25 409`; a listagem mostra `availableSeats: 0` para os dois.
- **F04-T5** `GET /api/partner/tickets/{ticketId}` do T3 responde 200 com exatamente `ticketId, code, eventId, status, checkedIn` e, em até 5 s, `status:"confirmed"`, `checkedIn:false`; `GET /api/partner/tickets/tkt_inexistente` responde 404 `{"error":"ticket_not_found"}`.
- **F04-T6 (X-F04-F02)** O mesmo evento do T2, enquanto em rascunho, recusa compra pela API com 404 `event_not_available`; depois do `POST /org/events/{id}/publish` da gestão (F02) aceita (202).
- **F04-T7 (X-F04-F03)** Num evento publicado de lotação 3, uma compra pela API com `4000000000000002` faz `availableSeats` cair de 3 para 2 na hora; em até 6 s a consulta mostra `declined` e `availableSeats` volta a 3. Um ingresso comprado na vitrine (F03) por um participante é consultável pela API (o `ticketId` vem de `SELECT id FROM tickets WHERE code='...'`) com o mesmo código e status.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F04-C1 | F04-T1 |
| F04-C2 | F04-T2 |
| F04-C3 | F04-T3 |
| F04-C4 | F04-T4 |
| F04-C5 | F04-T5 |
| X-F04-F02 | F04-T6 |
| X-F04-F03 | F04-T7 |
