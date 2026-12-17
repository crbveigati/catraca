# Contrato F01 — Fundação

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

- **F01-T1** Em um clone limpo, `./scripts/up.sh` termina com código 0; em seguida `curl -s -o /dev/null -w '%{http_code}' $WEB/` responde 200 e `curl -s $WEB/health` responde `{"ok":true}`.
- **F01-T2** Logo após a subida, o login das três contas da seed responde 303 com cookie `sid`; com o cookie de A, `GET /org` responde 200; com o cookie do participante, `GET /` mostra o nome "Participante Seed".
- **F01-T3** `./scripts/down.sh` termina com código 0; depois `curl -s -m 3 $WEB/health` falha (conexão recusada) e `docker ps -q --filter label=com.docker.compose.project=catraca` não lista nada. `./scripts/up.sh` de novo termina com código 0 e o login de A continua respondendo 303.
- **F01-T4** `./scripts/gates.sh` termina com código 0 e a saída mostra o resumo do `node --test` com `# tests` maior que 0 e `# fail 0`.
- **F01-T5** `POST /signup` com name, email novo e password responde 303 e grava `sid`; `GET /` com o cookie mostra o nome; `POST /logout` responde 303 e, depois, o mesmo cookie não identifica mais ninguém (`GET /` mostra "Entrar"); `POST /login` com as credenciais novas responde 303; repetir o `POST /signup` com o mesmo e-mail responde 422 com "Já existe uma conta com este e-mail.".
- **F01-T6** O formulário `GET /signup` não tem campo de papel (`grep -c 'name="role"'` dá 0); um `POST /signup` com `role=organizer` extra cria mesmo assim um participante: com o cookie dele, `GET /org` responde 403. A tabela `users` só tem os dois organizadores da seed com `role='organizer'`.
- **F01-T7** O produto sobe sem arquivo `.env`, sem nenhuma variável exportada e sem chave de pagamento: com o produto derrubado, `test ! -e .env && env -i PATH="$PATH" HOME="$HOME" ./scripts/up.sh` termina com código 0 (o `env -i` zera o ambiente) e `curl -s $WEB/health` responde `{"ok":true}`; `docker compose exec -T app env | grep -iE 'stripe|pagar|mercadopago|gateway.*key|payment'` não encontra nada; `grep -riE 'stripe|pagar\.me|mercadopago|GATEWAY_(API_)?KEY' compose.yaml src` não encontra nada.

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F01-C1 | F01-T1, F01-T2 |
| F01-C2 | F01-T3 |
| F01-C3 | F01-T4 |
| F01-C4 | F01-T5 |
| F01-C5 | F01-T6 |
| F01-C6 | F01-T7 |
