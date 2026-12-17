# Contrato F02 — Eventos e área do organizador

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

- **F02-T1 (R01)** Logado como A, `POST /org/events` com `startsAt` de ontem responde 422 com "A data de início precisa estar no futuro."; com `capacity=0` responde 422 com a mensagem de lotação; com `price=0` responde 422 com "O preço precisa ser maior que zero."; com dados válidos (data no mês seguinte, lotação 2, preço 100,00) responde 303 com `Location: /org/events/evt_...`. Editar esse evento com data de ontem (`POST /org/events/{id}/edit`) responde 422 com a mesma mensagem de data.
- **F02-T2 (R02)** A página de gestão do evento recém-criado mostra "Rascunho" e `GET /` deslogado não contém o nome do evento; `POST /org/events/{id}/publish` responde 303, a gestão mostra "Publicado" e `GET /` passa a conter o nome.
- **F02-T3 (R03)** Com `occupied=2` gravado no evento (por compras de F03 ou, nesta feature, por `UPDATE events SET occupied=2` via psql) e lotação 2, editar para lotação 1 responde 422 com "A lotação não pode ficar menor que as vagas ocupadas (2)." e a lotação continua 2; editar para lotação 3 responde 303 e a lotação passa a 3. Um `UPDATE events SET capacity=1` direto no banco com `occupied=2` falha pela restrição `occupied_within_capacity`.
- **F02-T4 (R04)** `GET /org/events/{id}` como A responde 200 e mostra o formulário de edição (`action="/org/events/{id}/edit"`) e, em rascunho, o botão de publicar (`action="/org/events/{id}/publish"`); a lista `GET /org` tem o link para esse endereço.
- **F02-T5 (R13)** Logado como B: `GET /org` não contém o nome do evento de A; `GET /org/events/{idA}` responde 404 e o corpo não contém o nome, o local nem números do evento; `POST /org/events/{idA}/edit` e `/publish` respondem 404 e o evento não muda. Com o participante da seed, `GET /org` e `GET /org/events/{idA}` respondem 403 sem dados; deslogado, respondem 303 para `/login`.
- **F02-T6 (X-F02-F01)** Um participante criado por `POST /signup` (F01) recebe 403 em `/org` e em `/org/events/{idA}`; a sessão de A obtida pelo `POST /login` de F01 recebe 200 nas mesmas rotas.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F02-C1 | F02-T1 |
| F02-C2 | F02-T2 |
| F02-C3 | F02-T3 |
| F02-C4 | F02-T4 |
| F02-C5 | F02-T5 |
| X-F02-F01 | F02-T6 |
