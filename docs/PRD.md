# PRD — Catraca (MVP)

Fonte: brief da fundadora (regras R01 a R13, status do ingresso, gateway simulado e API de parceiros de contrato fixo), reproduzido no enunciado do desafio. Este PRD divide o produto em features, declara o que cada uma provê e consome, organiza as waves de implementação e fixa os critérios de aceite, inclusive os que atravessam features.

## 1. Visão

A Catraca vende ingressos para eventos pequenos. Visitantes veem a vitrine; participantes criam conta, compram e veem os próprios ingressos; organizadores (contas da seed) criam e operam os próprios eventos; parceiros vendem pela API com chave. O pagamento passa por um gateway externo, simulado no modo padrão, que responde de forma assíncrona.

O problema que este PRD ataca é o da primeira tentativa: features que funcionavam sozinhas e quebravam juntas (evento cancelado deixando entrar, estorno somado como receita, 112 ingressos vendidos para 100 lugares). Por isso cada dependência do grafo tem um critério cross-feature, e a regra de lotação (R07) é garantida no banco, não na aplicação.

## 2. Glossário de status (valor na API → rótulo na interface)

| Valor | Rótulo | Quando |
|---|---|---|
| pending | pendente | compra criada, aguardando o gateway |
| confirmed | confirmado | gateway aprovou |
| declined | recusado | gateway recusou |
| cancelled | cancelado | estava pendente quando o evento foi cancelado |
| refunded | estornado | estava confirmado quando o evento foi cancelado |

Check-in não é status: é o campo `checkedIn`.

## 3. Features

| ID | Feature | Wave |
|---|---|---|
| F01 | Fundação: harness, contas, sessão e seed | W1 |
| F02 | Eventos e área do organizador | W2 |
| F03 | Vitrine, compra, Meus ingressos e gateway simulado | W3 |
| F04 | API de parceiros | W4 (paralela) |
| F05 | Check-in e painel do evento | W4 (paralela) |
| F06 | Cancelamento de evento | W5 |

### F01 — Fundação: harness, contas, sessão e seed

**Provê**
- P-F01-1: banco PostgreSQL com migração automática na subida (`src/schema.sql`).
- P-F01-2: identidade de quem chama: `req.user` (id, nome, e-mail, papel) por cookie de sessão e o middleware `requireRole(papel)` (visitante → /login; papel errado → 403).
- P-F01-3: seed idempotente com organizador A, organizador B e um participante.
- P-F01-4: layout HTML comum (navegação por papel) e helpers de formatação (moeda, data).
- P-F01-5: harness: `./scripts/up.sh`, `./scripts/down.sh`, `./scripts/gates.sh`, AGENTS.md.

**Consome**: nada.

**Critérios de aceite**
- F01-C1: em um clone limpo, `./scripts/up.sh` deixa o produto acessível em http://localhost:3300 com a seed carregada (login de A, B e participante funciona), sem outro passo.
- F01-C2: `./scripts/down.sh` encerra tudo que a subida iniciou (porta 3300 não responde, nenhum container do projeto rodando); subir de novo funciona, inclusive a seed.
- F01-C3: `./scripts/gates.sh` roda verificação de sintaxe e testes automatizados e termina com código 0.
- F01-C4: o participante cria a própria conta (nome, e-mail e senha), entra e sai; e-mail repetido é rejeitado.
- F01-C5: não há cadastro de organizador pelo produto: toda conta criada pela interface é de participante; organizadores vêm da seed (base de R13).
- F01-C6: o modo padrão não exige nenhuma chave de pagamento (o gateway é simulado; nenhuma variável de gateway real existe).

### F02 — Eventos e área do organizador

**Provê**
- P-F02-1: tabela `events` (nome, início, local, lotação, preço em centavos, status `draft|published|cancelled`, contador `occupied` de vagas ocupadas com CHECK `0 <= occupied <= capacity`).
- P-F02-2: página de gestão em `/org/events/{id}` (endereço próprio por evento), onde as features seguintes acrescentam check-in, painel e cancelamento.
- P-F02-3: guarda de posse `loadOwnEvent(organizador, id)`: só devolve o evento do próprio organizador.
- P-F02-4: consulta `listOnSale()` (publicados e não cancelados, com vagas disponíveis), usada pela vitrine e pela API.
- P-F02-5: vitrine pública em `/` com os eventos à venda.

