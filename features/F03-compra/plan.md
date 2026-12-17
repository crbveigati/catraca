# Plano F03

1. Schema: `tickets` e `gateway_responses`.
2. `src/gateway.js` (decisão + atraso) e `src/gateway-worker.js` (entrega condicional).
3. `src/purchase.js` (transação atômica, erros tipados) e `src/ids.js` (ids e códigos).
4. Rotas da vitrine em `src/routes/store.js`: página do evento, compra, Meus ingressos; "Ingressos esgotados".
5. Servidor inicia o entregador.
6. Testes: unitários do gateway, fluxo de compra, recusa, esgotado, preço por compra e rajadas de concorrência; scripts `scripts/burst.js` e `scripts/gateway-sample.js` para verificação manual.
