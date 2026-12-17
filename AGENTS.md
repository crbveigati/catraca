# AGENTS.md — porta de entrada dos agentes da Catraca

Leia este arquivo antes de qualquer tarefa. Ele vale para qualquer ferramenta (o `CLAUDE.md` só aponta para cá).

## Comandos

| O quê | Comando | Observação |
|---|---|---|
| Subir tudo (build, migração e seed) | `./scripts/up.sh` | produto e API em http://localhost:3300; retorna só com o app saudável |
| Derrubar tudo | `./scripts/down.sh` | `--purge` também apaga o volume do banco |
| Gates (sintaxe + testes automatizados) | `./scripts/gates.sh` | roda em container, num banco `catraca_test` separado, com o gateway acelerado |
| Rajadas de concorrência (manual) | `docker compose exec -T app node scripts/burst.js 5` | com o produto no ar |
| Fluxo do avaliador, passos 1 a 17 | `./scripts/fluxo-avaliador.sh` | sobe, executa e confere tudo por linha de comando; leva ~3 min por causa dos cartões lentos |
| Avaliar uma feature | `node tools/evaluator/evaluate.mjs --feature F0X --repo <clone-limpo> --out features/<pasta>/reports/<data>-avaliacao-N.md` | precisa de `OPENAI_API_KEY`; nunca rode no worktree de implementação |

Atalhos equivalentes: `npm run up`, `npm run down`, `npm run gates`.

Contas da seed (senha `catraca123`): `org.a@catraca.test` (organizador A), `org.b@catraca.test` (organizador B), `participante@catraca.test`. Chave de parceiro: `catraca-parceiro-2026`.

## Regras do projeto

1. **O brief manda.** Regras R01–R13 em `docs/PRD.md`; cada mudança aponta a regra e o critério que atende.
2. **R07 só no banco.** Nenhuma compra decide lotação lendo contagem na aplicação. A vaga é reservada pelo UPDATE condicional em `events.occupied` dentro da transação da compra; o CHECK `occupied_within_capacity` não pode ser removido.
3. **Toda mudança de status de ingresso mexe em `occupied` na mesma transação** (compra +1, recusa −1, cancelamento zera).
4. **Resposta do gateway só altera ingresso `pending`.** Nunca escreva `UPDATE tickets SET status=...` sem `AND status='pending'` no entregador.
5. **Ordem de locks:** evento antes de ingresso (o entregador trava a resposta do gateway, depois o evento, depois o ingresso).
6. **Posse:** toda consulta da área do organizador filtra por `organizer_id`; evento alheio é 404 sem dados.
7. **API de parceiros tem contrato fixo** (campos, status, códigos de erro e ordem 401 → 422 → 404 → 409). Não mude formato.
8. **Modo padrão = gateway simulado com os atrasos do brief.** `GATEWAY_DELAY_SCALE` existe só para testes; o compose não o define.
9. **Quem implementa não avalia.** A avaliação é feita por `tools/evaluator/evaluate.mjs` num clone limpo; o relatório é commitado como saiu e **nunca é editado**. Reprovou: corrija e gere um relatório novo.
10. **Estado:** ao terminar uma feature (relatório aprovado), atualize `project-state.json` (status e caminho do relatório mais recente).
11. **Waves:** siga a ordem do PRD; W4 (F04 ∥ F05) é paralela, cada feature na sua branch/worktree, integrada por PR.
12. `./scripts/gates.sh` precisa passar antes de abrir PR.

## Mapa dos artefatos

| Artefato | Caminho |
|---|---|
| PRD (features, provides/consumes, grafo, waves, critérios, fora de escopo) | `docs/PRD.md` |
| Feature F01 — fundação | `features/F01-fundacao/` (`spec.md`, `plan.md`, `contract.md`, `reports/`) |
| Feature F02 — eventos | `features/F02-eventos/` |
| Feature F03 — compra e gateway | `features/F03-compra/` |
| Feature F04 — API de parceiros | `features/F04-api-parceiros/` |
| Feature F05 — check-in e painel | `features/F05-checkin-painel/` |
| Feature F06 — cancelamento | `features/F06-cancelamento/` |
| Estado do projeto | `project-state.json` |
| Avaliador independente | `tools/evaluator/evaluate.mjs` |
| Harness | `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh`, `compose.yaml`, `Dockerfile` |
| Código | `src/` (rotas em `src/routes/`), testes em `test/` |
| Resultado do fluxo do avaliador na main | `docs/fluxo-do-avaliador.md` |