**Consome**: P-F01-2 (sessão e papéis), P-F01-4 (layout).

**Critérios de aceite**
- F02-C1 (R01): o organizador cria evento com nome, data e hora de início, local, lotação (inteiro ≥ 1) e preço (> 0); data de início no passado é rejeitada ao criar e ao editar; lotação < 1 e preço ≤ 0 são rejeitados.
- F02-C2 (R02): todo evento nasce rascunho e fica fora da vitrine; depois de publicado aparece na vitrine.
- F02-C3 (R03, R05): aumentar a lotação é aceito; reduzir para menos que as vagas ocupadas é rejeitado, de forma atômica no banco.
- F02-C4 (R04): cada evento tem página de gestão com URL própria (`/org/events/{id}`), onde o organizador edita e publica.
- F02-C5 (R13): na área de organizador cada organizador só vê e opera os próprios eventos, inclusive pelo endereço direto da página de gestão de outro (resposta sem nenhum dado do evento); participante recebe 403 e visitante é levado ao login.
- X-F02-F01 (cross F01→F02, R13): a sessão de organizador criada pelo login de F01 dá acesso à área; a sessão de um participante criado pela interface de F01 recebe 403 em `/org` e em `/org/events/{id}`.

### F03 — Vitrine, compra, Meus ingressos e gateway simulado

**Provê**
- P-F03-1: serviço `purchaseTicket()` usado pela vitrine e pela API: valida o cartão (16 dígitos), reserva a vaga e cria o ingresso pendente numa única transação, e devolve erro tipado `invalid_request | event_not_available | sold_out`.
- P-F03-2: tabela `tickets` (código único de 8 caracteres, status, preço pago, canal, checkedIn).
- P-F03-3: gateway simulado (`src/gateway.js`) e o entregador assíncrono de respostas (`src/gateway-worker.js`), que só altera ingressos ainda pendentes.
- P-F03-4: página do evento `/events/{id}` com compra e "Meus ingressos" em `/my-tickets`.

**Consome**: P-F01-2 (sessão de participante), P-F02-1 (evento, contador e preço vigente), P-F02-4 (eventos à venda).

**Critérios de aceite**
- F03-C1 (R06, R08, R09): a compra pela vitrine nasce pendente, é respondida sem esperar o gateway, fica confirmada em até 5 segundos com o cartão final 0001 e aparece em "Meus ingressos" com evento, status e código.
- F03-C2 (R05, R06, R08): compra pendente ocupa vaga até a resposta do gateway; a recusa (finais 0002, 0004 e outros) deixa o ingresso recusado e libera a vaga.
- F03-C3 (R07): sem vaga, a vitrine exibe "Ingressos esgotados" (no lugar da compra e como resposta a uma tentativa).
- F03-C4 (R07): as vagas ocupadas nunca passam da lotação sob compras simultâneas: teste automatizado com várias rajadas de 30 compras simultâneas em eventos novos de lotação 5 resulta, em todas, em exatamente 5 compras aceitas.
- F03-C5 (gateway): no modo padrão os finais seguem a tabela do brief (0001 aprova em 2–5 s; 0002 recusa em 2–5 s; 0003 aprova em 30–40 s; 0004 recusa em 30–40 s; outro final recusa em 2–5 s); o atraso só muda com `GATEWAY_DELAY_SCALE` (usado nos testes); cartão sem 16 dígitos é rejeitado antes de criar ingresso.
- F03-C6 (R09): cada ingresso tem código único (restrição UNIQUE no banco).
- X-F03-F01 (cross F01→F03, R06, R09): um participante criado pela interface (F01) compra na vitrine e vê o ingresso em "Meus ingressos"; visitante deslogado que tenta comprar é levado ao login.
- X-F03-F02 (cross F02→F03, R02, R03): só evento publicado aceita compra (rascunho responde 404 na página do evento); o preço alterado na gestão (F02) vale só para compras feitas depois (o ingresso guarda o preço pago); reduzir a lotação para menos que as vagas ocupadas por compras de F03 é rejeitado em F02.

