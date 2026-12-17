# Contrato F03 — Vitrine, compra, Meus ingressos e gateway simulado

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

Onde ler os dados na interface: na página `/events/{id}` as vagas disponíveis ficam em `<span id="available">N</span>` (ex.: `curl -s $WEB/events/$E | grep -o 'id="available">[0-9]*'`); "Ingressos esgotados" fica em `<p class="soldout" id="sold-out">`; na vitrine `/` cada evento é um `<div class="card event" data-event-id="{id}">` e, sem vagas, o card contém `<p class="soldout">Ingressos esgotados</p>` (ex.: `curl -s $WEB/ | grep -o 'data-event-id="'$E'".*' | grep -o '^.*</div>' | head -c 2000`, ou extraia o card antes de truncar a saída); em `/my-tickets` cada ingresso é uma linha `<tr class="ticket">` com `<td class="status">` (rótulo) e `<td class="code">`, **do mais recente para o mais antigo** (a primeira linha é a última compra; para acompanhar um ingresso específico, localize a linha pelo código dele, ou use uma conta nova por cenário).

Preparação comum: como A, crie e publique um evento E (lotação 2, preço 100,00, data no mês seguinte) e guarde o id.

## Itens verificáveis

- **F03-T1 (R06, R08, R09)** Um participante novo (`POST /signup`) faz `POST /events/{E}/buy` com `cardNumber=4000000000000001`: a resposta é 303 para `/my-tickets` em menos de 1 s (medido com `-w '%{time_total}'`); `GET /my-tickets` logo em seguida mostra o nome do evento, "pendente" e um código de 8 caracteres; em até 5 s (recarregando) mostra "confirmado" com o mesmo código.
- **F03-T2 (R05, R06, R08)** Com o cartão `4000000000000002`, logo após a compra a página `/events/{E}` mostra uma vaga disponível a menos e o ingresso aparece "pendente"; em até 6 s o ingresso aparece "recusado" e a vaga volta. Com `4000000000000004`, aos 20 s o ingresso ainda está "pendente" e a vaga ocupada; aos 45 s está "recusado" e a vaga livre.
- **F03-T3 (R07)** Com todas as vagas de um evento ocupadas, `GET /events/{id}` mostra "Ingressos esgotados" e não tem o formulário de compra, `GET /` mostra "Ingressos esgotados" no card do evento, e `POST /events/{id}/buy` responde 409 com "Ingressos esgotados" sem criar ingresso.
- **F03-T4 (R07)** `./scripts/gates.sh` passa e a saída inclui o teste "R07: rajadas de 30 compras simultâneas" aprovado (5 rodadas, cada uma em evento novo de lotação 5, exatamente 5 aceitas e 25 sold_out). Com o produto no ar, `docker compose exec -T app node scripts/burst.js 3` imprime, para cada uma das 3 rodadas, `aceitas=5 sold_out=25` e `occupied=5`.
- **F03-T5 (gateway)** `docker compose exec -T app node scripts/gateway-sample.js` mostra, para cada final (0001, 0002, 0003, 0004, 9999), o resultado e o atraso mínimo/máximo em 2000 sorteios, dentro das faixas do brief (2–5 s ou 30–40 s); `POST /events/{E}/buy` com `cardNumber=123` responde 422 com "O número do cartão precisa ter 16 dígitos." e a contagem de ingressos no banco não muda.
- **F03-T6 (R09)** No banco, `tickets.code` tem restrição UNIQUE (`\d tickets` mostra `tickets_code_key`) e `SELECT count(*) - count(DISTINCT code) FROM tickets` dá 0.
- **F03-T7 (X-F03-F01)** O participante criado por `/signup` (F01) vê o ingresso em `/my-tickets` (T1); deslogado, `GET /events/{E}` mostra "Entre para comprar" e `POST /events/{E}/buy` responde 303 para `/login`.
- **F03-T8 (X-F03-F02)** Num evento que está em rascunho no momento da requisição (use um evento separado, que nunca foi publicado), `GET /events/{id}` responde 404 e `POST /events/{id}/buy` feito por um participante logado responde 404 (sem login, qualquer compra redireciona antes para `/login`, como em F03-T7; um evento publicado e esgotado responde 409, como em F03-T3). Num evento publicado a R$ 100,00, compre um ingresso, mude o preço para 150,00 pela gestão (F02) e compre outro: no banco, ordenando os ingressos do evento por `created_at` (os ids são aleatórios e não indicam ordem), o primeiro tem `price_cents` 10000 e o segundo 15000. Com 2 vagas ocupadas por compras, reduzir a lotação para 1 pela gestão responde 422.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F03-C1 | F03-T1 |
| F03-C2 | F03-T2 |
| F03-C3 | F03-T3 |
| F03-C4 | F03-T4 |
| F03-C5 | F03-T5 |
| F03-C6 | F03-T6 |
| X-F03-F01 | F03-T7 |
| X-F03-F02 | F03-T8 |
