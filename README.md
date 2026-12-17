# Catraca

Venda de ingressos para eventos pequenos (shows em bar, workshops, meetups): organizadores criam e publicam eventos, participantes compram pela vitrine, parceiros vendem pela API, e a portaria faz check-in pelo código. Projeto do Desafio 7 do MBA Full Cycle ("Catraca: do brief ao produto em modo agente"), construído em modo agente a partir do brief.

## Como rodar

Pré-requisitos: Docker com Compose v2, Git e Bash (Linux ou macOS). A porta 3300 precisa estar livre. Node.js só é preciso para rodar o agente avaliador ou os scripts auxiliares fora do container.

| Ação | Comando |
|---|---|
| Subir (build, banco, migração e seed, sem nenhum outro passo) | `./scripts/up.sh` |
| Derrubar (encerra tudo que a subida iniciou) | `./scripts/down.sh` (`--purge` apaga também o volume do banco) |
| Gates (sintaxe + testes automatizados num banco de teste separado) | `./scripts/gates.sh` |
| Fluxo do avaliador, passos 1 a 17, por linha de comando | `./scripts/fluxo-avaliador.sh` |

A seed é idempotente: subir de novo depois de derrubar funciona e as contas continuam valendo. O gateway de pagamento é simulado (nenhuma chave real); o atraso segue a lista do brief no modo padrão e só é acelerado nos gates (`GATEWAY_DELAY_SCALE=0.01`).

## Endereços

- Produto (vitrine, contas, área do organizador): **$WEB = http://localhost:3300**
- API de parceiros: **$API = http://localhost:3300** (rotas em `/api/partner/...`)
- Saúde: `GET http://localhost:3300/health`

## Credenciais

| Papel | Login | Senha |
|---|---|---|
| Organizador A | `org.a@catraca.test` | `catraca123` |
| Organizador B | `org.b@catraca.test` | `catraca123` |
| Participante da seed | `participante@catraca.test` | `catraca123` |
| Chave de parceiro ($KEY) | cabeçalho `X-Api-Key: catraca-parceiro-2026` | — |

A chave pode ser trocada com a variável `PARTNER_API_KEY` no ambiente do compose.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| PRD (features, provides/consumes, grafo, waves, critérios cruzados, R01–R13, fora de escopo) | [docs/PRD.md](docs/PRD.md) |
| F01 Fundação | [features/F01-fundacao/](features/F01-fundacao/) — spec.md, plan.md, contract.md, reports/ |
| F02 Eventos e área do organizador | [features/F02-eventos/](features/F02-eventos/) |
| F03 Vitrine, compra, Meus ingressos e gateway | [features/F03-compra/](features/F03-compra/) |
| F04 API de parceiros (wave paralela W4) | [features/F04-api-parceiros/](features/F04-api-parceiros/) |
| F05 Check-in e painel (wave paralela W4) | [features/F05-checkin-painel/](features/F05-checkin-painel/) |
| F06 Cancelamento | [features/F06-cancelamento/](features/F06-cancelamento/) |
| Arquivo de estado | [project-state.json](project-state.json) |
| Porta de entrada dos agentes | [AGENTS.md](AGENTS.md) (o [CLAUDE.md](CLAUDE.md) aponta para ele) |
| Agente avaliador | [tools/evaluator/evaluate.mjs](tools/evaluator/evaluate.mjs) |
| Resultado do fluxo do avaliador contra a main | [docs/fluxo-do-avaliador.md](docs/fluxo-do-avaliador.md) |

PRs da wave paralela W4 (branches separadas, commits intercalados no tempo, merge por PR):

- F04 — https://github.com/crbveigati/catraca/pull/4
- F05 — https://github.com/crbveigati/catraca/pull/5

Demais PRs: F01 #1, F02 #2, F03 #3, F06 #6.

