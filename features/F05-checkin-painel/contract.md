# Contrato F05 — Check-in e painel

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

Onde ler os dados na interface: na página de gestão `/org/events/{id}` (como o dono), o resultado do check-in fica em `<p class="msg" id="checkin-result"><strong>MENSAGEM</strong></p>`; o painel é `<table id="painel">` com linhas `<tr><th>Confirmados</th><td>N</td></tr>` (na ordem Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita, Estornados; Receita no formato `R$ 350,00`); a tabela `#event-tickets` lista os ingressos do evento em ordem de compra, com código e status. Em `/my-tickets` do participante, a primeira linha é a compra mais recente.

Preparação comum: como A, um evento publicado E (lotação 3, 100,00); um participante novo compra na vitrine com `4000000000000001` (código C1, espere confirmar) e outro com `4000000000000003` (código C2, fica pendente por 30–39 s). Como B, um evento publicado EB com um ingresso confirmado (código CB).

## Itens verificáveis

- **F05-T1 (R10)** Em `POST /org/events/{E}/checkin` (campo `code`) como A, o elemento `#checkin-result` mostra: C1 → "Entrada liberada"; C1 de novo → "Ingresso já utilizado"; C2 (pendente) → "Ingresso não confirmado"; `ZZZZZZZZ` → "Ingresso inválido para este evento"; CB (de outro evento) → "Ingresso inválido para este evento". Com o evento marcado como cancelado no banco (`UPDATE events SET status='cancelled'`, já que a ação de cancelar é de F06), C1 → "Evento cancelado" e `ZZZZZZZZ` continua "Ingresso inválido para este evento".
- **F05-T2 (R12)** Antes do cancelamento do T1, o painel (`#painel`) de E mostra Confirmados 1, Pendentes 1, Check-ins 1, Vagas disponíveis 1, Receita R$ 100,00, Estornados 0, e os números batem com `SELECT status, checked_in, price_cents FROM tickets WHERE event_id=...`.
- **F05-T3 (R03, R12)** Num evento publicado a R$ 100,00 (lotação 3): compra confirmada, preço alterado para 150,00 na gestão, nova compra confirmada: o painel mostra Confirmados 2 e Receita R$ 250,00.
- **F05-T4 (X-F05-F02)** Como B, `GET /org/events/{E}` e `POST /org/events/{E}/checkin` respondem 404 sem dados do evento e sem marcar check-in; o check-in e o painel só aparecem na página de gestão do dono.
- **F05-T5 (X-F05-F03)** Uma compra na vitrine com `4000000000000001` aparece no painel em Pendentes logo após a compra (consulte o painel imediatamente: a confirmação leva de 2 a 4,5 s) e, em até 5 s, em Confirmados (Pendentes volta). Uma compra na vitrine com `4000000000000003` (fica pendente por 30–39 s): o check-in desse código dá "Ingresso não confirmado" enquanto pendente e, depois de confirmada (até 45 s), "Entrada liberada". Uma compra com `4000000000000002` também nasce pendente (aparecer em Pendentes logo após a compra é o esperado, R06) e, em até 6 s da compra, sai de Pendentes sem entrar em Confirmados nem na Receita (consulte o painel por volta de 6 s após a compra; com 2–4,5 s de atraso, a recusa já chegou).

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F05-C1 | F05-T1 |
| F05-C2 | F05-T2 |
| F05-C3 | F05-T3 |
| X-F05-F02 | F05-T4 |
| X-F05-F03 | F05-T5 |