### F04 — API de parceiros (contrato fixo)

**Provê**: P-F04-1: `GET /api/partner/events`, `POST /api/partner/events/{eventId}/purchases`, `GET /api/partner/tickets/{ticketId}`, com X-Api-Key.

**Consome**: P-F02-4 (eventos à venda e vagas), P-F03-1 (serviço de compra), P-F03-2 (ingressos).

**Critérios de aceite**
- F04-C1: sem X-Api-Key ou com chave inválida, as três rotas respondem 401 `{"error":"unauthorized"}`.
- F04-C2 (R02, R05): a listagem traz só eventos publicados e não cancelados, com `id, name, startsAt, priceCents, availableSeats`, e availableSeats igual às vagas disponíveis.
- F04-C3 (R06): a compra responde 202 `{ticketId, code, status:"pending"}`; os erros seguem a ordem 422 invalid_request → 404 event_not_available → 409 sold_out.
- F04-C4 (R07): duas rodadas, cada uma num evento novo de lotação 5, de 30 compras simultâneas resultam em exatamente 5 respostas 202 e 25 respostas 409.
- F04-C5: a consulta de ingresso devolve `ticketId, code, eventId, status, checkedIn` de qualquer canal; ingresso inexistente responde 404 ticket_not_found.
- X-F04-F02 (cross F02→F04, R02): evento em rascunho não aparece na listagem nem aceita compra (404); depois de publicado na gestão (F02), aparece com priceCents e availableSeats corretos.
- X-F04-F03 (cross F03→F04, R05, R08): compra pela API ocupa vaga (availableSeats cai na hora), é confirmada ou recusada pelo mesmo gateway de F03 (recusa devolve a vaga) e um ingresso comprado na vitrine é consultável pela API.

### F05 — Check-in e painel do evento

**Provê**: P-F05-1: check-in na página de gestão com as mensagens de R10; P-F05-2: painel do evento (R12).

**Consome**: P-F02-2 e P-F02-3 (página de gestão e posse), P-F03-2 (ingressos e preço pago).

**Critérios de aceite**
- F05-C1 (R10): o check-in exibe exatamente, pela primeira situação verdadeira: "Ingresso inválido para este evento", "Evento cancelado", "Ingresso não confirmado", "Ingresso já utilizado", "Entrada liberada".
- F05-C2 (R12): o painel mostra Confirmados (inclui os que fizeram check-in), Pendentes, Check-ins, Vagas disponíveis (R05), Receita (soma dos confirmados pelo preço de cada compra) e Estornados.
- F05-C3 (R03, R12): depois de mudar o preço, a receita soma cada ingresso pelo preço vigente na sua compra.
- X-F05-F02 (cross F02→F05, R04, R13): check-in e painel ficam na página de gestão do dono; código de ingresso de evento de outro organizador resulta em "Ingresso inválido para este evento".
- X-F05-F03 (cross F03→F05, R05, R12): compras feitas por `purchaseTicket()` (vitrine) aparecem no painel com o status atual do gateway e são aceitas no check-in só quando confirmadas.

### F06 — Cancelamento de evento

**Provê**: P-F06-1: ação "Cancelar evento" na página de gestão (irreversível).

**Consome**: P-F02-1/P-F02-2 (evento e gestão), P-F03-2/P-F03-3 (ingressos e entregador do gateway), P-F04-1 (listagem e compra da API), P-F05-1/P-F05-2 (check-in e painel).