Cada pasta `reports/` guarda todas as avaliações, inclusive as reprovadas, cada uma num único commit e nunca editada (`git log --format="%h %ad" --date=iso -- caminho/do/relatorio.md`). Quando uma reprovação vinha de contrato ambíguo, o contrato foi corrigido num commit próprio (mensagem "após avaliação N") e a feature foi reavaliada em contexto novo.

## Decisões

**Stack.** Node.js 22 + Express 4 + PostgreSQL 17, com HTML renderizado no servidor, tudo em Docker Compose. Motivos: uma linguagem só, poucas dependências (express e pg), páginas que funcionam com curl (o fluxo do avaliador inteiro roda por linha de comando) e um banco com transações e constraints de verdade, que é onde R07 precisa morar. Senhas com scrypt, sessão por cookie httpOnly `sid` guardada no banco.

**R07 sob concorrência.** A vaga é reservada no banco, numa única instrução atômica dentro da transação da compra: `UPDATE events SET occupied = occupied + 1 WHERE id = $1 AND status = 'published' AND occupied < capacity RETURNING price_cents`. Se nenhuma linha volta, a compra responde 409 `sold_out` (ou 404, se o evento não está à venda). O lock de linha do Postgres serializa as compras do mesmo evento, e a constraint `CHECK (occupied >= 0 AND occupied <= capacity)` é a rede de segurança. Vitrine e API usam a mesma função (`src/purchase.js`). Os gates rodam rajadas de 30 compras simultâneas em eventos novos de lotação 5 a cada execução (5 rodadas direto na função em `test/f03-purchase.test.js` e 2 rodadas pela API HTTP em `test/f04-partner.test.js`); `docker compose exec -T app node scripts/burst.js 5` repete rodadas à vontade contra o produto no ar, e o fluxo do avaliador repete a rajada do passo 15 em dois eventos. Reduzir a lotação usa a mesma ideia: `UPDATE ... WHERE occupied <= nova_lotação`.

**Resposta assíncrona do gateway.** A compra grava o ingresso como `pending` e, na mesma transação, agenda a resposta do gateway simulado (`src/gateway.js`) na tabela `gateway_responses` com `due_at` conforme o cartão (0001 aprova e 0002 recusa em 2–4,5 s; 0003 aprova e 0004 recusa em 30–39 s; outros recusam em 2–4,5 s). A resposta HTTP volta na hora, sem esperar o gateway. Um entregador dentro do processo (`src/gateway-worker.js`) consulta as respostas vencidas a cada 200 ms com `FOR UPDATE SKIP LOCKED` e aplica cada uma em transação: só um ingresso ainda `pending` muda (aprovação vira `confirmed`; recusa vira `declined` e devolve a vaga). Resposta que chega depois de um cancelamento fica registrada com `applied=false` e não muda nada. Como as respostas ficam no banco, sobrevivem a um reinício do app.

**Isolamento da avaliação.** Cada avaliação roda o agente `tools/evaluator/evaluate.mjs`: um processo Node novo, com contexto vazio, que recebe só um prompt fixo e o `contract.md` da feature, trabalha num clone limpo do GitHub (nunca na cópia do implementador) por uma ferramenta de shell e entrega o veredito item a item com evidências. Usa um modelo de outro provedor (OpenAI `gpt-5.4`, via API) diferente do agente implementador (Grok Bot), sem acesso à conversa, ao código-fonte em edição ou às intenções do implementador. O registro de comandos no fim de cada relatório é gerado pela ferramenta a partir das execuções reais, não pelo modelo. O cabeçalho de cada relatório declara data, commit, ferramenta, modelo e como o isolamento foi feito.

## Regras de entrega

- Um projeto por repositório: este repositório contém só a Catraca.
- Tudo vale na branch `main`. Os PRs da wave paralela (#4 e #5) continuam visíveis no GitHub; as branches de feature podem ser apagadas depois do merge.
- Relatórios de avaliação nunca são editados depois do commit; uma nova avaliação gera um novo arquivo.
