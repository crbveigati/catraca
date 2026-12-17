# Plano F02

1. Schema: tabela `events` com CHECKs e índice por organizador.
2. `src/events.js`: validação, criação, edição atômica, publicação, `loadOwnEvent`, `listOnSale`.
3. `src/routes/org.js`: lista, novo, gestão, editar, publicar, com `requireRole('organizer')`.
4. `src/routes/store.js`: vitrine em `/` com `listOnSale`.
5. Testes `test/f02-events.test.js` e unitários de validação.