**Critérios de aceite**
- F06-C1 (R11): o organizador cancela um evento publicado; o cancelamento é irreversível: o evento não pode ser editado nem republicado (a página de gestão não oferece edição e o servidor rejeita).
- F06-C2 (R11): em até 10 segundos (na mesma transação do cancelamento), confirmados viram estornados e pendentes viram cancelados; resposta do gateway que chega depois não muda nenhum deles.
- X-F06-F02 (cross F02→F06, R02, R11): o evento cancelado sai da vitrine e da página pública, e a edição pela gestão é rejeitada.
- X-F06-F03 (cross F03→F06, R05, R11): em evento cancelado as vagas disponíveis são zero e a compra pela vitrine é recusada; a resposta tardia do gateway (final 0003) não confirma o ingresso cancelado.
- X-F06-F04 (cross F04→F06, R11): o evento cancelado sai da listagem da API, a compra pela API responde 404 event_not_available e a consulta mostra refunded/cancelled.
- X-F06-F05 (cross F05→F06, R10, R12): no check-in de evento cancelado a mensagem é "Evento cancelado"; o painel mostra Confirmados 0, Pendentes 0, Receita R$ 0,00 e Estornados com a contagem de estornos.

## 4. Grafo de dependências

```mermaid
graph LR
  F01[F01 Fundação] --> F02[F02 Eventos]
  F01 --> F03[F03 Compra e gateway]
  F02 --> F03
  F02 --> F04[F04 API de parceiros]
  F03 --> F04
  F02 --> F05[F05 Check-in e painel]
  F03 --> F05
  F02 --> F06[F06 Cancelamento]
  F03 --> F06
  F04 --> F06
  F05 --> F06
```

A seta vai de quem provê para quem consome. Critério cross-feature de cada aresta:

| Aresta (provê → consome) | Critério |
|---|---|
| F01 → F02 | X-F02-F01 |
| F01 → F03 | X-F03-F01 |
| F02 → F03 | X-F03-F02 |
| F02 → F04 | X-F04-F02 |
| F03 → F04 | X-F04-F03 |
| F02 → F05 | X-F05-F02 |
| F03 → F05 | X-F05-F03 |
| F02 → F06 | X-F06-F02 |
| F03 → F06 | X-F06-F03 |
| F04 → F06 | X-F06-F04 |
| F05 → F06 | X-F06-F05 |

## 5. Waves

| Wave | Features | Modo | Por quê |
|---|---|---|---|
| W1 | F01 | sequencial | tudo depende do harness, do banco e da sessão |
| W2 | F02 | sequencial | compra, API, check-in e cancelamento consomem o evento |
| W3 | F03 | sequencial | API, check-in e cancelamento consomem ingresso e gateway |
| W4 | F04, F05 | **paralela** (duas branches, dois worktrees, dois PRs) | ambas consomem só F02 e F03 e não dependem uma da outra |
| W5 | F06 | sequencial | o cancelamento atravessa F02 a F05 |

Regra de handoff: uma wave só começa quando o relatório de avaliação mais recente de cada feature da wave anterior aprova todos os itens do contrato e o arquivo de estado foi atualizado.

## 6. Rastreabilidade das regras

| Regra | Critérios |
|---|---|
| R01 | F02-C1 |
| R02 | F02-C2, X-F03-F02, F04-C2, X-F04-F02, X-F06-F02 |
| R03 | F02-C3, X-F03-F02, F05-C3 |
| R04 | F02-C4, X-F05-F02 |
| R05 | F02-C3, F03-C2, F04-C2, X-F04-F03, X-F05-F03, X-F06-F03 |
| R06 | F03-C1, F03-C2, X-F03-F01, F04-C3 |
| R07 | F03-C3, F03-C4, F04-C4 |
| R08 | F03-C1, F03-C2, X-F04-F03 |
| R09 | F03-C1, F03-C6, X-F03-F01 |
| R10 | F05-C1, X-F06-F05 |
| R11 | F06-C1, F06-C2, X-F06-F02, X-F06-F03, X-F06-F04 |
| R12 | F05-C2, F05-C3, X-F05-F03, X-F06-F05 |
| R13 | F01-C5, F02-C5, X-F02-F01, X-F05-F02 |

## 7. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual (a interface é HTML simples renderizado no servidor).
- Cadastro de organizador pelo produto.
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real (recarregar a página basta).
- Recuperação de senha, edição de perfil, paginação e busca na vitrine.
- Fuso horário configurável: datas são exibidas e interpretadas em America/Sao_Paulo (UTC-03:00).
