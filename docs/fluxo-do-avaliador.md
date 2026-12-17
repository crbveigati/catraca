# Fluxo do avaliador contra a main

Execução dos passos 1 a 17 do "Fluxo do avaliador" do desafio, depois do último merge (PR #6, F06), a partir de um **clone limpo** do GitHub numa pasta vazia, com o script [scripts/fluxo-avaliador.sh](../scripts/fluxo-avaliador.sh). O script sobe o produto com `./scripts/up.sh`, executa cada passo por HTTP (curl) contra $WEB = $API = http://localhost:3300 com a chave $KEY = catraca-parceiro-2026 e as contas da seed, imprime PASS/FAIL por verificação e no passo 17 roda os gates, derruba, confere `docker ps` e sobe de novo. Horários em America/Sao_Paulo (UTC-3).

O passo 18 (conferência de artefatos pelo mapa do README) foi conferido à parte: cada um dos 16 relatórios em `features/*/reports/` aparece em um único commit (`git log --format=%h -- <relatório>` devolve 1 linha para todos), e `project-state.json` lista F01–F06 como `done`, com PR e um `latestReport` que existe.

## Execução 2 (vale esta): 61/61, código de saída 0

Clone limpo no commit `79731cb`, de 16/12/2026 23:17:17 a 23:19:30 (-03:00). Saída integral:

```text
inicio 2026-12-16 23:17:17 -0300
79731cb fluxo-avaliador: comparações literais sem eval e data de ontem (falhas do script na 1ª execução)
== 1. subida
[23:17:21] PASS 1 up.sh termina com 0
[23:17:21] PASS 1 produto acessível em http://localhost:3300
[23:17:21] PASS 1 seed: login de A, B e participante
== 2. E1 em rascunho
[23:17:21] PASS 2 E1 criado (evt_8j8ank67pv)
[23:17:21] PASS 2 vitrine deslogada não mostra E1
[23:17:21] PASS 2 listagem da API não mostra E1
== 3. data de ontem
[23:17:21] PASS 3 criação com data de ontem rejeitada (HTTP 422)
== 4. publicar E1
[23:17:21] PASS 4 E1 na vitrine
[23:17:22] PASS 4 E1 na API com availableSeats 2 e priceCents 10000 (2/10000)
== 5. participante novo compra na vitrine (0001)
[23:17:22] PASS 5 conta criada pela interface (HTTP 303)
[23:17:22] PASS 5 compra na vitrine (HTTP 303)
[23:17:22] PASS 5 Meus ingressos mostra pendente
[23:17:24] PASS 5 confirmado em até 5 s (C1=QR3PXED4)
== 6. compra pela API com 0004
[23:17:25] PASS 6 202 pending ({"ticketId":"tkt_zbjfjw9zjx","code":"7C43MM9Q","status":"pending"})
[23:17:25] PASS 6 E1 com availableSeats 0
== 7. antes de 30 s
[23:17:25] PASS 7 compra 409 sold_out ({"error":"sold_out"} 409)
[23:17:25] PASS 7 vitrine exibe Ingressos esgotados ao participante
[23:17:25] PASS 7 ainda antes de 30 s do passo 6
== 8. passados 45 s do passo 6
[23:18:11] PASS 8 T2 declined
[23:18:11] PASS 8 E1 com availableSeats 1
== 9. T3 com 0001
[23:18:13] PASS 9 T3 confirmed em até 5 s
== 10. lotação e preço
[23:18:13] PASS 10 reduzir lotação para 1 rejeitado (HTTP 422)
[23:18:13] PASS 10 preço 150 e lotação 3 aceitos (HTTP 303)
[23:18:16] PASS 10 T4 confirmed
[23:18:16] PASS 10 painel E1 (Confirmados=3;Pendentes=0;Check-ins=0;Vagas disponíveis=0;Receita=R$ 350,00;Estornados=0;)
== 11. check-in e acesso
[23:18:16] PASS 11 C1 -> Entrada liberada
[23:18:16] PASS 11 C1 de novo -> Ingresso já utilizado
[23:18:16] PASS 11 C2 -> Ingresso não confirmado
[23:18:16] PASS 11 ZZZZZZZZ -> Ingresso inválido para este evento
[23:18:16] PASS 11 painel com Check-ins 1
[23:18:17] PASS 11 B: lista da área não mostra E1
[23:18:17] PASS 11 B: endereço de E1 sem dados (nome, números, ingressos)
[23:18:17] PASS 11 E2 do B pela API (evt_ptpjidkz4a, C3=B855WYRN)
[23:18:17] PASS 11 participante da seed: endereço sem dados de E1
[23:18:17] PASS 11 deslogado: endereço sem dados de E1
[23:18:17] PASS 11 A: C3 no check-in de E1 -> inválido
== 12. E3 e cancelamento
[23:18:21] PASS 12 T6 confirmed
[23:18:21] PASS 12 cancelamento antes de 30 s de T5 (HTTP 303, 4 s)
== 13. depois do cancelamento
[23:18:21] PASS 13 E3 fora da vitrine
[23:18:21] PASS 13 E3 fora da API
[23:18:21] PASS 13 compra 404 event_not_available ({"error":"event_not_available"} 404)
[23:18:21] PASS 13 T6 refunded em até 10 s
[23:18:21] PASS 13 T5 cancelled em até 10 s
[23:18:21] PASS 13 gestão de E3 não permite editar
== 14. passados 45 s de T5
[23:19:03] PASS 14 T5 continua cancelled
[23:19:03] PASS 14 C6 -> Evento cancelado
[23:19:03] PASS 14 painel E3 (Confirmados=0;Pendentes=0;Check-ins=0;Vagas disponíveis=0;Receita=R$ 0,00;Estornados=1;)
== 15. rajadas
[23:19:03] PASS 15 E4: 5x202 e 25x409 ( 5 202, 25 409,)
[23:19:08] PASS 15 E4: painel Confirmados 5 e Vagas 0 em até 10 s (Confirmados=5;Pendentes=0;Check-ins=0;Vagas disponíveis=0;Receita=R$ 50,00;Estornados=0;)
[23:19:08] PASS 15 E5: 5x202 e 25x409 ( 5 202, 25 409,)
[23:19:12] PASS 15 E5: painel Confirmados 5 e Vagas 0 em até 10 s (Confirmados=5;Pendentes=0;Check-ins=0;Vagas disponíveis=0;Receita=R$ 50,00;Estornados=0;)
== 16. erros da API
[23:19:12] PASS 16 GET http://localhost:3300/api/partner/events sem chave e com chave errada -> 401 ({"error":"unauthorized"} 401|{"error":"unauthorized"} 401)
[23:19:12] PASS 16 POST http://localhost:3300/api/partner/events/x/purchases sem chave e com chave errada -> 401 ({"error":"unauthorized"} 401|{"error":"unauthorized"} 401)
[23:19:12] PASS 16 GET http://localhost:3300/api/partner/tickets/x sem chave e com chave errada -> 401 ({"error":"unauthorized"} 401|{"error":"unauthorized"} 401)
[23:19:12] PASS 16 cardNumber 123 -> 422 invalid_request ({"error":"invalid_request"} 422)
[23:19:12] PASS 16 ticket inexistente -> 404 ticket_not_found ({"error":"ticket_not_found"} 404)
== 17. gates, derrubar e subir de novo
[23:19:23] PASS 17 gates passam (# tests 36 # fail 0 )
[23:19:24] PASS 17 depois de derrubar, a porta não responde
[23:19:24] PASS 17 nenhum container do projeto rodando
[23:19:29] PASS 17 sobe de novo sem erro
[23:19:30] PASS 17 credenciais da seed continuam funcionando
== resultado: 61/61 verificações passaram
EXIT=0
fim 2026-12-16 23:19:30 -0300
```

## Execução 1 (registrada por honestidade): 53/61, falhas do script

Clone limpo no commit `0a92e2c`, 16/12/2026 23:14:28 a 23:16:45 (-03:00). As 8 falhas foram do próprio script, não do produto: as comparações com corpos JSON passavam por `eval` com aspas escapadas erradas, e a data "de ontem" era passada ao node como `-1` (lida como opção). Os valores observados, impressos entre parênteses, já eram os exigidos pelo brief. Exceção: no passo 3, como a data não foi gerada, a rejeição observada (422) não prova a regra da data no futuro; a execução 2 prova. Linhas com falha:

```text
/usr/local/lib/nodejs/node: bad option: -1
[23:14:34] FAIL 3 criação com data de ontem rejeitada (HTTP 422)
[23:14:39] FAIL 7 compra 409 sold_out ({"error":"sold_out"} 409)
[23:15:36] FAIL 13 compra 404 event_not_available ({"error":"event_not_available"} 404)
[23:16:27] FAIL 16 GET http://localhost:3300/api/partner/events sem chave e com chave errada -> 401
[23:16:27] FAIL 16 POST http://localhost:3300/api/partner/events/x/purchases sem chave e com chave errada -> 401
[23:16:27] FAIL 16 GET http://localhost:3300/api/partner/tickets/x sem chave e com chave errada -> 401
[23:16:27] FAIL 16 cardNumber 123 -> 422 invalid_request ({"error":"invalid_request"} 422)
[23:16:27] FAIL 16 ticket inexistente -> 404 ticket_not_found ({"error":"ticket_not_found"} 404)
== resultado: 53/61 verificações passaram
```

O script foi corrigido no commit `79731cb` (comparações literais sem `eval`; `node -e ... -- -1`) e o fluxo foi repetido inteiro num novo clone limpo (execução 2). Este documento foi commitado depois da execução 2 e só altera documentação.

## Rajadas (passo 15) repetidas

Além das duas rajadas do passo 15 em cada execução (E4 e E5: 5×202 e 25×409 nas duas execuções, 8 rajadas HTTP de 30 ao todo), cada execução dos gates roda 5 rodadas de 30 compras simultâneas direto na função de compra e 2 rodadas pela API HTTP, sempre em eventos novos de lotação 5.
